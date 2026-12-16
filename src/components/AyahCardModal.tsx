import React, { useEffect, useRef, useState } from 'react';
import { AppLanguage } from '../types';
import {
  AYAH_CARD_THEMES,
  AyahCardAspectRatio,
  AyahCardPayload,
  AyahCardThemeId,
  canvasToPngBlob,
  renderAyahCardCanvas,
} from '../utils/ayahCardGenerator';
import { triggerHaptic } from '../utils/audioPlayer';
import {
  Download,
  Share2,
  X,
  Check,
  Image as ImageIcon,
  Maximize2,
  Copy,
  Sparkles,
} from 'lucide-react';

interface AyahCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  payload: AyahCardPayload | null;
  language: AppLanguage;
}

export const AyahCardModal: React.FC<AyahCardModalProps> = ({
  isOpen,
  onClose,
  payload,
  language,
}) => {
  const isBn = language === 'bn';
  const [themeId, setThemeId] = useState<AyahCardThemeId>('teal');
  const [aspectRatio, setAspectRatio] = useState<AyahCardAspectRatio>('auto');
  const [showBangla, setShowBangla] = useState<boolean>(true);
  const [showEnglish, setShowEnglish] = useState<boolean>(language === 'en');

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [cachedBlob, setCachedBlob] = useState<Blob | null>(null);
  const [cachedObjectUrl, setCachedObjectUrl] = useState<string | null>(null);
  const [serverUrls, setServerUrls] = useState<{ downloadUrl: string; viewUrl: string } | null>(null);

  const [isRendering, setIsRendering] = useState<boolean>(false);
  const [showFullView, setShowFullView] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  const fileName = payload
    ? `deen-day-${payload.surahNumber}-${payload.ayahNumber}-${themeId}.png`
    : 'deen-day-ayah.png';

  // Pre-render canvas, blob, objectUrl, and background server PNG preparation
  // so every Share/Save click runs SYNCHRONOUSLY inside the user's tap gesture!
  useEffect(() => {
    if (!isOpen || !payload) return;
    let cancelled = false;
    const abortCtrl = new AbortController();
    setIsRendering(true);
    setServerUrls(null);

    renderAyahCardCanvas(payload, {
      themeId,
      aspectRatio,
      showBangla,
      showEnglish,
      language,
    })
      .then(async (canvas) => {
        if (cancelled) return;
        const dataUrl = canvas.toDataURL('image/png', 1.0);
        const blob = await canvasToPngBlob(canvas);
        if (cancelled) return;

        if (objectUrlRef.current) {
          URL.revokeObjectURL(objectUrlRef.current);
          objectUrlRef.current = null;
        }
        const newObjectUrl = blob ? URL.createObjectURL(blob) : null;
        objectUrlRef.current = newObjectUrl;

        setPreviewUrl(dataUrl);
        setCachedBlob(blob);
        setCachedObjectUrl(newObjectUrl);
        setIsRendering(false);

        // Prepare same-origin HTTPS download link in background for Android WebViews / mobile browsers
        try {
          const resp = await fetch('/api/prepare-ayah-card', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dataUrl, filename: fileName }),
            signal: abortCtrl.signal,
          });
          if (resp.ok && !cancelled) {
            const json = (await resp.json()) as { downloadUrl?: string; viewUrl?: string };
            if (json.downloadUrl && json.viewUrl) {
              setServerUrls({ downloadUrl: json.downloadUrl, viewUrl: json.viewUrl });
            }
          }
        } catch {
          // Offline or aborted — local blob/dataUrl download remains ready
        }
      })
      .catch(() => {
        if (!cancelled) setIsRendering(false);
      });

    return () => {
      cancelled = true;
      abortCtrl.abort();
    };
  }, [isOpen, payload, themeId, aspectRatio, showBangla, showEnglish, language, fileName]);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      if (feedbackTimerRef.current) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  if (!isOpen || !payload) return null;

  const showToastFeedback = (msg: string) => {
    setFeedback(msg);
    if (feedbackTimerRef.current) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => setFeedback(null), 4200);
  };

  const buildShareFile = (): File | null => {
    if (!cachedBlob) return null;
    try {
      return new File([cachedBlob], fileName, { type: 'image/png' });
    } catch {
      return null;
    }
  };

  const triggerSyncDownload = (): boolean => {
    const href = serverUrls?.downloadUrl || cachedObjectUrl || previewUrl;
    if (!href) return false;
    try {
      const link = document.createElement('a');
      link.href = href;
      link.download = fileName;
      link.rel = 'noopener';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      window.setTimeout(() => {
        link.remove();
      }, 4000);
      return true;
    } catch {
      return false;
    }
  };

  const handleSaveToGalleryClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    triggerHaptic(20);
    const file = buildShareFile();
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const isIOS = /iPhone|iPad|iPod/i.test(ua);

    // On iOS Safari/PWA, <a download> saves to Files app rather than Photos Gallery.
    // Calling navigator.share SYNCHRONOUSLY (0 awaits prior) lets user tap "Save Image" directly into Photos!
    if (
      isIOS &&
      file &&
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      navigator.canShare?.({ files: [file] })
    ) {
      e.preventDefault();
      navigator
        .share({
          files: [file],
          title: fileName,
        })
        .then(() => {
          showToastFeedback(
            isBn
              ? 'শেয়ার মেন্যু থেকে "Save Image" চাপলে সরাসরি ফোনের Photos-এ সেভ হবে!'
              : 'Tap "Save Image" from the share sheet to save directly to Photos!'
          );
        })
        .catch(() => {
          // If share was cancelled or blocked (e.g. iframe), fall back to HTTP download or Full View
          if (triggerSyncDownload()) {
            showToastFeedback(
              isBn
                ? 'ফাইল ডাউনলোড হয়েছে! গ্যালারিতে নিতে "পূর্ণ ছবি" খুলে ছবির ওপর চেপে ধরুন।'
                : 'File downloaded! For Photos, open "Full View" and long-press Save Image.'
            );
          } else {
            setShowFullView(true);
          }
        });
      return;
    }

    // For Android Chrome, Android WebView, and Desktop:
    // Let the native <a href={serverUrls.downloadUrl || cachedObjectUrl} download={fileName}> execute synchronously!
    // serverUrls.downloadUrl returns Content-Type: image/png + Content-Disposition: attachment
    // which Android DownloadManager indexes cleanly into Downloads / Gallery.
    if (!serverUrls?.downloadUrl && !cachedObjectUrl && !previewUrl) {
      e.preventDefault();
      showToastFeedback(isBn ? 'ছবি তৈরি হচ্ছে, এক মুহূর্ত অপেক্ষা করুন...' : 'Preparing image...');
      return;
    }

    showToastFeedback(
      isBn
        ? 'ছবি সেভ হচ্ছে! গ্যালারিতে না পেলে "শেয়ার / ফটো" অথবা "পূর্ণ ছবি" ব্যবহার করুন।'
        : 'Saving image! If not shown in Gallery, tap "Share / Photos" or "Full View".'
    );
  };

  const handleShareOrPhotos = () => {
    triggerHaptic(20);
    const file = buildShareFile();

    // Call navigator.share SYNCHRONOUSLY before any await so browser user-activation stays valid!
    if (
      file &&
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      (!navigator.canShare || navigator.canShare({ files: [file] }))
    ) {
      navigator
        .share({
          title: isBn
            ? `সূরা ${payload.surahNameBn} (${payload.surahNumber}:${payload.ayahNumber})`
            : `Surah ${payload.surahNameEn} (${payload.surahNumber}:${payload.ayahNumber})`,
          files: [file],
        })
        .then(() => {
          showToastFeedback(isBn ? 'সম্পন্ন হয়েছে!' : 'Shared successfully!');
        })
        .catch((err) => {
          if (err && (err as Error).name === 'AbortError') return;
          if (triggerSyncDownload()) {
            showToastFeedback(isBn ? 'সরাসরি ডাউনলোড শুরু হয়েছে!' : 'Download started!');
          } else {
            setShowFullView(true);
          }
        });
      return;
    }

    // Fallback when Web Share with files isn't supported (e.g. desktop / some WebViews)
    if (triggerSyncDownload()) {
      showToastFeedback(isBn ? 'ছবি ডাউনলোড শুরু হয়েছে!' : 'Image download started!');
    } else {
      setShowFullView(true);
    }
  };

  const handleCopyImage = () => {
    triggerHaptic(15);
    if (!cachedBlob || typeof navigator === 'undefined' || !navigator.clipboard?.write) {
      setShowFullView(true);
      showToastFeedback(
        isBn
          ? 'কপি সাপোর্ট না থাকায় পূর্ণ ছবি খোলা হয়েছে — ছবির ওপর চেপে ধরে সেভ করুন।'
          : 'Full view opened — long-press the image to save or copy.'
      );
      return;
    }
    try {
      const item = new ClipboardItem({ 'image/png': cachedBlob });
      navigator.clipboard
        .write([item])
        .then(() => {
          showToastFeedback(isBn ? 'ছবি ক্লিপবোর্ডে কপি হয়েছে!' : 'Image copied to clipboard!');
        })
        .catch(() => {
          setShowFullView(true);
          showToastFeedback(
            isBn ? 'পূর্ণ ছবি খোলা হয়েছে — চেপে ধরে সেভ করুন।' : 'Opened full view — long-press to save.'
          );
        });
    } catch {
      setShowFullView(true);
    }
  };

  const downloadHref = serverUrls?.downloadUrl || cachedObjectUrl || previewUrl || undefined;
  const activeTheme = AYAH_CARD_THEMES.find((t) => t.id === themeId) || AYAH_CARD_THEMES[0];

  return (
    <>
      <div
        className="fixed inset-0 z-[80] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        onClick={onClose}
      >
        <div
          className="w-full max-w-md bg-white dark:bg-[#0B2527] rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 border-t sm:border border-[#D7E9E7] dark:border-[#13545A] shadow-2xl space-y-3.5 max-h-[93dvh] overflow-y-auto text-[#123234] dark:text-[#F3FAF9]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[#D7E9E7] dark:border-[#13545A] pb-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] text-[#0F5F62] dark:text-[#B9E2DD] flex items-center justify-center shrink-0">
                <ImageIcon className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#083B40] dark:text-white truncate">
                  {isBn ? 'শেয়ারযোগ্য আয়াত কার্ড' : 'Shareable Ayah Card'}
                </h3>
                <p className="text-[11px] text-[#5E7475] dark:text-[#B9E2DD]/75 truncate">
                  {isBn
                    ? `সূরা ${payload.surahNameBn} · আয়াত ${payload.ayahNumber}`
                    : `Surah ${payload.surahNameEn} · Ayah ${payload.ayahNumber}`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-11 h-11 rounded-xl flex items-center justify-center text-slate-500 hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] cursor-pointer shrink-0"
              aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>

          {/* Live Canvas Preview + Quick Tools */}
          <div className="space-y-2">
            <div className="relative rounded-2xl overflow-hidden border border-[#D7E9E7] dark:border-[#13545A] bg-[#F3FAF9] dark:bg-[#083B40] flex items-center justify-center min-h-[210px]">
              {isRendering && !previewUrl ? (
                <div className="py-16 text-xs text-[#5E7475] dark:text-[#B9E2DD]">
                  {isBn ? 'কার্ড তৈরি হচ্ছে...' : 'Rendering card...'}
                </div>
              ) : previewUrl ? (
                <img
                  src={serverUrls?.viewUrl || previewUrl}
                  alt={`${payload.surahNameEn} ${payload.ayahNumber}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-auto max-h-[310px] object-contain"
                  style={{ WebkitTouchCallout: 'default', userSelect: 'auto' }}
                />
              ) : null}

              {previewUrl && (
                <div className="absolute top-2 right-2 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopyImage}
                    className="h-9 px-2.5 rounded-lg bg-black/55 hover:bg-black/75 text-white text-[10px] font-semibold flex items-center gap-1 backdrop-blur-xs cursor-pointer whitespace-nowrap shrink-0"
                    title={isBn ? 'ছবি কপি করুন' : 'Copy image'}
                  >
                    <Copy className="w-3 h-3" />
                    <span>{isBn ? 'কপি' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      setShowFullView(true);
                    }}
                    className="h-9 px-2.5 rounded-lg bg-black/55 hover:bg-black/75 text-white text-[10px] font-semibold flex items-center gap-1 backdrop-blur-xs cursor-pointer whitespace-nowrap shrink-0"
                    title={isBn ? 'বড় করে দেখুন' : 'Full view'}
                  >
                    <Maximize2 className="w-3 h-3" />
                    <span>{isBn ? 'পূর্ণ ছবি' : 'Full View'}</span>
                  </button>
                </div>
              )}
            </div>

            <p className="text-[10.5px] text-center text-[#5E7475] dark:text-[#B9E2DD]/80">
              {isBn
                ? 'টিপস: সরাসরি গ্যালারিতে নিতে নিচের "গ্যালারিতে সেভ" চাপুন অথবা ছবিতে চেপে ধরে Save করুন'
                : 'Tip: Tap "Save Image" below, use "Share / Photos", or long-press the card to Save'}
            </p>
          </div>

          {/* 10 Curated Islamic Card Themes */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#5E7475] dark:text-[#B9E2DD]/85 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#0F5F62] dark:text-[#B9E2DD]" />
                <span>{isBn ? 'কার্ডের থিম নির্বাচন করুন' : 'Choose Card Theme'}</span>
              </span>
              <span className="text-[11px] font-semibold text-[#0F5F62] dark:text-[#B9E2DD] truncate">
                {isBn ? activeTheme.nameBn : activeTheme.nameEn}
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {AYAH_CARD_THEMES.map((t) => {
                const active = themeId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      setThemeId(t.id);
                    }}
                    className={`min-h-[54px] p-1.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center ${
                      active
                        ? 'border-[#0F5F62] dark:border-[#B9E2DD] ring-2 ring-[#0F5F62]/25 bg-[#F3FAF9] dark:bg-[#083B40]'
                        : 'border-[#D7E9E7] dark:border-[#13545A] bg-white dark:bg-[#0C454B]/45 hover:border-[#0F5F62]/45'
                    }`}
                  >
                    <span
                      className="flex items-center justify-center w-6 h-6 rounded-full mb-1 border border-white/60 shadow-2xs shrink-0"
                      style={{
                        background: `linear-gradient(135deg, ${t.bgStart}, ${t.bgEnd})`,
                      }}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: t.accent }}
                      />
                    </span>
                    <span className="text-[9.5px] font-bold leading-tight w-full truncate">
                      {isBn ? t.nameBn : t.nameEn}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Aspect Ratio + Translation Toggles */}
          <div className="space-y-2">
            {/* Card Size / Format Selector */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A]">
              {(
                [
                  { id: 'auto', labelBn: 'অটো কার্ড', labelEn: 'Auto' },
                  { id: 'square', labelBn: 'স্কয়ার ১:১', labelEn: 'Square 1:1' },
                  { id: 'story', labelBn: 'স্টোরি ৯:১৬', labelEn: 'Story 9:16' },
                ] as const
              ).map((fmt) => {
                const isActive = aspectRatio === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      setAspectRatio(fmt.id);
                    }}
                    className={`min-h-[38px] px-2 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-[#0F5F62] text-white shadow-2xs'
                        : 'text-[#5E7475] dark:text-[#B9E2DD]/80 hover:text-[#123234] dark:hover:text-white'
                    }`}
                  >
                    {isBn ? fmt.labelBn : fmt.labelEn}
                  </button>
                );
              })}
            </div>

            {/* Translation Toggles */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setShowBangla((p) => !p);
                }}
                className={`min-h-[44px] px-3 rounded-xl border font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  showBangla
                    ? 'bg-[#0F5F62] text-white border-[#0F5F62]'
                    : 'border-[#D7E9E7] dark:border-[#13545A] text-[#5E7475] dark:text-slate-300'
                }`}
              >
                {showBangla && <Check className="w-3.5 h-3.5" />}
                <span>{isBn ? 'বাংলা অর্থ' : 'Bangla'}</span>
              </button>

              {payload.translationEn && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setShowEnglish((p) => !p);
                  }}
                  className={`min-h-[44px] px-3 rounded-xl border font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    showEnglish
                      ? 'bg-[#0F5F62] text-white border-[#0F5F62]'
                      : 'border-[#D7E9E7] dark:border-[#13545A] text-[#5E7475] dark:text-slate-300'
                  }`}
                >
                  {showEnglish && <Check className="w-3.5 h-3.5" />}
                  <span>{isBn ? 'ইংরেজি অর্থ' : 'English'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Feedback */}
          {feedback && (
            <div className="text-center text-[11px] font-bold text-[#0F5F62] dark:text-[#B9E2DD] bg-[#F3FAF9] dark:bg-[#083B40] p-2.5 rounded-xl border border-[#B9E2DD]/50">
              {feedback}
            </div>
          )}

          {/* Primary Action Buttons */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <a
              href={downloadHref}
              download={fileName}
              onClick={handleSaveToGalleryClick}
              aria-disabled={!previewUrl}
              className={`min-h-[46px] py-2.5 px-3 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#0F5F62]/40 dark:border-[#13545A] text-[#0F5F62] dark:text-[#B9E2DD] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[#B9E2DD]/30 transition-colors whitespace-nowrap shrink-0 ${
                !previewUrl ? 'pointer-events-none opacity-60' : ''
              }`}
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{isBn ? 'গ্যালারিতে সেভ' : 'Save Image'}</span>
            </a>

            <button
              type="button"
              onClick={handleShareOrPhotos}
              disabled={!previewUrl}
              className="min-h-[46px] py-2.5 px-3 rounded-2xl bg-[#0F5F62] hover:bg-[#083B40] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-xs disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span>{isBn ? 'শেয়ার / ফটো' : 'Share / Photos'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Unobstructed Full-Screen Viewer for native Long-Press -> Save to Photos / Gallery */}
      {showFullView && previewUrl && (
        <div
          className="fixed inset-0 z-[95] bg-black/92 flex flex-col items-center justify-between p-4"
          onClick={() => setShowFullView(false)}
        >
          <div className="w-full max-w-md flex items-center justify-between text-white pt-1">
            <span className="text-xs font-semibold text-white/85">
              {isBn
                ? 'ছবির ওপর ২ সেকেন্ড চেপে ধরে Save / Download দিন'
                : 'Long-press the image below to Save to Photos'}
            </span>
            <button
              type="button"
              onClick={() => setShowFullView(false)}
              className="w-11 h-11 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              aria-label={isBn ? 'বন্ধ করুন' : 'Close full view'}
            >
              <X className="w-5 h-5 text-white" />
            </button>
          </div>

          <div
            className="flex-1 w-full max-w-lg flex items-center justify-center overflow-auto py-3"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={serverUrls?.viewUrl || previewUrl}
              alt={`${payload.surahNameEn} ${payload.ayahNumber}`}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[75dvh] rounded-2xl shadow-2xl object-contain"
              style={{ WebkitTouchCallout: 'default', userSelect: 'auto' }}
            />
          </div>

          <div className="w-full max-w-md flex items-center gap-2.5 pb-2" onClick={(e) => e.stopPropagation()}>
            <a
              href={downloadHref}
              download={fileName}
              onClick={handleSaveToGalleryClick}
              className="flex-1 min-h-[46px] rounded-2xl bg-white text-[#083B40] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{isBn ? 'ডাউনলোড PNG' : 'Download PNG'}</span>
            </a>
            <button
              type="button"
              onClick={handleShareOrPhotos}
              className="flex-1 min-h-[46px] rounded-2xl bg-[#0F5F62] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>{isBn ? 'শেয়ার / ফটো' : 'Share / Photos'}</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};
