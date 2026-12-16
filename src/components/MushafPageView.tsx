import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  MushafPageData,
  MushafPageAyah,
  toBengaliNumber,
  JUZ_LIST,
  getJuzForPage,
  applyAccessibleTajweed,
  fetchMushafPage,
} from '../utils/quranPageManager';
import { stripBismillahPrefix, normalizeQuranArabic, cleanIndoPakQuranText, SURAH_LIST } from '../data/quranData';
import { ArabicFontFamily, AppLanguage } from '../types';
import { triggerHaptic } from '../utils/audioPlayer';
import {
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Bookmark,
  Share2,
  X,
  Play,
  Pause,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  RotateCcw,
  Sparkles,
  Search,
  AlertCircle,
  Volume2,
  ScrollText,
  BookOpen,
} from 'lucide-react';

export type MushafEdition = 'standard' | 'tajweed' | 'hafezi_15' | 'nurani_easy' | 'indo_pak' | 'arabic_only';

interface MushafPageViewProps {
  pageData: MushafPageData | null;
  loading: boolean;
  currentPageNumber: number;
  totalPages?: number;
  mushafEdition: MushafEdition;
  selectedFont: ArabicFontFamily;
  showTajweed: boolean;
  colorBlindMode: boolean;
  isPlaying: boolean;
  playingAyahKey: string | null; // e.g. "1_3" (surah_ayah)
  isBookmarked: boolean;
  language?: AppLanguage;
  onPrevPage: () => void;
  onNextPage: () => void;
  onJumpToPage: (page: number) => void;
  onJumpToJuz: (juz: number) => void;
  onJumpToSurah: (surah: number) => void;
  onToggleBookmark: () => void;
  onPlayAyah: (ayah: MushafPageAyah) => void;
  onPlayCurrentPage: () => void;
  onToggleAudioPause: () => void;
  onToggleTajweed: () => void;
  onToggleColorBlind: () => void;
  onChangeEdition: (ed: MushafEdition) => void;
  onChangeFont: (font: ArabicFontFamily) => void;
  isDistractionFree: boolean;
  onToggleDistractionFree: () => void;
  onRetryPage?: () => void;
}

export const MushafPageView: React.FC<MushafPageViewProps> = ({
  pageData,
  loading,
  currentPageNumber,
  totalPages = 604,
  mushafEdition,
  selectedFont,
  showTajweed,
  colorBlindMode,
  isPlaying,
  playingAyahKey,
  isBookmarked,
  language = 'bn',
  onPrevPage,
  onNextPage,
  onJumpToPage,
  onJumpToJuz,
  onJumpToSurah,
  onToggleBookmark,
  onPlayAyah,
  onPlayCurrentPage,
  onToggleAudioPause,
  onToggleTajweed,
  onToggleColorBlind,
  onChangeEdition,
  onChangeFont,
  isDistractionFree,
  onToggleDistractionFree,
  onRetryPage,
}) => {
  // Page Zoom scale (85% to 140%)
  const [zoomScale, setZoomScale] = useState<number>(100);
  // Selected Ayah for Meaning Bottom Sheet
  const [selectedAyahForMeaning, setSelectedAyahForMeaning] = useState<MushafPageAyah | null>(null);
  // Collapsible Tajweed Legend corner badge
  const [isLegendOpen, setIsLegendOpen] = useState<boolean>(false);
  // Jump Modal state: 'none' | 'page' | 'juz' | 'surah'
  const [jumpModalTab, setJumpModalTab] = useState<'none' | 'page' | 'juz' | 'surah'>('none');
  const [pageInputVal, setPageInputVal] = useState<string>(currentPageNumber.toString());

  // Scroll Mode: 'continuous' (Continuous vertical scroll - Quran.com style) vs 'paginated' (Single page flip)
  const [scrollMode, setScrollMode] = useState<'continuous' | 'paginated'>(() => {
    try {
      return (localStorage.getItem('noor_quran_mushaf_scroll_mode') as 'continuous' | 'paginated') || 'continuous';
    } catch {
      return 'continuous';
    }
  });

  // Continuous pages cache and loading states
  const [continuousPages, setContinuousPages] = useState<MushafPageData[]>([]);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [visiblePage, setVisiblePage] = useState<number>(currentPageNumber);
  const bottomSentinelRef = useRef<HTMLDivElement | null>(null);

  // Touch swipe tracking (for paginated mode)
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  // Helper to format number based on active language
  const formatNum = (num: number | string) => {
    return language === 'bn' ? toBengaliNumber(num) : num.toString();
  };

  // Sync page input & visiblePage when currentPageNumber changes
  useEffect(() => {
    setPageInputVal(currentPageNumber.toString());
    setVisiblePage(currentPageNumber);
  }, [currentPageNumber]);

  // Sync continuousPages when pageData or currentPageNumber changes
  useEffect(() => {
    if (!pageData) return;

    if (scrollMode === 'continuous') {
      setContinuousPages((prev) => {
        const exists = prev.some((p) => p.pageNumber === pageData.pageNumber);
        if (exists) {
          return prev;
        }

        // If target page is not in loaded array, initialize with this page and pre-load next page
        const initial = [pageData];
        if (pageData.pageNumber < totalPages) {
          fetchMushafPage(pageData.pageNumber + 1)
            .then((nextP) => {
              if (!nextP) return;
              setContinuousPages((curr) => {
                if (curr.some((p) => p.pageNumber === nextP.pageNumber)) return curr;
                return [...curr, nextP].sort((a, b) => a.pageNumber - b.pageNumber);
              });
            })
            .catch(() => {});
        }
        return initial;
      });
    }
  }, [pageData, scrollMode, totalPages]);

  // Load next page in continuous mode
  const handleLoadNextPage = () => {
    if (isLoadingMore || continuousPages.length === 0) return;
    const lastPage = continuousPages[continuousPages.length - 1].pageNumber;
    if (lastPage >= totalPages) return;

    setIsLoadingMore(true);
    fetchMushafPage(lastPage + 1)
      .then((newPage) => {
        if (newPage) {
          setContinuousPages((prev) => {
            if (prev.some((p) => p.pageNumber === newPage.pageNumber)) return prev;
            return [...prev, newPage];
          });
        }
        setIsLoadingMore(false);
      })
      .catch(() => {
        setIsLoadingMore(false);
      });
  };

  // Load previous page in continuous mode
  const handleLoadPrevPage = () => {
    if (isLoadingMore || continuousPages.length === 0) return;
    const firstPage = continuousPages[0].pageNumber;
    if (firstPage <= 1) return;

    setIsLoadingMore(true);
    fetchMushafPage(firstPage - 1)
      .then((prevPage) => {
        if (prevPage) {
          setContinuousPages((prev) => {
            if (prev.some((p) => p.pageNumber === prevPage.pageNumber)) return prev;
            return [prevPage, ...prev];
          });
        }
        setIsLoadingMore(false);
      })
      .catch(() => {
        setIsLoadingMore(false);
      });
  };

  // Toggle Scroll Mode (Continuous vs Paginated)
  const handleToggleScrollMode = (mode: 'continuous' | 'paginated') => {
    triggerHaptic(15);
    setScrollMode(mode);
    try {
      localStorage.setItem('noor_quran_mushaf_scroll_mode', mode);
    } catch {
      // ignore
    }
  };

  // Bottom Sentinel Observer to auto-load next page as user scrolls down
  useEffect(() => {
    if (scrollMode !== 'continuous' || isLoadingMore) return;
    const sentinel = bottomSentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          handleLoadNextPage();
        }
      },
      {
        rootMargin: '600px 0px 600px 0px',
        threshold: 0.05,
      }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [scrollMode, continuousPages, isLoadingMore]);

  // Active page detection as user scrolls in continuous mode
  useEffect(() => {
    if (scrollMode !== 'continuous' || continuousPages.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.3) {
            const num = parseInt(entry.target.id.replace('mushaf-page-', ''), 10);
            if (!isNaN(num)) {
              setVisiblePage((prev) => {
                if (prev !== num) {
                  try {
                    localStorage.setItem('noor_quran_last_mushaf_page', num.toString());
                  } catch {
                    // ignore
                  }
                  return num;
                }
                return prev;
              });
            }
          }
        });
      },
      {
        threshold: [0.3, 0.6],
        rootMargin: '-60px 0px -60px 0px',
      }
    );

    continuousPages.forEach((p) => {
      const el = document.getElementById(`mushaf-page-${p.pageNumber}`);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [scrollMode, continuousPages]);

  // Handle Touch Swipe (Paginated mode)
  const handleTouchStart = (e: React.TouchEvent) => {
    if (scrollMode !== 'paginated') return;
    touchStartXRef.current = e.touches[0].clientX;
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (scrollMode !== 'paginated') return;
    if (touchStartXRef.current === null || touchStartYRef.current === null) return;
    const diffX = e.changedTouches[0].clientX - touchStartXRef.current;
    const diffY = e.changedTouches[0].clientY - touchStartYRef.current;

    // Only swipe if horizontal distance > 55px and vertical distance < 50px
    if (Math.abs(diffX) > 55 && Math.abs(diffY) < 50) {
      if (diffX > 0) {
        // Swiped right -> In Arabic Mushaf, previous page is to the right
        handlePrev();
      } else {
        // Swiped left -> Next page
        handleNext();
      }
    }
    touchStartXRef.current = null;
    touchStartYRef.current = null;
  };

  const handlePrev = () => {
    triggerHaptic(15);
    if (currentPageNumber > 1) onPrevPage();
  };

  const handleNext = () => {
    triggerHaptic(15);
    if (currentPageNumber < totalPages) onNextPage();
  };

  // Font styling helper - Ensuring crystal clear Jobor, Jer, Pesh, Dui Pesh and Jazm readability with authentic Noorani Indo-Pak Nastaleeq
  const getArabicFontFamily = () => {
    switch (selectedFont) {
      case 'indopak-nastaleeq':
        return "'IndoPakNastaleeq', 'AlQalamMajeed', 'Scheherazade New', serif";
      case 'alqalam-majeed':
        return "'AlQalamMajeed', 'IndoPakNastaleeq', 'Scheherazade New', serif";
      case 'noorehidayat':
        return "'Noorehidayat', 'IndoPakNastaleeq', 'AlQalamMajeed', serif";
      case 'uthmanic-hafs':
        return "'UthmanicHafs', 'Amiri Quran', 'Scheherazade New', serif";
      case 'scheherazade':
        return "'Scheherazade New', 'IndoPakNastaleeq', serif";
      case 'noto-nastaliq':
        return "'IndoPakNastaleeq', 'Noto Nastaliq Urdu', 'Scheherazade New', serif";
      case 'lateef':
        return "'Lateef', 'IndoPakNastaleeq', serif";
      case 'amiri':
      case 'amiri-quran':
        return "'Amiri Quran', 'UthmanicHafs', 'Amiri', serif";
      case 'noto-naskh':
        return "'Noto Naskh Arabic', 'Scheherazade New', 'Amiri', sans-serif";
      default:
        return "'IndoPakNastaleeq', 'AlQalamMajeed', 'Scheherazade New', serif";
    }
  };

  const useIndoPakScript =
    mushafEdition !== 'standard' &&
    selectedFont !== 'uthmanic-hafs' &&
    selectedFont !== 'amiri-quran' &&
    selectedFont !== 'amiri';

  // Typography settings based on Mushaf edition (scaled responsively for mobile)
  const getEditionTypography = () => {
    const isMobile = typeof window !== 'undefined' ? window.innerWidth < 640 : false;
    const mobileScale = isMobile ? 0.88 : 1.0;
    switch (mushafEdition) {
      case 'hafezi_15':
        return {
          fontSize: `${Math.round(26 * mobileScale * (zoomScale / 100))}px`,
          lineHeight: isMobile ? '2.5' : '2.85',
          letterSpacing: '0px',
        };
      case 'nurani_easy':
        return {
          fontSize: `${Math.round(29 * mobileScale * (zoomScale / 100))}px`,
          lineHeight: isMobile ? '2.7' : '3.15',
          letterSpacing: '0px',
        };
      case 'indo_pak':
        return {
          fontSize: `${Math.round(28 * mobileScale * (zoomScale / 100))}px`,
          lineHeight: isMobile ? '2.7' : '3.0',
          letterSpacing: '0px',
        };
      case 'arabic_only':
        return {
          fontSize: `${Math.round(27 * mobileScale * (zoomScale / 100))}px`,
          lineHeight: isMobile ? '2.6' : '2.9',
          letterSpacing: '0px',
        };
      case 'tajweed':
      case 'standard':
      default:
        return {
          fontSize: `${Math.round(26 * mobileScale * (zoomScale / 100))}px`,
          lineHeight: isMobile ? '2.6' : '2.95',
          letterSpacing: '0px',
        };
    }
  };

  const editionTypo = getEditionTypography();

  // Helper to render an individual Mushaf Page Card (used in both continuous scroll and paginated flip)
  const renderSingleMushafPage = (pData: MushafPageData, isPaginatedView: boolean) => {
    const pNum = pData.pageNumber;
    const jNum = pData.juzNumber || getJuzForPage(pNum);
    const surahMeta = pData.surahs[0];

    return (
      <div
        key={`mushaf-page-card-${pNum}`}
        id={`mushaf-page-${pNum}`}
        className="relative w-full max-w-[700px] px-0 sm:px-2 cursor-pointer scroll-mt-16"
        onClick={() => {
          onToggleDistractionFree();
        }}
      >
        {/* Outer Neat Geometric Border Frame with Clean Background (respects dark mode) */}
        <div
          className={`relative rounded-2xl sm:rounded-3xl transition-all duration-300 shadow-sm border-2 border-[#0F5F62]/30 dark:border-[#B9E2DD]/30 bg-white dark:bg-[#0B2527] p-1 sm:p-1.5 ${
            colorBlindMode ? 'tajweed-colorblind' : ''
          }`}
        >
          {/* Inner Geometric Border Box */}
          <div className="relative p-3 sm:p-5 rounded-[14px] sm:rounded-[20px] border border-[#0F5F62]/20 dark:border-[#B9E2DD]/25 bg-white dark:bg-[#083B40] text-[#123234] dark:text-[#F3FAF9] min-h-[280px] sm:min-h-[420px] flex flex-col justify-between">
            {/* Subtle Islamic Corner Rosettes */}
            <span className="absolute top-1.5 left-2 text-[10px] text-[#0F5F62]/35 dark:text-[#B9E2DD]/35 select-none pointer-events-none">❖</span>
            <span className="absolute top-1.5 right-2 text-[10px] text-[#0F5F62]/35 dark:text-[#B9E2DD]/35 select-none pointer-events-none">❖</span>
            <span className="absolute bottom-1.5 left-2 text-[10px] text-[#0F5F62]/35 dark:text-[#B9E2DD]/35 select-none pointer-events-none">❖</span>
            <span className="absolute bottom-1.5 right-2 text-[10px] text-[#0F5F62]/35 dark:text-[#B9E2DD]/35 select-none pointer-events-none">❖</span>

            <div>
              {/* PAGE TOP MARGIN */}
              <div className="pb-2 mb-3 border-b border-[#D7E9E7] dark:border-[#13545A] flex items-center justify-between gap-2 text-xs text-[#0F5F62] dark:text-[#B9E2DD]">
                <div className="font-bold flex items-center gap-1.5 min-w-0">
                  <span className="shrink-0">
                    {language === 'bn' ? `পারা ${formatNum(jNum)}` : `Juz ${formatNum(jNum)}`}
                  </span>
                  <span className="text-[#5E7475] dark:text-[#B9E2DD]/75 text-[10px] font-normal truncate">
                    ({mushafEdition === 'hafezi_15' && (language === 'bn' ? '১৫ লাইন হাফেজি' : '15-Line Hafezi')}
                    {mushafEdition === 'tajweed' && (language === 'bn' ? 'কালার তাজবীদ' : 'Tajweed Color')}
                    {mushafEdition === 'nurani_easy' && (language === 'bn' ? 'নূরানী সহজ পাঠ' : 'Nurani Script')}
                    {mushafEdition === 'indo_pak' && (language === 'bn' ? 'ইন্দো-পাক মুসহাফ' : 'Indo-Pak Mushaf')}
                    {mushafEdition === 'arabic_only' && (language === 'bn' ? 'শুধু আরবি' : 'Arabic-Only')}
                    {mushafEdition === 'standard' && (language === 'bn' ? 'মদিনা উসমানি' : 'Madani Uthmani')})
                  </span>
                </div>

                <div className="font-bold text-[#0F5F62] dark:text-[#B9E2DD] shrink-0">
                  {surahMeta
                    ? (language === 'bn'
                        ? `সূরা ${surahMeta.nameBangla}`
                        : `Surah ${SURAH_LIST[surahMeta.number - 1]?.nameEnglish || surahMeta.nameBangla}`)
                    : (language === 'bn' ? 'পবিত্র কুরআন' : 'Holy Quran')}
                </div>
              </div>

              {/* PAGE CORE CONTENT */}
              {pData.ayahs && pData.ayahs.length > 0 ? (
                <div className="space-y-4 pt-1">
                  {(() => {
                    const sections: { surahNumber: number; ayahs: MushafPageAyah[]; startsOnPage: boolean }[] = [];
                    pData.ayahs.forEach((ayah) => {
                      const lastSec = sections[sections.length - 1];
                      if (lastSec && lastSec.surahNumber === ayah.surahNumber) {
                        lastSec.ayahs.push(ayah);
                        if (ayah.numberInSurah === 1) lastSec.startsOnPage = true;
                      } else {
                        sections.push({
                          surahNumber: ayah.surahNumber,
                          ayahs: [ayah],
                          startsOnPage: ayah.numberInSurah === 1,
                        });
                      }
                    });

                    return sections.map((sec) => {
                      const sMeta = SURAH_LIST.find((s) => s.number === sec.surahNumber);
                      const rawSurahNameAr = sec.ayahs[0]?.surahNameArabic || sMeta?.nameArabic || '';
                      // Strip any existing "سورة / سُورَةُ" prefix so we never render "سُورَةُ سُورَةُ ..."
                      const cleanSurahNameAr = rawSurahNameAr.replace(/^(?:سُورَةُ|سورة)\s*/u, '').trim();
                      const surahNameBn = sec.ayahs[0]?.surahNameBangla || sMeta?.nameBangla || '';
                      const isSurahStart = sec.startsOnPage;

                      const displayAyahs = sec.surahNumber === 1
                        ? sec.ayahs.filter((a) => a.numberInSurah !== 1)
                        : sec.ayahs;

                      return (
                        <div key={`surah-section-${pNum}-${sec.surahNumber}`} className="space-y-3 mb-4">
                          {/* Surah Header & Separate Bismillah */}
                          {isSurahStart && (
                            <div className="space-y-2.5 my-2">
                              {/* 1. Ornate Surah Title Banner (Clean non-squished mobile grid) */}
                              <div className="py-2.5 px-3.5 rounded-2xl bg-[#F3FAF9] dark:bg-[#0C454B] border border-[#B9E2DD] dark:border-[#13545A] text-center shadow-2xs space-y-1">
                                <div
                                  className="text-lg sm:text-xl font-normal text-[#083B40] dark:text-white font-arabic leading-loose"
                                  style={{ fontFamily: getArabicFontFamily() }}
                                  dir="rtl"
                                >
                                  سُوۡرَةُ {cleanSurahNameAr}
                                </div>
                                <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs pt-0.5 border-t border-[#D7E9E7]/80 dark:border-[#13545A]">
                                  <span className="font-semibold text-[#123234] dark:text-[#F3FAF9]">
                                    {language === 'bn' ? `সূরা ${surahNameBn}` : `Surah ${sMeta?.nameEnglish || surahNameBn}`}
                                  </span>
                                  <span className="font-bold text-[#0F5F62] dark:text-[#B9E2DD] font-mono">
                                    {language === 'bn'
                                      ? `${sMeta?.revelationTypeBn || (sMeta?.revelationType === 'Meccan' ? 'মাক্কী' : 'মাদানী')} · ${formatNum(sMeta?.numberOfAyahs || sec.ayahs.length)} আয়াত`
                                      : `${sMeta?.revelationType || ''} · ${sMeta?.numberOfAyahs || sec.ayahs.length} Ayahs`}
                                  </span>
                                </div>
                              </div>

                              {/* 2. DEDICATED SEPARATE BISMILLAH BANNER */}
                              {sec.surahNumber !== 9 ? (
                                <div className="py-2.5 px-3.5 rounded-2xl bg-[#F3FAF9]/50 dark:bg-[#0C454B]/50 border border-[#D7E9E7] dark:border-[#13545A] text-center shadow-2xs">
                                  <p
                                    className="text-2xl sm:text-3xl font-normal text-[#123234] dark:text-white font-arabic tracking-normal select-text leading-loose py-0.5"
                                    style={{ fontFamily: getArabicFontFamily() }}
                                    dir="rtl"
                                  >
                                    {useIndoPakScript
                                      ? 'بِسۡمِ اللهِ الرَّحۡمٰنِ الرَّحِيۡمِ'
                                      : normalizeQuranArabic('بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ')}
                                  </p>

                                  <div className="pt-1.5 mt-1 border-t border-[#D7E9E7]/60 dark:border-[#13545A] flex flex-wrap items-center justify-center gap-2.5 text-xs text-[#0F5F62] dark:text-[#B9E2DD]">
                                    <span className="text-[11px] text-[#5E7475] dark:text-[#B9E2DD]/85 font-bengali">
                                      {language === 'bn' ? 'পরম করুণাময়, অতি দয়ালু আল্লাহর নামে।' : 'In the name of Allah, the Entirely Merciful, the Especially Merciful.'}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        triggerHaptic(15);
                                        onPlayAyah({ surahNumber: 1, numberInSurah: 1 } as any);
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] hover:bg-[#B9E2DD]/30 text-[#0F5F62] dark:text-[#B9E2DD] font-semibold cursor-pointer transition-colors shadow-2xs"
                                      title={language === 'bn' ? 'বিসমিল্লাহ্ তেলাওয়াত শুনুন' : 'Listen Bismillah'}
                                    >
                                      <Volume2 className="w-3 h-3" />
                                      <span>{language === 'bn' ? 'তেলাওয়াত' : 'Recite'}</span>
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="my-2 py-2 px-3 rounded-xl bg-[#F3FAF9] dark:bg-[#0C454B] border border-[#B9E2DD] dark:border-[#13545A] text-center">
                                  <p className="text-[11px] text-[#0F5F62] dark:text-[#B9E2DD] font-medium">
                                    {language === 'bn'
                                      ? 'কুরআনিক বিধান অনুযায়ী সূরা আত-তাওবাহ্-এর শুরুতে বিসমিল্লাহ্ পাঠ করা হয় না।'
                                      : 'By Quranic consensus, Bismillah is not recited at the beginning of Surah At-Tawbah.'}
                                  </p>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Continuous Sacred Arabic Ayahs Flow */}
                          <div
                            className="text-justify leading-loose font-arabic select-text font-normal"
                            dir="rtl"
                            style={{
                              fontFamily: getArabicFontFamily(),
                              fontSize: editionTypo.fontSize,
                              lineHeight: editionTypo.lineHeight,
                              letterSpacing: editionTypo.letterSpacing,
                              textAlignLast: 'center',
                            }}
                          >
                            {displayAyahs.map((ayah) => {
                              const ayahKey = `${ayah.surahNumber}_${ayah.numberInSurah}`;
                              const isPlayingThis = playingAyahKey === ayahKey && isPlaying;

                              return (
                                <span
                                  key={ayahKey}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    triggerHaptic(15);
                                    setSelectedAyahForMeaning(ayah);
                                  }}
                                  className={`inline transition-all duration-200 rounded-md cursor-pointer ${
                                    isPlayingThis
                                      ? 'bg-[#0F5F62]/15 dark:bg-[#B9E2DD]/20 text-[#0F5F62] dark:text-[#F3FAF9] px-1 py-0.5 rounded-lg shadow-xs ring-1 ring-[#0F5F62]/30'
                                      : ''
                                  }`}
                                  title={language === 'bn' ? `আয়াত ${ayah.numberInSurah} (অর্থ দেখতে ট্যাপ করুন)` : `Verse ${ayah.numberInSurah} (Tap for translation)`}
                                >
                                  {(() => {
                                    const hasIndoPak = useIndoPakScript && !!ayah.textIndoPak;
                                    const sourceText = hasIndoPak ? ayah.textIndoPak! : ayah.textArabic;
                                    let textAr = hasIndoPak
                                      ? cleanIndoPakQuranText(stripBismillahPrefix(sourceText))
                                      : normalizeQuranArabic(stripBismillahPrefix(sourceText));
                                    if (/^[\s\uFEFF\u200B\u200C]*بِ?س[ْۡ]?مِ?/u.test(textAr)) {
                                      textAr = hasIndoPak
                                        ? cleanIndoPakQuranText(stripBismillahPrefix(textAr))
                                        : normalizeQuranArabic(stripBismillahPrefix(textAr));
                                    }
                                    const tajweedAr = showTajweed ? applyAccessibleTajweed(textAr, hasIndoPak) : undefined;

                                    if (showTajweed && tajweedAr) {
                                      return (
                                        <span
                                          className="inline tajweed-container select-text font-normal"
                                          dangerouslySetInnerHTML={{
                                            __html: tajweedAr,
                                          }}
                                        />
                                      );
                                    }
                                    return <span className="inline select-text font-normal">{textAr}</span>;
                                  })()}

                                  {/* Circular Ayah End Mark with Number */}
                                  <span
                                    className="inline-flex items-center justify-center mx-1.5 align-middle select-none"
                                    dir="ltr"
                                  >
                                    <span
                                      className="relative inline-flex items-center justify-center w-5 h-5 sm:w-6 sm:h-6 text-[11px] sm:text-xs font-semibold rounded-full border border-[#0F5F62]/60 dark:border-[#B9E2DD]/70 bg-white dark:bg-[#0C454B] text-[#0F5F62] dark:text-[#B9E2DD] select-none shadow-2xs cursor-pointer hover:scale-110 transition-transform"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        triggerHaptic(20);
                                        setSelectedAyahForMeaning(ayah);
                                      }}
                                    >
                                      {formatNum(ayah.numberInSurah)}
                                    </span>
                                  </span>
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              ) : (
                <div className="py-12 px-4 text-center space-y-3 my-auto">
                  <div className="w-11 h-11 rounded-2xl bg-[#F3FAF9] dark:bg-[#0C454B] border border-[#B9E2DD] dark:border-[#13545A] text-[#0F5F62] dark:text-[#B9E2DD] flex items-center justify-center mx-auto shadow-xs">
                    <AlertCircle className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-sm font-bold text-[#123234] dark:text-white">
                      {language === 'bn'
                        ? `পৃষ্ঠা ${formatNum(pNum)}-এর তথ্য লোড করা সম্ভব হয়নি`
                        : `Could not load page ${formatNum(pNum)}`}
                    </h4>
                    <p className="text-xs text-[#5E7475] dark:text-[#B9E2DD]/75 max-w-sm mx-auto leading-relaxed">
                      {language === 'bn'
                        ? 'ইন্টারনেট সংযোগ নিশ্চিত করে পুনরায় চেষ্টা করুন।'
                        : 'Please ensure your internet connection is active and retry.'}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* PAGE BOTTOM MARGIN */}
            <div className="pt-2.5 mt-3 border-t border-[#D7E9E7] dark:border-[#13545A] flex items-center justify-between gap-2 text-xs text-[#0F5F62] dark:text-[#B9E2DD]">
              {isPaginatedView ? (
                <>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePrev();
                    }}
                    disabled={pNum <= 1}
                    className="min-h-[38px] px-2.5 py-1 rounded-xl hover:bg-[#F3FAF9] dark:hover:bg-[#0C454B] disabled:opacity-30 disabled:pointer-events-none transition-colors flex items-center gap-1 cursor-pointer font-semibold"
                    title={language === 'bn' ? 'পূর্ববর্তী পৃষ্ঠা' : 'Previous Page'}
                  >
                    <ChevronRight className="w-4 h-4" />
                    <span>{language === 'bn' ? 'পূর্ববর্তী' : 'Prev'}</span>
                  </button>

                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      setJumpModalTab('page');
                    }}
                    className="min-h-[36px] px-3 py-1 rounded-full bg-[#F3FAF9] dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] font-mono font-bold cursor-pointer hover:border-[#0F5F62]/40 transition-colors shadow-2xs flex items-center gap-1.5"
                    title={language === 'bn' ? 'পৃষ্ঠা পরিবর্তন করুন' : 'Change Page'}
                  >
                    <span>{language === 'bn' ? 'পৃষ্ঠা' : 'Page'}</span>
                    <span className="text-[#0F5F62] dark:text-[#B9E2DD]">
                      {formatNum(pNum)}
                    </span>
                    <span className="text-[#5E7475]">/</span>
                    <span className="text-[#5E7475] dark:text-[#B9E2DD]/70">{formatNum(totalPages)}</span>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleNext();
                    }}
                    disabled={pNum >= totalPages}
                    className="min-h-[38px] px-2.5 py-1 rounded-xl hover:bg-[#F3FAF9] dark:hover:bg-[#0C454B] disabled:opacity-30 disabled:pointer-events-none transition-colors flex items-center gap-1 cursor-pointer font-semibold"
                    title={language === 'bn' ? 'পরবর্তী পৃষ্ঠা' : 'Next Page'}
                  >
                    <span>{language === 'bn' ? 'পরবর্তী' : 'Next'}</span>
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <>
                  <div className="font-semibold text-[11px] text-[#5E7475] dark:text-[#B9E2DD]/80 truncate">
                    {surahMeta ? (language === 'bn' ? `সূরা ${surahMeta.nameBangla}` : `Surah ${SURAH_LIST[surahMeta.number - 1]?.nameEnglish || surahMeta.nameBangla}`) : ''}
                  </div>

                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      setJumpModalTab('page');
                    }}
                    className="min-h-[34px] px-3 py-1 rounded-full bg-[#F3FAF9] dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] font-mono font-bold cursor-pointer hover:border-[#0F5F62]/40 transition-colors shadow-2xs flex items-center gap-1.5 shrink-0"
                    title={language === 'bn' ? 'পৃষ্ঠা নির্বাচন' : 'Select Page'}
                  >
                    <span>{language === 'bn' ? 'পৃষ্ঠা' : 'Page'}</span>
                    <span className="text-[#0F5F62] dark:text-[#B9E2DD]">
                      {formatNum(pNum)}
                    </span>
                    <span className="text-[#5E7475]">/</span>
                    <span className="text-[#5E7475] dark:text-[#B9E2DD]/70">{formatNum(totalPages)}</span>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      triggerHaptic(15);
                      if (pData.ayahs && pData.ayahs[0]) {
                        onPlayAyah(pData.ayahs[0]);
                      }
                    }}
                    className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#F3FAF9] dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] hover:bg-[#B9E2DD]/30 text-[#0F5F62] dark:text-[#B9E2DD] transition-colors font-semibold cursor-pointer shrink-0"
                    title={language === 'bn' ? 'এই পৃষ্ঠা শুনুন' : 'Play this page'}
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span className="text-[11px]">{language === 'bn' ? 'শুনুন' : 'Play'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className={`relative w-full flex flex-col items-center select-none transition-all duration-200 ${
        isDistractionFree ? 'fixed inset-0 z-[60] bg-[#F3FAF9] dark:bg-[#083B40] overflow-y-auto pt-3 pb-8 px-2' : ''
      }`}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* =========================================================================
          TOP MUSHAF CONTROL BAR (Balanced 2-row card, zero overflow on 360px)
          ========================================================================= */}
      <AnimatePresence>
        {!isDistractionFree && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="w-full max-w-[700px] mb-3 px-0 sm:px-2"
          >
            <div className="p-2.5 rounded-2xl bg-white dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] shadow-2xs text-xs text-[#123234] dark:text-[#F3FAF9] space-y-2">
              {/* Row 1: Page / Juz quick triggers & Scroll vs Page mode switcher */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    onClick={() => setJumpModalTab('page')}
                    className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] font-bold hover:border-[#0F5F62]/40 transition-colors flex items-center gap-1.5 cursor-pointer text-[#0F5F62] dark:text-[#B9E2DD] shrink-0"
                    title={language === 'bn' ? 'পৃষ্ঠা নির্বাচন' : 'Select Page'}
                  >
                    <Search className="w-3.5 h-3.5 shrink-0" />
                    <span>{language === 'bn' ? `পৃষ্ঠা ${formatNum(visiblePage)}` : `Page ${formatNum(visiblePage)}`}</span>
                  </button>

                  <button
                    onClick={() => setJumpModalTab('juz')}
                    className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] font-semibold hover:border-[#0F5F62]/40 transition-colors cursor-pointer text-[#123234] dark:text-[#F3FAF9] shrink-0"
                    title={language === 'bn' ? 'পারা নির্বাচন' : 'Select Juz'}
                  >
                    {language === 'bn' ? `পারা ${formatNum(getJuzForPage(visiblePage))}` : `Juz ${formatNum(getJuzForPage(visiblePage))}`}
                  </button>
                </div>

                {/* Scroll System Switcher */}
                <div className="flex items-center p-0.5 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] text-[11px] shrink-0">
                  <button
                    onClick={() => handleToggleScrollMode('continuous')}
                    className={`min-h-[32px] px-2 sm:px-2.5 py-1 rounded-lg font-bold transition-all flex items-center gap-1 cursor-pointer ${
                      scrollMode === 'continuous'
                        ? 'bg-[#0F5F62] text-white shadow-2xs'
                        : 'text-[#123234] dark:text-[#B9E2DD] hover:text-[#0F5F62]'
                    }`}
                    title={language === 'bn' ? 'ধারাবাহিক স্ক্রোল মোড' : 'Continuous Scroll Mode'}
                  >
                    <ScrollText className="w-3.5 h-3.5 shrink-0" />
                    <span>{language === 'bn' ? 'স্ক্রোল' : 'Scroll'}</span>
                  </button>

                  <button
                    onClick={() => handleToggleScrollMode('paginated')}
                    className={`min-h-[32px] px-2 sm:px-2.5 py-1 rounded-lg font-bold transition-all flex items-center gap-1 cursor-pointer ${
                      scrollMode === 'paginated'
                        ? 'bg-[#0F5F62] text-white shadow-2xs'
                        : 'text-[#123234] dark:text-[#B9E2DD] hover:text-[#0F5F62]'
                    }`}
                    title={language === 'bn' ? 'একক পৃষ্ঠা মোড (পাতা উল্টানো)' : 'Single Page Flip'}
                  >
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                    <span>{language === 'bn' ? 'পাতা' : 'Page'}</span>
                  </button>
                </div>
              </div>

              {/* Row 2: Play Page, Tajweed Guide Toggle, Zoom, Fullscreen */}
              <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-[#D7E9E7]/70 dark:border-[#13545A]">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => {
                      triggerHaptic(20);
                      onPlayCurrentPage();
                    }}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#0F5F62] text-white hover:bg-[#083B40] transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs font-bold text-[11px] shrink-0"
                    title={language === 'bn' ? 'এই পৃষ্ঠার তিলাওয়াত শুনুন' : 'Play recitation of this page'}
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="w-3.5 h-3.5 fill-current" />
                        <span>{language === 'bn' ? 'বিরতি' : 'Pause'}</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>{language === 'bn' ? 'পৃষ্ঠা শুনুন' : 'Play Page'}</span>
                      </>
                    )}
                  </button>

                  {/* Collapsible Tajweed Legend Toggle cleanly integrated inside top bar */}
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(15);
                      setIsLegendOpen((prev) => !prev);
                    }}
                    className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer shrink-0 ${
                      isLegendOpen
                        ? 'bg-[#0F5F62] text-white border-[#0F5F62]'
                        : 'bg-[#F3FAF9] dark:bg-[#083B40] border-[#D7E9E7] dark:border-[#13545A] text-[#0F5F62] dark:text-[#B9E2DD] hover:border-[#0F5F62]/40'
                    }`}
                    title={language === 'bn' ? 'তাজবীদ কালার নিয়ম দেখুন' : 'View Tajweed Color Rules'}
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>{language === 'bn' ? 'তাজবীদ' : 'Tajweed'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {/* Zoom Controls */}
                  <div className="flex items-center border border-[#D7E9E7] dark:border-[#13545A] rounded-xl overflow-hidden bg-[#F3FAF9] dark:bg-[#083B40] min-h-[36px]">
                    <button
                      onClick={() => {
                        triggerHaptic(10);
                        setZoomScale((z) => Math.max(85, z - 8));
                      }}
                      className="px-2 h-[34px] hover:bg-[#B9E2DD]/30 transition-colors cursor-pointer text-[#0F5F62] dark:text-[#B9E2DD]"
                      title={language === 'bn' ? 'জুম কমান' : 'Zoom Out'}
                      aria-label="Zoom Out"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[10px] font-mono px-1 font-bold text-[#123234] dark:text-[#F3FAF9]">
                      {zoomScale}%
                    </span>
                    <button
                      onClick={() => {
                        triggerHaptic(10);
                        setZoomScale((z) => Math.min(145, z + 8));
                      }}
                      className="px-2 h-[34px] hover:bg-[#B9E2DD]/30 transition-colors cursor-pointer text-[#0F5F62] dark:text-[#B9E2DD]"
                      title={language === 'bn' ? 'জুম বাড়ান' : 'Zoom In'}
                      aria-label="Zoom In"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Distraction-Free Toggle */}
                  <button
                    onClick={() => {
                      triggerHaptic(15);
                      onToggleDistractionFree();
                    }}
                    className="w-9 h-9 rounded-xl border border-[#D7E9E7] dark:border-[#13545A] bg-[#F3FAF9] dark:bg-[#083B40] text-[#0F5F62] dark:text-[#B9E2DD] hover:bg-[#B9E2DD]/30 transition-colors cursor-pointer flex items-center justify-center"
                    title={language === 'bn' ? 'ফুল-স্ক্রিন মোড' : 'Fullscreen Mode'}
                    aria-label="Fullscreen"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Collapsible Tajweed Guide Panel (Cleanly inline — never covers Ayahs or clips on 360px) */}
              {isLegendOpen && (
                <div className="pt-2.5 mt-1 border-t border-[#D7E9E7] dark:border-[#13545A] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-[#0F5F62] dark:text-[#B9E2DD]">
                      {language === 'bn' ? 'কালার-কোডেড তাজবীদ নিয়ম' : 'Color-Coded Tajweed Rules'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsLegendOpen(false)}
                      className="p-1 rounded-lg hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] text-[#5E7475] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[11px]">
                    <div className="flex items-center gap-1.5 p-1.5 rounded-lg bg-[#F3FAF9] dark:bg-[#083B40]">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#C5221F] shrink-0" />
                      <span className="font-semibold text-[#C5221F]">{language === 'bn' ? 'লাল: ওয়াজিব গুন্নাহ' : 'Red: Ghunnah'}</span>
                    </div>
                    <div className="flex items-center gap-1.5 p-1.5 rounded-lg bg-[#F3FAF9] dark:bg-[#083B40]">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#1565C0] shrink-0" />
                      <span className="font-semibold text-[#1565C0]">{language === 'bn' ? 'নীল: কলকলাহ' : 'Blue: Qalqalah'}</span>
                    </div>
                    <div className="flex items-center gap-1.5 p-1.5 rounded-lg bg-[#F3FAF9] dark:bg-[#083B40]">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#1B7340] shrink-0" />
                      <span className="font-semibold text-[#1B7340]">{language === 'bn' ? 'সবুজ: ইদগাম' : 'Green: Idgham'}</span>
                    </div>
                    <div className="flex items-center gap-1.5 p-1.5 rounded-lg bg-[#F3FAF9] dark:bg-[#083B40]">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#D9530F] shrink-0" />
                      <span className="font-semibold text-[#D9530F]">{language === 'bn' ? 'কমলা: ইখফা' : 'Orange: Ikhfa'}</span>
                    </div>
                    <div className="flex items-center gap-1.5 p-1.5 rounded-lg bg-[#F3FAF9] dark:bg-[#083B40]">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#7B1FA2] shrink-0" />
                      <span className="font-semibold text-[#7B1FA2]">{language === 'bn' ? 'বেগুনি: মাদ্দ' : 'Purple: Madd'}</span>
                    </div>
                    <div className="flex items-center gap-1.5 p-1.5 rounded-lg bg-[#F3FAF9] dark:bg-[#083B40]">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#70757A] shrink-0" />
                      <span className="font-semibold text-[#70757A]">{language === 'bn' ? 'ধূসর: সাকিন' : 'Gray: Sakin'}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 text-[11px]">
                    <button
                      type="button"
                      onClick={onToggleTajweed}
                      className="text-[#0F5F62] dark:text-[#B9E2DD] font-semibold hover:underline cursor-pointer"
                    >
                      {showTajweed
                        ? (language === 'bn' ? 'তাজবীদ কালার বন্ধ করুন' : 'Disable Tajweed')
                        : (language === 'bn' ? 'তাজবীদ কালার চালু করুন' : 'Enable Tajweed')}
                    </button>

                    <button
                      type="button"
                      onClick={onToggleColorBlind}
                      className={`px-2.5 py-1 rounded-lg border text-[10px] font-semibold transition-colors cursor-pointer ${
                        colorBlindMode
                          ? 'bg-[#0F5F62] text-white border-[#0F5F62]'
                          : 'border-[#D7E9E7] dark:border-[#13545A] text-[#123234] dark:text-[#B9E2DD]'
                      }`}
                    >
                      {language === 'bn' ? 'কালার-ব্লাইন্ড মোড' : 'Color-blind Mode'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Exit Button when in Distraction-Free Fullscreen */}
      {isDistractionFree && (
        <button
          onClick={() => {
            triggerHaptic(15);
            onToggleDistractionFree();
          }}
          className="fixed top-3 right-3 z-[65] w-10 h-10 rounded-full bg-white/95 dark:bg-[#0C454B]/95 border border-[#D7E9E7] dark:border-[#13545A] text-[#0F5F62] dark:text-[#B9E2DD] shadow-lg backdrop-blur-xs cursor-pointer flex items-center justify-center hover:scale-105 transition-all"
          title={language === 'bn' ? 'ফুল-স্ক্রিন থেকে বের হন' : 'Exit Fullscreen'}
        >
          <Minimize2 className="w-4 h-4" />
        </button>
      )}

      {/* =========================================================================
          SACRED MUSHAF PAGES (Continuous Scroll vs Paginated Single Page)
          ========================================================================= */}
      {loading && continuousPages.length === 0 ? (
        <div className="py-24 text-center space-y-3 w-full max-w-[700px]">
          <div className="w-8 h-8 rounded-full border-2 border-[#0F5F62] border-t-transparent animate-spin mx-auto" />
          <p className="text-xs text-[#5E7475] dark:text-[#B9E2DD]/80">
            {language === 'bn' ? 'পবিত্র কুরআনের পৃষ্ঠা লোড হচ্ছে...' : 'Loading sacred Quran page...'}
          </p>
        </div>
      ) : scrollMode === 'continuous' ? (
        <div className="w-full max-w-[700px] space-y-5 sm:space-y-6 pb-12">
          {/* Top Prepend Loader */}
          {continuousPages.length > 0 && continuousPages[0].pageNumber > 1 && (
            <div className="text-center pt-1 pb-2">
              <button
                type="button"
                onClick={handleLoadPrevPage}
                disabled={isLoadingMore}
                className="px-4 py-2 rounded-2xl bg-white dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] text-xs font-bold text-[#0F5F62] dark:text-[#B9E2DD] shadow-2xs hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <ChevronUp className="w-4 h-4" />
                <span>{language === 'bn' ? `পূর্ববর্তী পৃষ্ঠা ${formatNum(continuousPages[0].pageNumber - 1)} লোড করুন` : `Load Previous Page ${continuousPages[0].pageNumber - 1}`}</span>
              </button>
            </div>
          )}

          {/* Continuous Pages Stack */}
          {continuousPages.map((pData) => renderSingleMushafPage(pData, false))}

          {/* Bottom Sentinel for Auto-Loading Next Pages */}
          <div ref={bottomSentinelRef} className="py-6 text-center">
            {isLoadingMore ? (
              <div className="flex items-center justify-center gap-2 py-3 px-5 rounded-2xl bg-white dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] max-w-xs mx-auto shadow-sm text-xs font-bold text-[#0F5F62] dark:text-[#B9E2DD]">
                <div className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
                <span>{language === 'bn' ? 'পরবর্তী পৃষ্ঠা লোড হচ্ছে...' : 'Loading next page...'}</span>
              </div>
            ) : continuousPages.length > 0 && continuousPages[continuousPages.length - 1].pageNumber < totalPages ? (
              <button
                type="button"
                onClick={handleLoadNextPage}
                className="px-5 py-2.5 rounded-2xl bg-white dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] text-xs font-bold text-[#0F5F62] dark:text-[#B9E2DD] shadow-2xs hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] transition-all inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ChevronDown className="w-4 h-4" />
                <span>{language === 'bn' ? `পরবর্তী পৃষ্ঠা ${formatNum(continuousPages[continuousPages.length - 1].pageNumber + 1)} লোড করুন` : `Load Next Page ${continuousPages[continuousPages.length - 1].pageNumber + 1}`}</span>
              </button>
            ) : (
              <div className="py-4 text-xs font-semibold text-[#5E7475] dark:text-[#B9E2DD]/75 font-bengali">
                {language === 'bn' ? '— আল-কুরআন সমাপ্ত —' : '— End of Holy Quran —'}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Paginated Single Page Mode */
        <div className="w-full max-w-[700px] pb-6">
          {pageData ? (
            renderSingleMushafPage(pageData, true)
          ) : (
            <div className="py-24 text-center space-y-3">
              <div className="w-8 h-8 rounded-full border-2 border-[#0F5F62] border-t-transparent animate-spin mx-auto" />
              <p className="text-xs text-[#5E7475] dark:text-[#B9E2DD]/80">
                {language === 'bn' ? 'পবিত্র কুরআনের পৃষ্ঠা লোড হচ্ছে...' : 'Loading sacred Quran page...'}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Subtle Scroll-to-Top Floating Button in Continuous Mode */}
      {scrollMode === 'continuous' && !isDistractionFree && continuousPages.length > 1 && (
        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="fixed bottom-[calc(5.8rem+env(safe-area-inset-bottom,0px))] right-4 z-[45] w-10 h-10 rounded-full bg-white/95 dark:bg-[#0C454B]/95 border border-[#D7E9E7] dark:border-[#13545A] text-[#0F5F62] dark:text-[#B9E2DD] shadow-lg flex items-center justify-center hover:scale-105 active:scale-95 transition-all cursor-pointer backdrop-blur-xs"
          title={language === 'bn' ? 'একদম উপরে স্ক্রোল করুন' : 'Scroll to Top'}
          aria-label="Scroll to Top"
        >
          <ChevronUp className="w-4 h-4" />
        </button>
      )}

      {/* =========================================================================
          AYAH MEANING DRAWER (Bottom Sheet when Ayah is tapped)
          ========================================================================= */}
      <AnimatePresence>
        {selectedAyahForMeaning && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setSelectedAyahForMeaning(null)}
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 220 }}
              className="w-full max-w-lg bg-white dark:bg-[#0B2527] rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] space-y-4 shadow-2xl border-t sm:border border-[#D7E9E7] dark:border-[#13545A] max-h-[88dvh] overflow-y-auto text-[#123234] dark:text-[#F3FAF9]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-[#D7E9E7] dark:border-[#13545A] pb-2.5">
                <div>
                  <h3 className="text-sm font-bold text-[#123234] dark:text-white">
                    {language === 'bn'
                      ? `${selectedAyahForMeaning.surahNameBangla} — আয়াত ${formatNum(selectedAyahForMeaning.numberInSurah)}`
                      : `Surah ${SURAH_LIST[selectedAyahForMeaning.surahNumber - 1]?.nameEnglish || selectedAyahForMeaning.surahNameBangla} — Verse ${formatNum(selectedAyahForMeaning.numberInSurah)}`}
                  </h3>
                  <p className="text-[11px] text-[#5E7475] dark:text-[#B9E2DD]/75">
                    {language === 'bn'
                      ? `পারা ${formatNum(selectedAyahForMeaning.juz)} · পৃষ্ঠা ${formatNum(selectedAyahForMeaning.page)}`
                      : `Juz ${formatNum(selectedAyahForMeaning.juz)} · Page ${formatNum(selectedAyahForMeaning.page)}`}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedAyahForMeaning(null)}
                  className="w-9 h-9 rounded-full flex items-center justify-center bg-[#F3FAF9] dark:bg-[#083B40] text-[#0F5F62] dark:text-[#B9E2DD] hover:opacity-80 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Verified Arabic Text */}
              <div className="p-3.5 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] text-center" dir="rtl">
                <p
                  className="text-2xl sm:text-3xl font-normal text-[#123234] dark:text-white font-arabic leading-loose"
                  style={{ fontFamily: getArabicFontFamily() }}
                >
                  {useIndoPakScript && selectedAyahForMeaning.textIndoPak
                    ? cleanIndoPakQuranText(selectedAyahForMeaning.textIndoPak)
                    : normalizeQuranArabic(selectedAyahForMeaning.textArabic)}
                </p>
              </div>

              {/* Translation */}
              <div className="space-y-1">
                <span className="text-[11px] font-bold text-[#0F5F62] dark:text-[#B9E2DD] uppercase tracking-wide">
                  {language === 'bn' ? 'বাংলা অনুবাদ ও অর্থ:' : 'Translation & Meaning:'}
                </span>
                <p className="text-sm sm:text-base text-[#123234] dark:text-slate-100 leading-relaxed p-3 rounded-2xl bg-[#F3FAF9]/70 dark:bg-[#0C454B]/60 border border-[#D7E9E7] dark:border-[#13545A]">
                  "{selectedAyahForMeaning.translationBn || (language === 'bn' ? 'অর্থ লোড হচ্ছে...' : 'Loading translation...')}"
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 pt-2">
                <button
                  onClick={() => {
                    triggerHaptic(20);
                    onPlayAyah(selectedAyahForMeaning);
                  }}
                  className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-[#0F5F62] hover:bg-[#083B40] text-white text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>{language === 'bn' ? 'তিলাওয়াত শুনুন' : 'Play Ayah'}</span>
                </button>

                <button
                  onClick={() => {
                    triggerHaptic(15);
                    const sName = language === 'bn' ? selectedAyahForMeaning.surahNameBangla : (SURAH_LIST[selectedAyahForMeaning.surahNumber - 1]?.nameEnglish || selectedAyahForMeaning.surahNameBangla);
                    const shareText = `Surah ${sName} (Ayah ${selectedAyahForMeaning.numberInSurah})\n\n${selectedAyahForMeaning.textArabic}\n\n"${selectedAyahForMeaning.translationBn}"\n\n— Deen Day`;
                    if (navigator.share) {
                      navigator.share({ title: 'Holy Quran', text: shareText }).catch(() => {});
                    } else if (navigator.clipboard) {
                      navigator.clipboard.writeText(shareText);
                    }
                  }}
                  className="min-h-[44px] min-w-[44px] py-2.5 px-3 rounded-xl border border-[#D7E9E7] dark:border-[#13545A] hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] text-[#0F5F62] dark:text-[#B9E2DD] transition-colors cursor-pointer flex items-center justify-center"
                  title={language === 'bn' ? 'শেয়ার করুন' : 'Share'}
                >
                  <Share2 className="w-4 h-4" />
                </button>

                <button
                  onClick={() => setSelectedAyahForMeaning(null)}
                  className="min-h-[44px] py-2.5 px-4 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] text-[#123234] dark:text-[#F3FAF9] text-xs font-semibold hover:opacity-80 transition-opacity cursor-pointer"
                >
                  {language === 'bn' ? 'বন্ধ করুন' : 'Close'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* =========================================================================
          JUMP NAVIGATION MODAL (Page, Juz, Surah)
          ========================================================================= */}
      <AnimatePresence>
        {jumpModalTab !== 'none' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setJumpModalTab('none')}
          >
            <motion.div
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.95 }}
              className="w-full max-w-md bg-white dark:bg-[#0B2527] rounded-3xl p-4 sm:p-5 space-y-4 shadow-2xl border border-[#D7E9E7] dark:border-[#13545A] max-h-[85dvh] flex flex-col text-[#123234] dark:text-[#F3FAF9]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Tabs */}
              <div className="flex items-center justify-between gap-2 border-b border-[#D7E9E7] dark:border-[#13545A] pb-2.5">
                <div className="flex items-center gap-1 text-[11px] sm:text-xs font-bold overflow-x-auto">
                  <button
                    onClick={() => setJumpModalTab('page')}
                    className={`px-2.5 sm:px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                      jumpModalTab === 'page'
                        ? 'bg-[#0F5F62] text-white shadow-2xs'
                        : 'text-[#5E7475] dark:text-[#B9E2DD]/75 hover:text-[#0F5F62]'
                    }`}
                  >
                    {language === 'bn' ? 'পৃষ্ঠা জাম্প' : 'Jump Page'}
                  </button>
                  <button
                    onClick={() => setJumpModalTab('juz')}
                    className={`px-2.5 sm:px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                      jumpModalTab === 'juz'
                        ? 'bg-[#0F5F62] text-white shadow-2xs'
                        : 'text-[#5E7475] dark:text-[#B9E2DD]/75 hover:text-[#0F5F62]'
                    }`}
                  >
                    {language === 'bn' ? '৩০ পারা' : '30 Juz'}
                  </button>
                  <button
                    onClick={() => setJumpModalTab('surah')}
                    className={`px-2.5 sm:px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                      jumpModalTab === 'surah'
                        ? 'bg-[#0F5F62] text-white shadow-2xs'
                        : 'text-[#5E7475] dark:text-[#B9E2DD]/75 hover:text-[#0F5F62]'
                    }`}
                  >
                    {language === 'bn' ? '১১৪ সূরা' : '114 Surahs'}
                  </button>
                </div>
                <button
                  onClick={() => setJumpModalTab('none')}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Tab 1: Page Jump Direct Input & Quick Steps */}
              {jumpModalTab === 'page' && (
                <div className="space-y-4 py-2">
                  <div className="space-y-2 text-center">
                    <label className="text-xs font-bold text-[#123234] dark:text-white block">
                      {language === 'bn' ? 'পৃষ্ঠা নম্বর লিখুন (১ থেকে ৬০৪):' : 'Enter Page Number (1 to 604):'}
                    </label>
                    <div className="flex items-center justify-center gap-2">
                      <input
                        type="number"
                        min="1"
                        max="604"
                        value={pageInputVal}
                        onChange={(e) => setPageInputVal(e.target.value)}
                        className="w-28 text-center text-xl font-bold py-2 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] text-[#123234] dark:text-white focus:outline-hidden focus:ring-2 focus:ring-[#0F5F62]"
                      />
                      <button
                        onClick={() => {
                          const num = parseInt(pageInputVal, 10);
                          if (!isNaN(num) && num >= 1 && num <= 604) {
                            onJumpToPage(num);
                            setJumpModalTab('none');
                          }
                        }}
                        className="min-h-[44px] py-2.5 px-5 rounded-xl bg-[#0F5F62] text-white font-bold text-xs hover:bg-[#083B40] transition-colors cursor-pointer"
                      >
                        {language === 'bn' ? 'যান' : 'Go'}
                      </button>
                    </div>
                  </div>

                  {/* Quick Milestone Buttons */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-[#5E7475] dark:text-[#B9E2DD]/80 block">
                      {language === 'bn' ? 'জনপ্রিয় পৃষ্ঠা ও সূরা:' : 'Popular Pages & Surahs:'}
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-xs">
                      {[
                        { labelBn: 'সূরা ফাতিহা', labelEn: 'Al-Fatihah', page: 1 },
                        { labelBn: 'সূরা বাকারা', labelEn: 'Al-Baqarah', page: 2 },
                        { labelBn: 'সূরা কাহফ', labelEn: 'Al-Kahf', page: 293 },
                        { labelBn: 'সূরা ইয়াসিন', labelEn: 'Yaseen', page: 440 },
                        { labelBn: 'সূরা মূলক', labelEn: 'Al-Mulk', page: 562 },
                        { labelBn: 'আমপারা শুরু', labelEn: 'Juz Amma', page: 582 },
                      ].map((item) => (
                        <button
                          key={item.page}
                          onClick={() => {
                            onJumpToPage(item.page);
                            setJumpModalTab('none');
                          }}
                          className="p-2.5 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] text-[#123234] dark:text-[#F3FAF9] font-semibold hover:border-[#0F5F62]/40 text-center transition-colors cursor-pointer"
                        >
                          <div className="truncate">{language === 'bn' ? item.labelBn : item.labelEn}</div>
                          <div className="text-[10px] text-[#0F5F62] dark:text-[#B9E2DD] font-mono">
                            {language === 'bn' ? `পৃষ্ঠা ${formatNum(item.page)}` : `Page ${formatNum(item.page)}`}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: 30 Juz / Para Grid */}
              {jumpModalTab === 'juz' && (
                <div className="overflow-y-auto flex-1 space-y-1 pr-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                    {JUZ_LIST.map((j) => (
                      <button
                        key={j.number}
                        onClick={() => {
                          onJumpToJuz(j.number);
                          setJumpModalTab('none');
                        }}
                        className="p-2.5 rounded-xl border border-[#D7E9E7] dark:border-[#13545A] hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] flex items-center justify-between text-left transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#123234] dark:text-white truncate">
                            {language === 'bn' ? j.nameBangla : `Juz ${j.number}: ${j.nameEnglish}`}
                          </div>
                          <div className="text-[10px] text-[#5E7475] dark:text-[#B9E2DD]/75">
                            {language === 'bn' ? `পৃষ্ঠা ${formatNum(j.startPage)} থেকে শুরু` : `Starts at Page ${formatNum(j.startPage)}`}
                          </div>
                        </div>
                        <span className="font-arabic text-sm text-[#0F5F62] dark:text-[#B9E2DD] shrink-0 pl-2" dir="rtl">
                          {j.nameArabic}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab 3: Surah Directory Jump */}
              {jumpModalTab === 'surah' && (
                <div className="overflow-y-auto flex-1 space-y-1 pr-1">
                  <div className="space-y-1 text-xs">
                    {SURAH_LIST.map((s) => (
                      <button
                        key={s.number}
                        onClick={() => {
                          onJumpToSurah(s.number);
                          setJumpModalTab('none');
                        }}
                        className="w-full p-2.5 rounded-xl hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] flex items-center justify-between text-left transition-colors border border-transparent hover:border-[#D7E9E7] dark:hover:border-[#13545A] cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-7 h-7 rounded-lg bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] flex items-center justify-center font-mono font-bold text-[10px] text-[#0F5F62] dark:text-[#B9E2DD] shrink-0">
                            {s.number}
                          </span>
                          <div className="min-w-0">
                            <span className="font-bold text-[#123234] dark:text-white block truncate">
                              {language === 'bn' ? `সূরা ${s.nameBangla}` : `Surah ${s.nameEnglish}`}
                            </span>
                            <span className="text-[10px] text-[#5E7475] dark:text-[#B9E2DD]/75">
                              {language === 'bn' ? `${formatNum(s.numberOfAyahs)} আয়াত` : `${s.numberOfAyahs} verses`} · {language === 'bn' ? `পৃষ্ঠা ${formatNum(s.pageStart)}` : `Page ${s.pageStart}`}
                            </span>
                          </div>
                        </div>
                        <span className="font-arabic text-sm font-bold text-[#0F5F62] dark:text-[#B9E2DD] shrink-0 pl-2" dir="rtl">
                          {s.nameArabic}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default MushafPageView;
