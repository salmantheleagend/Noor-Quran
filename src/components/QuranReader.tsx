import React, { useState, useEffect, useRef, useMemo } from 'react';
import { AppLanguage, SurahMeta, AyahItem, ArabicFontFamily } from '../types';
import { TRANSLATIONS } from '../utils/translations';
import { SURAH_LIST, fetchSurahAyahs, stripBismillahPrefix, normalizeQuranArabic, cleanIndoPakQuranText } from '../data/quranData';
import { getAyahAudioUrl, QURAN_RECITERS, normalizeReciterId, triggerHaptic } from '../utils/audioPlayer';
import {
  fetchMushafPage,
  MushafPageData,
  MushafPageAyah,
  toBengaliNumber,
  applyAccessibleTajweed,
} from '../utils/quranPageManager';
import { MushafPageView, MushafEdition } from './MushafPageView';
import { SurahNavigationSheet } from './SurahNavigationSheet';
import { getQuranLastRead, saveQuranLastRead, QuranLastRead } from '../utils/quranTracker';
import {
  Search,
  BookOpen,
  Play,
  Pause,
  Bookmark,
  Share2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  User,
  X,
  Volume2,
  Check,
  Type,
  Sliders,
  Sparkles,
  Minus,
  Plus,
  RotateCcw,
  Book,
  Eye,
  EyeOff,
  Layers,
  Moon,
  Sun,
  Palette,
  SkipForward,
  SkipBack,
  Download,
  Repeat,
  Gauge,
  FileText,
  Image as ImageIcon,
  Trash2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { AyahCardModal } from './AyahCardModal';
import { AyahCardPayload } from '../utils/ayahCardGenerator';
import { fetchConciseAyahTafsir, AyahTafsirEntry } from '../data/tafsirHelper';
import {
  downloadSurahForOffline,
  getOfflineSurahStatus,
  OfflineSurahRecord,
  removeOfflineSurah,
  resolveCachedAudioUrl,
} from '../utils/quranOfflineManager';

export const getArabicFontFamilyStyle = (font: ArabicFontFamily): string => {
  switch (font) {
    case 'indopak-nastaleeq':
      return "'IndoPakNastaleeq', 'AlQalamMajeed', 'Scheherazade New', serif";
    case 'alqalam-majeed':
      return "'AlQalamMajeed', 'IndoPakNastaleeq', 'Scheherazade New', serif";
    case 'noorehidayat':
      return "'Noorehidayat', 'IndoPakNastaleeq', 'AlQalamMajeed', serif";
    case 'uthmanic-hafs':
      return "'UthmanicHafs', 'Amiri Quran', 'Scheherazade New', serif";
    case 'scheherazade':
      return "'Scheherazade New', 'IndoPakNastaleeq', 'Amiri', serif";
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

export const ARABIC_FONTS: { id: ArabicFontFamily; name: string; labelBn: string }[] = [
  { id: 'indopak-nastaleeq', name: 'নূরানী ইন্দো-পাক (IndoPak) [প্রস্তাবিত]', labelBn: 'নূরানী ইন্দো-পাক' },
  { id: 'alqalam-majeed', name: 'আল-কলম মাজীদ (হাতে লেখা নূরানী)', labelBn: 'আল-কলম মাজীদ' },
  { id: 'noorehidayat', name: 'নূরে হিদায়াত (স্পষ্ট বড় হরফ)', labelBn: 'নূরে হিদায়াত' },
  { id: 'uthmanic-hafs', name: 'মদিনা উসমানি (KFGQPC Hafs)', labelBn: 'মদিনা উসমানি' },
  { id: 'scheherazade', name: 'শাহারাজাদ নাসখ (Scheherazade)', labelBn: 'শাহারাজাদ' },
  { id: 'amiri-quran', name: 'আমিরি উসমানি (Amiri Quran)', labelBn: 'আমিরি উসমানি' },
  { id: 'noto-naskh', name: 'নোটো নাসখ (Noto Naskh)', labelBn: 'নোটো নাসখ' },
];

export interface QuranReaderProps {
  language: AppLanguage;
  arabicFontSize: number;
  bengaliFontSize: number;
  arabicFont?: ArabicFontFamily;
  showTajweed: boolean;
  showTransliteration: boolean;
  showEnglishTranslation: boolean;
  selectedReciter: string;
  bookmarks: number[];
  onToggleBookmark: (surahNum: number) => void;
  onUpdateFontSize: (arabic: number, bengali: number) => void;
  onChangeArabicFont?: (font: ArabicFontFamily) => void;
  onToggleTajweed: () => void;
  onToggleTransliteration: () => void;
  onToggleEnglish: () => void;
  onChangeReciter: (reciterId: string) => void;
  initialSurah?: number;
  initialAyah?: number;
  initialPage?: number;
  explicitJumpKey?: number;
  initialSearchOpen?: boolean;
  onOpenProfile?: () => void;
  onBack?: () => void;
}

export type QuranReadingMode = 'study' | 'mushaf';

export const QuranReader: React.FC<QuranReaderProps> = ({
  language,
  arabicFontSize,
  bengaliFontSize,
  arabicFont = 'indopak-nastaleeq',
  showTajweed,
  showTransliteration,
  showEnglishTranslation,
  selectedReciter,
  bookmarks,
  onToggleBookmark,
  onUpdateFontSize,
  onChangeArabicFont,
  onToggleTajweed,
  onToggleTransliteration,
  onToggleEnglish,
  onChangeReciter,
  initialSurah = 1,
  initialAyah,
  initialPage,
  explicitJumpKey = 0,
  initialSearchOpen = false,
  onOpenProfile,
  onBack,
}) => {
  const t = TRANSLATIONS[language];
  const [activeSurah, setActiveSurah] = useState<number>(initialSurah || 1);
  const [ayahs, setAyahs] = useState<AyahItem[]>([]);
  const [loadingAyahs, setLoadingAyahs] = useState(false);

  // Last read ayah tracker for current surah
  const [lastReadAyah, setLastReadAyah] = useState<number>(() => {
    if (initialAyah && initialAyah > 0) return initialAyah;
    const saved = getQuranLastRead();
    if (saved && saved.surahNumber === (initialSurah || 1)) {
      return saved.ayahNumber;
    }
    return 1;
  });
  const hasAutoScrolledRef = useRef<boolean>(false);

  // Modals & Bottom Sheets
  const [showSurahModal, setShowSurahModal] = useState(initialSearchOpen);
  const [showSettingsSheet, setShowSettingsSheet] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Reading Mode: 'study' vs 'mushaf'
  const [readingMode, setReadingMode] = useState<QuranReadingMode>(() => {
    try {
      return (localStorage.getItem('noor_quran_reading_mode') as QuranReadingMode) || 'mushaf';
    } catch {
      return 'mushaf';
    }
  });

  // Mushaf Edition: 'standard' | 'tajweed' | 'hafezi_15' | 'nurani_easy'
  const [mushafEdition, setMushafEdition] = useState<MushafEdition>(() => {
    try {
      return (localStorage.getItem('noor_quran_mushaf_edition') as MushafEdition) || 'tajweed';
    } catch {
      return 'tajweed';
    }
  });

  // Color-Blind Accessibility Mode for Tajweed
  const [colorBlindMode, setColorBlindMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('noor_quran_tajweed_colorblind') === 'true';
    } catch {
      return false;
    }
  });

  // Current Mushaf Page Number (1 - 604)
  // Explicit navigation (Search / Deep-link / Juz / Ayah jump) MUST override saved last page
  const [currentMushafPage, setCurrentMushafPage] = useState<number>(() => {
    const targetSurah = SURAH_LIST.find((s) => s.number === (initialSurah || 1));
    if (explicitJumpKey > 0) {
      const explicitTarget = Math.max(1, Math.min(604, initialPage || targetSurah?.pageStart || 1));
      try {
        localStorage.setItem('noor_quran_last_mushaf_page', explicitTarget.toString());
      } catch {
        // ignore
      }
      return explicitTarget;
    }
    try {
      const saved = localStorage.getItem('noor_quran_last_mushaf_page');
      if (saved) return Math.max(1, Math.min(604, parseInt(saved, 10)));
    } catch {
      // ignore
    }
    return targetSurah?.pageStart || 1;
  });

  const [mushafPageData, setMushafPageData] = useState<MushafPageData | null>(null);
  const [loadingPage, setLoadingPage] = useState<boolean>(false);

  // Study Mode: Show/Hide Bengali Meaning toggle
  const [showBengaliTranslation, setShowBengaliTranslation] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('noor_quran_study_show_meaning');
      return saved !== 'false';
    } catch {
      return true;
    }
  });

  // Distraction-Free full-screen reading state for Mushaf mode
  const [isDistractionFree, setIsDistractionFree] = useState<boolean>(false);

  // Line spacing state (Study mode)
  const [lineSpacing, setLineSpacing] = useState<number>(() => {
    try {
      return parseFloat(localStorage.getItem('noor_quran_line_spacing') || '2.4');
    } catch {
      return 2.4;
    }
  });

  // Audio Playback State (with Speed & Hifz Repeat Loop)
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playingAyahKey, setPlayingAyahKey] = useState<string | null>(null); // e.g. "1_1" (surah_ayah)
  const [playingAyahDetails, setPlayingAyahDetails] = useState<{
    surahNumber: number;
    surahNameBangla: string;
    ayahNumber: number;
  } | null>(null);
  const [isContinuousPlay, setIsContinuousPlay] = useState<boolean>(true);
  const [pageAudioQueue, setPageAudioQueue] = useState<{ surah: number; ayah: number }[]>([]);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [hifzRepeatTarget, setHifzRepeatTarget] = useState<number>(1); // 1, 3, 5, 10, or 0 for Infinity
  const [hifzRepeatDone, setHifzRepeatDone] = useState<number>(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cachedBlobRevokeRef = useRef<(() => void) | null>(null);
  const playingAyahDetailsRef = useRef<{
    surahNumber: number;
    surahNameBangla: string;
    ayahNumber: number;
  } | null>(null);
  const isContinuousPlayRef = useRef<boolean>(true);
  const playbackSpeedRef = useRef<number>(1);
  const hifzRepeatTargetRef = useRef<number>(1);
  const hifzRepeatDoneRef = useRef<number>(1);
  const playAyahDirectRef = useRef<(surahNum: number, ayahNum: number, isRepeatLoop?: boolean) => void>(() => {});
  const activeSurahRef = useRef<number>(activeSurah);
  const selectedReciterRef = useRef<'ghamadi' | 'alafasy'>(normalizeReciterId(selectedReciter));
  selectedReciterRef.current = normalizeReciterId(selectedReciter);

  // Concise Tafsir & Shareable Card State
  const [expandedTafsirKey, setExpandedTafsirKey] = useState<string | null>(null);
  const [loadingTafsirKey, setLoadingTafsirKey] = useState<string | null>(null);
  const [tafsirMap, setTafsirMap] = useState<Record<string, AyahTafsirEntry>>({});
  const [cardModalPayload, setCardModalPayload] = useState<AyahCardPayload | null>(null);

  // Offline Download State
  const [offlineStatus, setOfflineStatus] = useState<OfflineSurahRecord | null>(() =>
    getOfflineSurahStatus(initialSurah || 1)
  );
  const [downloadProgress, setDownloadProgress] = useState<{ completed: number; total: number } | null>(null);

  useEffect(() => {
    activeSurahRef.current = activeSurah;
    setOfflineStatus(getOfflineSurahStatus(activeSurah));
  }, [activeSurah]);

  useEffect(() => {
    playbackSpeedRef.current = playbackSpeed;
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  useEffect(() => {
    hifzRepeatTargetRef.current = hifzRepeatTarget;
  }, [hifzRepeatTarget]);

  // Arabic Font Selection (defaults to authentic Noorani Indo-Pak Nastaleeq)
  const [selectedArabicFont, setSelectedArabicFont] = useState<ArabicFontFamily>(() => {
    try {
      const migrated = localStorage.getItem('noor_quran_noorani_font_migrated_v1');
      const saved = localStorage.getItem('noor_quran_user_arabic_font') as ArabicFontFamily;
      if (!migrated) {
        localStorage.setItem('noor_quran_noorani_font_migrated_v1', 'true');
        if (!saved || saved === 'noto-naskh' || saved === 'amiri-quran' || saved === 'amiri') {
          localStorage.setItem('noor_quran_user_arabic_font', 'indopak-nastaleeq');
          return 'indopak-nastaleeq';
        }
      }
      if (saved) return saved;
      localStorage.setItem('noor_quran_user_arabic_font', 'indopak-nastaleeq');
      return 'indopak-nastaleeq';
    } catch {
      return 'indopak-nastaleeq';
    }
  });

  useEffect(() => {
    if (arabicFont && arabicFont !== selectedArabicFont) {
      setSelectedArabicFont(arabicFont);
    }
  }, [arabicFont]);

  const isUthmaniSelection =
    mushafEdition === 'standard' ||
    selectedArabicFont === 'uthmanic-hafs' ||
    selectedArabicFont === 'amiri-quran' ||
    selectedArabicFont === 'amiri';
  const useIndoPakScript = !isUthmaniSelection;

  const [showStudyFontMenu, setShowStudyFontMenu] = useState<boolean>(false);

  // Auto-scroll to active playing Ayah in Study Mode
  useEffect(() => {
    if (isPlaying && playingAyahDetails && readingMode === 'study') {
      const el = document.getElementById(`study-ayah-${playingAyahDetails.ayahNumber}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [isPlaying, playingAyahDetails, readingMode]);

  // Bookmarks Map
  const [bookmarkedAyahs, setBookmarkedAyahs] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('noor_quran_ayah_bookmarks_v1');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const currentSurahMeta = useMemo(() => {
    return SURAH_LIST.find((s) => s.number === activeSurah) || SURAH_LIST[0];
  }, [activeSurah]);

  // Load ayahs when activeSurah changes in Study Mode
  useEffect(() => {
    if (activeSurah && readingMode === 'study') {
      setLoadingAyahs(true);
      fetchSurahAyahs(activeSurah).then((data) => {
        setAyahs(data);
        setLoadingAyahs(false);
      });

      // Synchronize last read ayah for this surah (respect explicit initialAyah when jumping)
      const saved = getQuranLastRead();
      const ayahToSet =
        initialAyah && initialAyah > 0
          ? initialAyah
          : saved && saved.surahNumber === activeSurah
          ? saved.ayahNumber
          : 1;
      setLastReadAyah(ayahToSet);
      hasAutoScrolledRef.current = false;

      // Immediately save so the Home dashboard knows the user is currently reading this Surah
      saveQuranLastRead({
        surahNumber: activeSurah,
        ayahNumber: ayahToSet,
        pageNumber: currentSurahMeta.pageStart,
        readingMode: 'study',
      });
    }
  }, [activeSurah, readingMode, currentSurahMeta.pageStart, initialAyah]);

  // Synchronize when external navigation passes an initialSurah, initialPage, or explicitJumpKey
  useEffect(() => {
    if (!initialSurah) return;
    if (explicitJumpKey > 0) {
      setActiveSurah(initialSurah);
      const targetSurah = SURAH_LIST.find((s) => s.number === initialSurah);
      const jumpPage = Math.max(1, Math.min(604, initialPage || targetSurah?.pageStart || 1));
      setCurrentMushafPage(jumpPage);
      try {
        localStorage.setItem('noor_quran_last_mushaf_page', jumpPage.toString());
      } catch {
        // ignore
      }
    } else if (initialSurah !== activeSurah) {
      setActiveSurah(initialSurah);
      const targetSurah = SURAH_LIST.find((s) => s.number === initialSurah);
      if (targetSurah?.pageStart) {
        setCurrentMushafPage(targetSurah.pageStart);
      }
    }
  }, [initialSurah, initialPage, explicitJumpKey]);

  useEffect(() => {
    if (initialAyah && initialAyah > 0) {
      setLastReadAyah(initialAyah);
      hasAutoScrolledRef.current = false;
    }
  }, [initialAyah, explicitJumpKey]);

  // Auto-scroll to target Ayah on load in Study mode
  useEffect(() => {
    if (!loadingAyahs && ayahs.length > 0 && readingMode === 'study') {
      const target = initialAyah || lastReadAyah;
      if (target && target > 1 && !hasAutoScrolledRef.current) {
        hasAutoScrolledRef.current = true;
        const timer = setTimeout(() => {
          const el = document.getElementById(`study-ayah-${target}`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 350);
        return () => clearTimeout(timer);
      }
    }
  }, [loadingAyahs, ayahs, readingMode, initialAyah, lastReadAyah]);

  // Record an Ayah as read when clicked or interacted with
  const handleRecordAyahRead = (surahNum: number, ayahNum: number, pageNum?: number) => {
    setLastReadAyah(ayahNum);
    saveQuranLastRead({
      surahNumber: surahNum,
      ayahNumber: ayahNum,
      pageNumber: pageNum || currentSurahMeta.pageStart,
      readingMode: 'study',
    });
  };

  // Real-time instant scroll tracking in Study Mode: records the Ayah currently in user's view
  useEffect(() => {
    if (readingMode !== 'study' || ayahs.length === 0 || typeof IntersectionObserver === 'undefined') return;

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const observer = new IntersectionObserver(
      (entries) => {
        const visibleEntries = entries.filter((e) => e.isIntersecting);
        if (visibleEntries.length > 0) {
          // Pick the entry closest to the top of the reading viewport
          const topEntry = visibleEntries[0];
          const ayahNumStr = topEntry.target.getAttribute('data-ayah-number');
          if (ayahNumStr) {
            const num = parseInt(ayahNumStr, 10);
            if (!isNaN(num) && num > 0) {
              if (debounceTimer) clearTimeout(debounceTimer);
              debounceTimer = setTimeout(() => {
                setLastReadAyah(num);
                saveQuranLastRead({
                  surahNumber: activeSurah,
                  ayahNumber: num,
                  pageNumber: currentSurahMeta.pageStart,
                  readingMode: 'study',
                });
              }, 400);
            }
          }
        }
      },
      {
        root: null,
        rootMargin: '-10% 0px -50% 0px',
        threshold: 0.15,
      }
    );

    const cards = document.querySelectorAll('[data-ayah-number]');
    cards.forEach((card) => observer.observe(card));

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      observer.disconnect();
    };
  }, [readingMode, ayahs, activeSurah, currentSurahMeta.pageStart]);

  // Also auto-record the currently playing Ayah in real-time
  useEffect(() => {
    if (isPlaying && playingAyahDetails && playingAyahDetails.surahNumber === activeSurah) {
      handleRecordAyahRead(playingAyahDetails.surahNumber, playingAyahDetails.ayahNumber);
    }
  }, [isPlaying, playingAyahDetails, activeSurah]);

  // Load Mushaf Page when currentMushafPage changes in Mushaf Mode
  useEffect(() => {
    if (readingMode === 'mushaf') {
      setLoadingPage(true);
      fetchMushafPage(currentMushafPage).then((data) => {
        setMushafPageData(data);
        setLoadingPage(false);

        // Auto-save last read page and first ayah
        if (data && data.ayahs.length > 0) {
          const firstAyah = data.ayahs[0];
          saveQuranLastRead({
            surahNumber: firstAyah.surahNumber || activeSurah,
            ayahNumber: firstAyah.numberInSurah || 1,
            pageNumber: currentMushafPage,
            readingMode: 'mushaf',
          });
        }

        // Pre-fetch next page for seamless reading experience
        if (currentMushafPage < 604) {
          fetchMushafPage(currentMushafPage + 1).catch(() => {});
        }
      });
    }
  }, [currentMushafPage, readingMode]);

  const handleReloadMushafPage = () => {
    setLoadingPage(true);
    fetchMushafPage(currentMushafPage)
      .then((data) => {
        setMushafPageData(data);
        setLoadingPage(false);
      })
      .catch(() => {
        setLoadingPage(false);
      });
  };

  // Setup Audio Element with continuous playback & offline support
  useEffect(() => {
    const audio = new Audio();
    audioRef.current = audio;

    const handleEnded = () => {
      const details = playingAyahDetailsRef.current;
      const repeatTarget = hifzRepeatTargetRef.current;
      const doneSoFar = hifzRepeatDoneRef.current;

      // Hifz Repeat Check (0 = infinite repeat, >1 = repeat N times per Ayah)
      const isBismillahPrefix =
        details && details.surahNumber === 1 && details.ayahNumber === 1 && activeSurahRef.current !== 1;
      if (!isBismillahPrefix && details && (repeatTarget === 0 || doneSoFar < repeatTarget)) {
        const nextCount = doneSoFar + 1;
        hifzRepeatDoneRef.current = nextCount;
        setHifzRepeatDone(nextCount);
        playAyahDirectRef.current(details.surahNumber, details.ayahNumber, true);
        return;
      }

      // Reset repeat iteration before advancing
      hifzRepeatDoneRef.current = 1;
      setHifzRepeatDone(1);

      // If we have a page queue, play the next ayah
      setPageAudioQueue((prevQueue) => {
        if (prevQueue.length > 1) {
          const nextQueue = prevQueue.slice(1);
          const nextItem = nextQueue[0];
          playAyahDirectRef.current(nextItem.surah, nextItem.ayah);
          return nextQueue;
        } else if (isContinuousPlayRef.current) {
          // If continuous play, advance to next ayah
          if (details) {
            const { surahNumber, ayahNumber } = details;
            // If Bismillah (1:1) finished playing for a surah > 1, start Ayah 1 of that surah
            if (surahNumber === 1 && ayahNumber === 1 && activeSurahRef.current !== 1) {
              playAyahDirectRef.current(activeSurahRef.current, 1);
              return [];
            }
            // For Surah 1, if Bismillah (1:1) finished, advance to Ayah 2
            if (surahNumber === 1 && ayahNumber === 1) {
              playAyahDirectRef.current(1, 2);
              return [];
            }
            const sMeta = SURAH_LIST.find((s) => s.number === surahNumber);
            if (sMeta && ayahNumber < sMeta.numberOfAyahs) {
              playAyahDirectRef.current(surahNumber, ayahNumber + 1);
            } else if (surahNumber < 114) {
              playAyahDirectRef.current(surahNumber + 1, 1);
            } else {
              setIsPlaying(false);
              setPlayingAyahKey(null);
              setPlayingAyahDetails(null);
              playingAyahDetailsRef.current = null;
            }
          }
          return [];
        } else {
          setIsPlaying(false);
          setPlayingAyahKey(null);
          setPlayingAyahDetails(null);
          playingAyahDetailsRef.current = null;
          return [];
        }
      });
    };

    const handleError = () => {
      setIsPlaying(false);
      setPlayingAyahKey(null);
      setPlayingAyahDetails(null);
      playingAyahDetailsRef.current = null;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        showToast('অফলাইন মোড: এই সূরার অডিও ক্যাশ করা নেই — প্রথমে অডিওসহ ডাউনলোড করুন');
      }
    };

    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);

    return () => {
      audio.pause();
      if (cachedBlobRevokeRef.current) {
        cachedBlobRevokeRef.current();
        cachedBlobRevokeRef.current = null;
      }
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
    };
  }, []);

  // Keep isContinuousPlay in ref
  useEffect(() => {
    isContinuousPlayRef.current = isContinuousPlay;
  }, [isContinuousPlay]);

  // Keep playingAyahDetails in ref
  useEffect(() => {
    playingAyahDetailsRef.current = playingAyahDetails;
  }, [playingAyahDetails]);

  // Play Ayah Direct Helper (checks Offline Cache Storage first, then network)
  const playAyahDirect = async (surahNum: number, ayahNum: number, isRepeatLoop = false) => {
    if (!isRepeatLoop) {
      hifzRepeatDoneRef.current = 1;
      setHifzRepeatDone(1);
    }

    const sMeta = SURAH_LIST.find((s) => s.number === surahNum);
    const key = `${surahNum}_${ayahNum}`;
    const remoteUrl = getAyahAudioUrl(surahNum, ayahNum, selectedReciterRef.current);
    const resolved = await resolveCachedAudioUrl(remoteUrl);

    // If offline and track is not locally cached, notify cleanly
    if (resolved.src === remoteUrl && typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsPlaying(false);
      setPlayingAyahKey(null);
      setPlayingAyahDetails(null);
      playingAyahDetailsRef.current = null;
      showToast('অফলাইন মোড: অডিও শুনতে সূরাটি "অডিওসহ সেভ" করুন বা ইন্টারনেট চালু করুন');
      return;
    }

    if (cachedBlobRevokeRef.current) {
      cachedBlobRevokeRef.current();
      cachedBlobRevokeRef.current = null;
    }
    if (resolved.revoke) {
      cachedBlobRevokeRef.current = resolved.revoke;
    }

    if (audioRef.current) {
      audioRef.current.src = resolved.src;
      audioRef.current.playbackRate = playbackSpeedRef.current;
      audioRef.current
        .play()
        .then(() => {
          if (audioRef.current) {
            audioRef.current.playbackRate = playbackSpeedRef.current;
          }
          setIsPlaying(true);
          setPlayingAyahKey(key);
          const details = {
            surahNumber: surahNum,
            surahNameBangla: sMeta?.nameBangla || `সূরা ${surahNum}`,
            ayahNumber: ayahNum,
          };
          setPlayingAyahDetails(details);
          playingAyahDetailsRef.current = details;
        })
        .catch((err) => {
          console.warn('Audio play error:', err);
          setIsPlaying(false);
          setPlayingAyahKey(null);
          setPlayingAyahDetails(null);
          playingAyahDetailsRef.current = null;
          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            showToast('অফলাইন মোড: অডিও শোনার জন্য ইন্টারনেট বা অফলাইন ডাউনলোড প্রয়োজন');
          } else {
            showToast('অডিও প্লে হতে সমস্যা হয়েছে, ইন্টারনেট সংযোগ চেক করুন');
          }
        });
    }
  };

  playAyahDirectRef.current = playAyahDirect;

  // Advance to next ayah
  const handleAdvanceNextAyah = () => {
    const details = playingAyahDetailsRef.current;
    if (!details) return;
    const { surahNumber, ayahNumber } = details;
    const sMeta = SURAH_LIST.find((s) => s.number === surahNumber);

    if (sMeta && ayahNumber < sMeta.numberOfAyahs) {
      playAyahDirect(surahNumber, ayahNumber + 1);
    } else if (surahNumber < 114) {
      playAyahDirect(surahNumber + 1, 1);
    } else {
      setIsPlaying(false);
      setPlayingAyahKey(null);
      setPlayingAyahDetails(null);
      playingAyahDetailsRef.current = null;
    }
  };

  // Play Page (queues all ayahs on this page in sequential order)
  const handlePlayCurrentPage = () => {
    if (!mushafPageData?.ayahs || mushafPageData.ayahs.length === 0) return;

    if (isPlaying) {
      if (audioRef.current) audioRef.current.pause();
      setIsPlaying(false);
      setPlayingAyahKey(null);
      setPlayingAyahDetails(null);
      playingAyahDetailsRef.current = null;
      setPageAudioQueue([]);
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      showToast('অফলাইন মোড: অডিও শোনার জন্য ইন্টারনেট প্রয়োজন');
      return;
    }

    const queue = mushafPageData.ayahs.map((a) => ({
      surah: a.surahNumber,
      ayah: a.numberInSurah,
    }));

    setPageAudioQueue(queue);
    const first = queue[0];
    playAyahDirect(first.surah, first.ayah);
    showToast(`পৃষ্ঠা ${toBengaliNumber(currentMushafPage)}-এর তিলাওয়াত শুরু হয়েছে`);
  };

  // Toggle Ayah Audio
  const handleToggleAyahAudio = (surahNum: number, ayahNum: number) => {
    triggerHaptic(20);
    const key = `${surahNum}_${ayahNum}`;

    if (playingAyahKey === key && isPlaying) {
      if (audioRef.current) audioRef.current.pause();
      setIsPlaying(false);
      setPlayingAyahKey(null);
      setPlayingAyahDetails(null);
      playingAyahDetailsRef.current = null;
      setPageAudioQueue([]);
    } else {
      setIsContinuousPlay(true);
      isContinuousPlayRef.current = true;
      setPageAudioQueue([]);
      playAyahDirect(surahNum, ayahNum);
    }
  };

  // Bookmark Toggle
  const handleToggleAyahBookmark = (surahNum: number, ayahNum: number) => {
    triggerHaptic(15);
    const key = `${surahNum}_${ayahNum}`;
    setBookmarkedAyahs((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem('noor_quran_ayah_bookmarks_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      showToast(next[key] ? 'আয়াত বুকমার্কে সংরক্ষিত' : 'বুকমার্ক সরানো হয়েছে');
      return next;
    });
  };

  // Share Ayah
  const handleShareAyah = (ayah: AyahItem | MushafPageAyah, surahName: string) => {
    triggerHaptic(15);
    const shareText = `সূরা ${surahName} (আয়াত: ${ayah.numberInSurah})\n\n${ayah.textArabic}\n\nঅর্থ: "${ayah.translationBn}"\n\n— Deen Day`;

    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator.share({
        title: `সূরা ${surahName} — আয়াত ${ayah.numberInSurah}`,
        text: shareText,
      }).catch(() => {});
    } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(shareText);
      showToast('আয়াত ও অর্থ ক্লিপবোর্ডে কপি করা হয়েছে');
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const handleCyclePlaybackSpeed = () => {
    triggerHaptic(10);
    const speeds = [0.75, 1, 1.25, 1.5];
    const nextIdx = (speeds.indexOf(playbackSpeed) + 1) % speeds.length;
    const next = speeds[nextIdx];
    setPlaybackSpeed(next);
    showToast(language === 'bn' ? `তিলাওয়াত গতি: ${next}x` : `Speed: ${next}x`);
  };

  const handleCycleHifzRepeat = () => {
    triggerHaptic(10);
    const modes = [1, 3, 5, 10, 0]; // 0 = infinity
    const nextIdx = (modes.indexOf(hifzRepeatTarget) + 1) % modes.length;
    const next = modes[nextIdx];
    setHifzRepeatTarget(next);
    hifzRepeatDoneRef.current = 1;
    setHifzRepeatDone(1);
    showToast(
      next === 0
        ? language === 'bn'
          ? 'হিফজ পুনরাবৃত্তি: অসীম (∞)'
          : 'Hifz Repeat: Infinite (∞)'
        : next === 1
        ? language === 'bn'
          ? 'স্বাভাবিক ধারাবাহিক পাঠ (১x)'
          : 'Normal Play (1x)'
        : language === 'bn'
        ? `প্রতি আয়াত ${toBengaliNumber(next)} বার পুনরাবৃত্তি`
        : `Repeat each Ayah ${next}x`
    );
  };

  const handleDownloadOfflineSurah = async (includeAudio: boolean) => {
    triggerHaptic(20);
    setDownloadProgress({ completed: 0, total: currentSurahMeta.numberOfAyahs + 1 });
    const res = await downloadSurahForOffline(
      activeSurah,
      selectedReciter,
      includeAudio,
      (completed, total) => setDownloadProgress({ completed, total })
    );
    setDownloadProgress(null);
    setOfflineStatus(getOfflineSurahStatus(activeSurah));
    if (res.success) {
      showToast(
        includeAudio && res.audioCached
          ? language === 'bn'
            ? `সূরা ${currentSurahMeta.nameBangla} অডিওসহ অফলাইনে সংরক্ষিত হয়েছে`
            : `Surah ${currentSurahMeta.nameEnglish} & audio saved offline`
          : language === 'bn'
          ? `সূরা ${currentSurahMeta.nameBangla} অফলাইনে সংরক্ষিত হয়েছে`
          : `Surah ${currentSurahMeta.nameEnglish} saved offline`
      );
    } else {
      showToast(language === 'bn' ? 'অফলাইন ডাউনলোড ব্যর্থ হয়েছে' : 'Offline download failed');
    }
  };

  const handleRemoveOfflineSurah = async () => {
    triggerHaptic(15);
    await removeOfflineSurah(activeSurah);
    setOfflineStatus(getOfflineSurahStatus(activeSurah));
    showToast(language === 'bn' ? 'অফলাইন ক্যাশ সরানো হয়েছে' : 'Offline cache cleared');
  };

  const handleToggleTafsir = async (ayah: AyahItem) => {
    triggerHaptic(12);
    const key = `${activeSurah}_${ayah.numberInSurah}`;
    if (expandedTafsirKey === key) {
      setExpandedTafsirKey(null);
      return;
    }
    setExpandedTafsirKey(key);
    if (tafsirMap[key]) return;

    setLoadingTafsirKey(key);
    const entry = await fetchConciseAyahTafsir(
      activeSurah,
      ayah.numberInSurah,
      ayah.translationBn,
      ayah.translationEn || '',
      language
    );
    setTafsirMap((prev) => ({ ...prev, [key]: entry }));
    setLoadingTafsirKey(null);
  };

  const handleOpenAyahImageCard = (ayah: AyahItem) => {
    triggerHaptic(15);
    const isAyah1Other = activeSurah !== 1 && ayah.numberInSurah === 1;
    const useIndo = useIndoPakScript && !!ayah.textIndoPak;
    const baseText = useIndo ? ayah.textIndoPak! : ayah.textArabic;
    const stripped = isAyah1Other ? stripBismillahPrefix(baseText) : baseText;
    const rawArabic = useIndo ? cleanIndoPakQuranText(stripped) : normalizeQuranArabic(stripped);
    setCardModalPayload({
      surahNumber: activeSurah,
      surahNameBn: currentSurahMeta.nameBangla,
      surahNameEn: currentSurahMeta.nameEnglish,
      ayahNumber: ayah.numberInSurah,
      textArabic: rawArabic,
      translationBn: ayah.translationBn,
      translationEn: ayah.translationEn,
    });
  };

  const handleSelectFont = (fontId: ArabicFontFamily) => {
    triggerHaptic(15);
    setSelectedArabicFont(fontId);
    if (onChangeArabicFont) onChangeArabicFont(fontId);
    if (
      (fontId === 'indopak-nastaleeq' || fontId === 'alqalam-majeed' || fontId === 'noorehidayat') &&
      mushafEdition === 'standard'
    ) {
      setMushafEdition('indo_pak');
      try {
        localStorage.setItem('noor_quran_mushaf_edition', 'indo_pak');
      } catch {
        // ignore
      }
    } else if (fontId === 'uthmanic-hafs' && mushafEdition !== 'standard') {
      setMushafEdition('standard');
      try {
        localStorage.setItem('noor_quran_mushaf_edition', 'standard');
      } catch {
        // ignore
      }
    }
    try {
      localStorage.setItem('noor_quran_user_arabic_font', fontId);
      localStorage.setItem('noor_quran_noorani_font_migrated_v1', 'true');
    } catch {
      // ignore
    }
  };

  const handleToggleMode = (mode: QuranReadingMode) => {
    triggerHaptic(15);
    setReadingMode(mode);
    try {
      localStorage.setItem('noor_quran_reading_mode', mode);
    } catch {
      // ignore
    }
    showToast(mode === 'mushaf' ? 'মুসহাফ পেজ মোড সক্রিয়' : 'স্টাডি মোড সক্রিয়');
  };

  const handleSelectMushafEdition = (ed: MushafEdition) => {
    triggerHaptic(15);
    setMushafEdition(ed);
    try {
      localStorage.setItem('noor_quran_mushaf_edition', ed);
    } catch {
      // ignore
    }
    if (ed === 'tajweed' && !showTajweed) {
      onToggleTajweed();
    }
  };

  const handleToggleColorBlindMode = () => {
    triggerHaptic(15);
    setColorBlindMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('noor_quran_tajweed_colorblind', next.toString());
      } catch {
        // ignore
      }
      showToast(next ? 'কালার-ব্লাইন্ড মোড চালু' : 'কালার-ব্লাইন্ড মোড বন্ধ');
      return next;
    });
  };



  const isSurahBookmarked = bookmarks.includes(activeSurah);

  return (
    <div className="min-h-screen bg-[#F3FAF9] dark:bg-[#083B40] pb-28 text-[#123234] dark:text-[#F3FAF9] transition-colors duration-200">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-[#0F5F62] text-white px-4 py-2 rounded-2xl shadow-xl text-xs font-semibold animate-in fade-in slide-in-from-top-2 border border-[#B9E2DD]/30">
          {toastMessage}
        </div>
      )}

      {/* =========================================================================
          TOP UNIFIED NAVIGATION BAR (Clean, non-colliding, mobile-ergonomic)
          ========================================================================= */}
      <header className="sticky top-0 z-30 w-full bg-white/95 dark:bg-[#083B40]/95 backdrop-blur-md border-b border-[#D7E9E7] dark:border-[#13545A] transition-colors shadow-2xs pt-[max(0.5rem,env(safe-area-inset-top,0px))] pb-2">
        <div className="max-w-4xl mx-auto px-3 sm:px-4 flex items-center justify-between gap-2">
          {/* Left Zone: Back Button + Surah Selector (also opens Surah Search/Jump sheet) */}
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {onBack && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(15);
                  onBack();
                }}
                className="w-10 h-10 shrink-0 rounded-xl bg-[#F3FAF9] dark:bg-[#0C454B] text-[#0F5F62] dark:text-[#B9E2DD] hover:bg-[#B9E2DD]/30 active:scale-95 transition-all flex items-center justify-center border border-[#D7E9E7] dark:border-[#13545A] cursor-pointer shadow-2xs"
                title={language === 'bn' ? 'হোমে ফিরে যান' : 'Back to Home'}
                aria-label="Back"
              >
                <ChevronLeft className="w-5 h-5 stroke-[2.3]" />
              </button>
            )}

            {/* Surah Selector & Search Dropdown */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic(15);
                setShowSurahModal(true);
              }}
              className="min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-[#F3FAF9] dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] text-xs sm:text-sm font-bold text-[#123234] dark:text-[#F3FAF9] hover:border-[#0F5F62]/40 transition-all flex items-center justify-between gap-1.5 shadow-2xs cursor-pointer min-w-0 flex-1 max-w-[230px] sm:max-w-[270px]"
              title={language === 'bn' ? 'সূরা নির্বাচন বা খুঁজুন' : 'Select or Search Surah'}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <Search className="w-3.5 h-3.5 text-[#0F5F62] dark:text-[#B9E2DD] shrink-0" />
                <span className="truncate">
                  {currentSurahMeta.number}. {language === 'bn' ? currentSurahMeta.nameBangla : currentSurahMeta.nameEnglish}
                </span>
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#0F5F62] dark:text-[#B9E2DD] shrink-0" />
            </button>
          </div>

          {/* Right Zone: Mode Toggle & Action Buttons */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Reading Mode Segmented Control */}
            <div className="p-0.5 rounded-xl bg-[#F3FAF9] dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] flex items-center text-[11px] sm:text-xs">
              <button
                type="button"
                onClick={() => handleToggleMode('mushaf')}
                className={`min-h-[34px] py-1 px-2 sm:px-2.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1 ${
                  readingMode === 'mushaf'
                    ? 'bg-[#0F5F62] dark:bg-[#B9E2DD] text-white dark:text-[#083B40] shadow-xs'
                    : 'text-[#123234] dark:text-[#F3FAF9] hover:text-[#0F5F62]'
                }`}
                title="মুসহাফ পেজ মোড"
              >
                <Book className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xs:inline">{language === 'bn' ? 'মুসহাফ' : 'Mushaf'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleToggleMode('study')}
                className={`min-h-[34px] py-1 px-2 sm:px-2.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1 ${
                  readingMode === 'study'
                    ? 'bg-[#0F5F62] dark:bg-[#B9E2DD] text-white dark:text-[#083B40] shadow-xs'
                    : 'text-[#123234] dark:text-[#F3FAF9] hover:text-[#0F5F62]'
                }`}
                title="স্টাডি মোড"
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xs:inline">{language === 'bn' ? 'স্টাডি' : 'Study'}</span>
              </button>
            </div>

            {/* Bookmark Surah Button */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic(15);
                onToggleBookmark(activeSurah);
              }}
              className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-all shadow-2xs cursor-pointer ${
                isSurahBookmarked
                  ? 'bg-[#0F5F62] text-white border-[#0F5F62]'
                  : 'bg-white dark:bg-[#0C454B] border-[#D7E9E7] dark:border-[#13545A] text-[#0F5F62] dark:text-[#B9E2DD] hover:bg-[#F3FAF9]'
              }`}
              title={language === 'bn' ? 'সূরা বুকমার্ক করুন' : 'Bookmark Surah'}
              aria-label="Bookmark"
            >
              <Bookmark className={`w-4 h-4 ${isSurahBookmarked ? 'fill-current' : ''}`} />
            </button>

            {/* Reading Settings Sheet Button */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic(15);
                setShowSettingsSheet(true);
              }}
              className="w-10 h-10 rounded-xl bg-white dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] flex items-center justify-center text-[#0F5F62] dark:text-[#B9E2DD] hover:bg-[#F3FAF9] transition-all shadow-2xs cursor-pointer"
              title={language === 'bn' ? 'পঠন ও ফন্ট সেটিংস' : 'Reading Settings'}
              aria-label="Reading Settings"
            >
              <Sliders className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* =========================================================================
          MAIN READING VIEW (Mushaf Mode vs Study Mode)
          ========================================================================= */}
      {readingMode === 'mushaf' ? (
        /* -----------------------------------------------------------------------
           1. COLOR-CODED MUSHAF MODE (Book-like Quran page by page)
           ----------------------------------------------------------------------- */
        <main className="max-w-4xl mx-auto px-2 sm:px-4 pt-3 pb-8">
          <MushafPageView
            pageData={mushafPageData}
            loading={loadingPage}
            currentPageNumber={currentMushafPage}
            totalPages={604}
            mushafEdition={mushafEdition}
            selectedFont={selectedArabicFont}
            showTajweed={showTajweed}
            colorBlindMode={colorBlindMode}
            isPlaying={isPlaying}
            playingAyahKey={playingAyahKey}
            isBookmarked={isSurahBookmarked}
            onPrevPage={() => setCurrentMushafPage((p) => Math.max(1, p - 1))}
            onNextPage={() => setCurrentMushafPage((p) => Math.min(604, p + 1))}
            onJumpToPage={(pageNum) => setCurrentMushafPage(pageNum)}
            onJumpToJuz={(juzNum) => {
              const target = SURAH_LIST.find((s) => s.juzStart === juzNum);
              if (target) setCurrentMushafPage(target.pageStart);
            }}
            onJumpToSurah={(sNum) => {
              setActiveSurah(sNum);
              const target = SURAH_LIST.find((s) => s.number === sNum);
              if (target) setCurrentMushafPage(target.pageStart);
            }}
            onToggleBookmark={() => onToggleBookmark(activeSurah)}
            onPlayAyah={(ayah) => handleToggleAyahAudio(ayah.surahNumber, ayah.numberInSurah)}
            onPlayCurrentPage={handlePlayCurrentPage}
            onToggleAudioPause={() => {
              if (audioRef.current) {
                if (isPlaying) {
                  audioRef.current.pause();
                  setIsPlaying(false);
                } else {
                  audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
                }
              }
            }}
            onToggleTajweed={onToggleTajweed}
            onToggleColorBlind={handleToggleColorBlindMode}
            onChangeEdition={handleSelectMushafEdition}
            onChangeFont={handleSelectFont}
            language={language}
            isDistractionFree={isDistractionFree}
            onToggleDistractionFree={() => setIsDistractionFree((prev) => !prev)}
            onRetryPage={handleReloadMushafPage}
          />
        </main>
      ) : (
        /* -----------------------------------------------------------------------
           2. STUDY MODE: Ayah Cards with Bengali Meaning & NO Pronunciation
           - Arabic verified and visually dominant
           - Bengali meaning below with toggle: “অর্থ দেখুন / অর্থ লুকান”
           - Pronunciation/transliteration completely removed as requested
           ----------------------------------------------------------------------- */
        <main className="max-w-3xl mx-auto px-4 pt-4 space-y-4">
          {/* Surah Banner & Meaning Toggle Button */}
          <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
            <div>
              <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                <span className="text-base sm:text-lg font-bold text-[#123234] dark:text-white font-bengali">
                  {language === 'bn' ? `সূরা ${currentSurahMeta.nameBangla}` : `Surah ${currentSurahMeta.nameEnglish}`}
                </span>
                <span className="text-xs font-mono text-[#5E7475] dark:text-[#B9E2DD]/80">
                  {language === 'bn'
                    ? `(${currentSurahMeta.revelationTypeBn} · ${toBengaliNumber(currentSurahMeta.numberOfAyahs)} আয়াত)`
                    : `(${currentSurahMeta.revelationType === 'Meccan' ? 'Meccan' : 'Medinan'} · ${currentSurahMeta.numberOfAyahs} Ayahs)`}
                </span>
              </div>
              <p className="text-xs text-[#5E7475] dark:text-[#B9E2DD]/80 font-bengali mt-0.5">
                {language === 'bn'
                  ? `পারা ${toBengaliNumber(currentSurahMeta.juzStart)} · পৃষ্ঠা ${toBengaliNumber(currentSurahMeta.pageStart)}`
                  : `Juz ${currentSurahMeta.juzStart} · Page ${currentSurahMeta.pageStart}`}
              </p>
            </div>

            {/* Buttons: Font, Meaning, Listen */}
            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2">
              {/* Arabic Font Selector in Study Mode */}
              <div className="relative">
                <button
                  onClick={() => {
                    triggerHaptic(15);
                    setShowStudyFontMenu(!showStudyFontMenu);
                  }}
                  className="min-h-[40px] py-2 px-3 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] text-xs font-bold text-[#0F5F62] dark:text-[#B9E2DD] hover:bg-[#B9E2DD]/30 transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  title={language === 'bn' ? 'আরবি ফন্ট পরিবর্তন করুন' : 'Change Arabic font'}
                >
                  <Type className="w-3.5 h-3.5" />
                  <span>
                    {language === 'bn'
                      ? (ARABIC_FONTS.find((f) => f.id === selectedArabicFont)?.labelBn || 'ফন্ট')
                      : (ARABIC_FONTS.find((f) => f.id === selectedArabicFont)?.name.split(' ')[0] || 'Font')}
                  </span>
                  <ChevronDown className={`w-3 h-3 transition-transform ${showStudyFontMenu ? 'rotate-180' : ''}`} />
                </button>

                {showStudyFontMenu && (
                  <div className="absolute top-full mt-1.5 left-0 sm:left-auto sm:right-0 z-50 bg-white dark:bg-[#083B40] rounded-2xl shadow-xl border border-[#D7E9E7] dark:border-[#13545A] p-1.5 w-60 max-w-[calc(100vw-2rem)] space-y-1">
                    <div className="px-2 py-1 text-[10px] font-bold text-[#5E7475] dark:text-[#B9E2DD]/80 border-b border-[#D7E9E7]/60 dark:border-[#13545A]">
                      {language === 'bn' ? 'আরবি ফন্ট নির্বাচন করুন' : 'Select Arabic Font'}
                    </div>
                    {ARABIC_FONTS.map((f) => (
                      <button
                        key={f.id}
                        onClick={() => {
                          handleSelectFont(f.id);
                          setShowStudyFontMenu(false);
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors ${
                          selectedArabicFont === f.id
                            ? 'bg-[#0F5F62] text-white shadow-xs font-bold'
                            : 'hover:bg-[#F3FAF9] dark:hover:bg-[#0C454B] text-[#123234] dark:text-slate-200'
                        }`}
                      >
                        <span className="truncate">{f.name}</span>
                        <span className="font-arabic text-base ml-2 shrink-0" style={{ fontFamily: getArabicFontFamilyStyle(f.id) }}>
                          {f.id === 'uthmanic-hafs' || f.id === 'amiri-quran' || f.id === 'amiri' ? 'بِسْمِ ٱللَّهِ' : 'بِسۡمِ اللهِ'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* “Show / Hide Meaning” Toggle Button */}
              <button
                onClick={() => {
                  triggerHaptic(15);
                  setShowBengaliTranslation((prev) => {
                    const next = !prev;
                    try {
                      localStorage.setItem('noor_quran_study_show_meaning', next.toString());
                    } catch {
                      // ignore
                    }
                    showToast(
                      language === 'bn'
                        ? (next ? 'বাংলা অর্থ দৃশ্যমান' : 'বাংলা অর্থ লুকানো')
                        : (next ? 'Translation Visible' : 'Translation Hidden')
                    );
                    return next;
                  });
                }}
                className={`min-h-[40px] py-2 px-3.5 rounded-2xl border text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  showBengaliTranslation
                    ? 'bg-[#F3FAF9] dark:bg-[#083B40] border-[#D7E9E7] dark:border-[#13545A] text-[#0F5F62] dark:text-[#B9E2DD]'
                    : 'bg-[#0F5F62] text-white border-[#0F5F62]'
                }`}
              >
                {showBengaliTranslation ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>{language === 'bn' ? 'অর্থ লুকান' : 'Hide Meaning'}</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    <span>{language === 'bn' ? 'অর্থ দেখুন' : 'Show Meaning'}</span>
                  </>
                )}
              </button>

              {/* Hifz Repeat Toggle */}
              <button
                type="button"
                onClick={handleCycleHifzRepeat}
                className={`min-h-[40px] py-2 px-3 rounded-2xl border text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  hifzRepeatTarget !== 1
                    ? 'bg-[#0F5F62] text-white border-[#0F5F62]'
                    : 'bg-[#F3FAF9] dark:bg-[#083B40] border-[#D7E9E7] dark:border-[#13545A] text-[#0F5F62] dark:text-[#B9E2DD]'
                }`}
                title={language === 'bn' ? 'হিফজ পুনরাবৃত্তি (১x, ৩x, ৫x, ১০x, ∞)' : 'Hifz Ayah Repeat'}
              >
                <Repeat className="w-3.5 h-3.5" />
                <span>
                  {hifzRepeatTarget === 0
                    ? '∞'
                    : language === 'bn'
                    ? `${toBengaliNumber(hifzRepeatTarget)}x`
                    : `${hifzRepeatTarget}x`}
                </span>
              </button>

              {/* Playback Speed Toggle */}
              <button
                type="button"
                onClick={handleCyclePlaybackSpeed}
                className={`min-h-[40px] py-2 px-3 rounded-2xl border text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  playbackSpeed !== 1
                    ? 'bg-[#0F5F62] text-white border-[#0F5F62]'
                    : 'bg-[#F3FAF9] dark:bg-[#083B40] border-[#D7E9E7] dark:border-[#13545A] text-[#0F5F62] dark:text-[#B9E2DD]'
                }`}
                title={language === 'bn' ? 'অডিওর গতি পরিবর্তন করুন' : 'Playback Speed'}
              >
                <Gauge className="w-3.5 h-3.5" />
                <span className="font-mono tabular-nums">{playbackSpeed}x</span>
              </button>

              {/* Offline Surah Download Toggle */}
              {downloadProgress ? (
                <div className="min-h-[40px] py-2 px-3 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#0F5F62] text-xs font-bold text-[#0F5F62] dark:text-[#B9E2DD] flex items-center gap-1.5">
                  <Download className="w-3.5 h-3.5 animate-bounce" />
                  <span className="font-mono tabular-nums">
                    {downloadProgress.completed}/{downloadProgress.total}
                  </span>
                </div>
              ) : offlineStatus?.audioCached ? (
                <button
                  type="button"
                  onClick={handleRemoveOfflineSurah}
                  className="min-h-[40px] py-2 px-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 cursor-pointer"
                  title={language === 'bn' ? 'অডিওসহ অফলাইন সংরক্ষিত (মুছতে ট্যাপ করুন)' : 'Saved offline with audio'}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{language === 'bn' ? 'অফলাইন অডিও' : 'Offline Audio'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleDownloadOfflineSurah(true)}
                  className="min-h-[40px] py-2 px-3 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] text-xs font-bold text-[#0F5F62] dark:text-[#B9E2DD] hover:bg-[#B9E2DD]/30 flex items-center gap-1.5 cursor-pointer"
                  title={language === 'bn' ? 'অডিওসহ অফলাইনে সংরক্ষণ করুন' : 'Download Surah & Audio Offline'}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{language === 'bn' ? 'অফলাইন সেভ' : 'Save Offline'}</span>
                </button>
              )}

              <button
                onClick={() => {
                  triggerHaptic(20);
                  if (ayahs.length > 0) {
                    setIsContinuousPlay(true);
                    isContinuousPlayRef.current = true;
                    setPageAudioQueue([]);
                    // Recite Bismillah first for each surah (except Surah 9 At-Tawbah)
                    if (activeSurah !== 9) {
                      playAyahDirect(1, 1);
                      setPlayingAyahKey(activeSurah === 1 ? '1_1' : `${activeSurah}_bismillah`);
                    } else {
                      playAyahDirect(9, 1);
                    }
                    showToast(language === 'bn' ? `সূরা ${currentSurahMeta.nameBangla}-এর তিলাওয়াত শুরু হয়েছে` : `Recitation of Surah ${currentSurahMeta.nameEnglish} started`);
                  }
                }}
                className="min-h-[40px] py-2 px-3.5 rounded-2xl bg-[#0F5F62] text-white hover:bg-[#083B40] text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{language === 'bn' ? 'সূরা শুনুন' : 'Play Surah'}</span>
              </button>
            </div>
          </div>

          {/* Last Read Position and Progress Bar in Study Mode */}
          {lastReadAyah > 1 && (
            <div className="p-3.5 rounded-2xl bg-linear-to-r from-[#0F5F62]/10 via-[#0F5F62]/15 to-[#1FB5A2]/10 dark:from-[#0C454B]/50 dark:to-[#083B40]/40 border border-[#0F5F62]/20 dark:border-[#13545A] flex items-center justify-between gap-3 text-xs shadow-2xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#0F5F62] text-white flex items-center justify-center shrink-0 shadow-2xs">
                  <Bookmark className="w-4 h-4 fill-current text-[#B9E2DD]" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-[#0F5F62] dark:text-[#B9E2DD]">
                      {language === 'bn' ? `সর্বশেষ পঠিত: আয়াত ${toBengaliNumber(lastReadAyah)}` : `Last Read: Ayah ${lastReadAyah}`}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#0F5F62]/15 dark:bg-[#0F5F62]/40 text-[#0F5F62] dark:text-[#B9E2DD] font-mono font-bold">
                      {toBengaliNumber(Math.min(100, Math.round((lastReadAyah / currentSurahMeta.numberOfAyahs) * 100)))}% {language === 'bn' ? 'সম্পন্ন' : 'read'}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-slate truncate mt-0.5">
                    {language === 'bn' ? 'পূর্বের ছেড়ে যাওয়া আয়াত থেকে পড়া শুরু করুন' : 'Resume reading from where you left off'}
                  </p>
                </div>
              </div>

              <button
                onClick={() => {
                  triggerHaptic(15);
                  const el = document.getElementById(`study-ayah-${lastReadAyah}`);
                  if (el) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-[#0F5F62] hover:bg-[#123234] text-white text-xs font-bold shrink-0 transition-all cursor-pointer shadow-2xs flex items-center gap-1 active:scale-95"
              >
                <span>{language === 'bn' ? 'সেখানে যান' : 'Go to Ayah'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Static Centered Bismillah Header for Surahs 2-114 (except Surah 9 At-Tawbah and Surah 1 where Bismillah is Ayah 1) */}
          {activeSurah !== 9 && activeSurah !== 1 ? (
            <div
              className={`my-4 py-4 px-4 sm:px-6 rounded-3xl transition-all duration-300 text-center shadow-xs ${
                playingAyahKey === `${activeSurah}_bismillah`
                  ? 'bg-linear-to-b from-[#F3FAF9] via-white to-[#F3FAF9] dark:from-[#0C454B] dark:via-[#083B40] dark:to-[#0C454B] border-2 border-[#0F5F62] ring-4 ring-[#B9E2DD]/40 shadow-lg'
                  : 'bg-white dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A]'
              }`}
            >
              {/* Ornamental divider & title */}
              <div className="flex items-center justify-center gap-3 text-xs text-[#0F5F62] dark:text-[#B9E2DD] font-semibold mb-2">
                <span className="w-10 sm:w-16 h-px bg-linear-to-r from-transparent to-[#0F5F62]/50 dark:to-[#B9E2DD]/50" />
                <span className="px-3 py-0.5 rounded-full bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] font-bold">
                  {language === 'bn' ? 'বিসমিল্লাহ্' : 'Bismillah'}
                </span>
                <span className="w-10 sm:w-16 h-px bg-linear-to-l from-transparent to-[#0F5F62]/50 dark:to-[#B9E2DD]/50" />
              </div>

              {/* Authentic Noorani / Uthmani Bismillah Text */}
              <p
                className="text-2xl sm:text-3xl lg:text-4xl text-[#123234] dark:text-[#F3FAF9] font-normal font-arabic select-text tracking-normal leading-loose py-1"
                dir="rtl"
                style={{ fontFamily: getArabicFontFamilyStyle(selectedArabicFont) }}
              >
                {useIndoPakScript ? 'بِسۡمِ اللهِ الرَّحۡمٰنِ الرَّحِيۡمِ' : 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ'}
              </p>

              {/* Translation Meaning */}
              {showBengaliTranslation && (
                <p className="text-xs sm:text-sm text-[#1F2937] dark:text-slate-200 mt-2 font-normal font-bengali leading-relaxed max-w-lg mx-auto">
                  {language === 'bn'
                    ? 'পরম করুণাময়, অতি দয়ালু আল্লাহর নামে শুরু করছি।'
                    : 'In the name of Allah, the Entirely Merciful, the Especially Merciful.'}
                </p>
              )}

              {/* Dedicated Audio Listen button for Bismillah */}
              <div className="pt-2.5 mt-2.5 border-t border-[#D7E9E7]/60 dark:border-[#13545A] flex items-center justify-center gap-4 text-xs font-semibold text-[#0F5F62] dark:text-[#B9E2DD]">
                <button
                  onClick={() => {
                    triggerHaptic(15);
                    const isBismillahPlaying = playingAyahKey === `${activeSurah}_bismillah`;
                    if (isBismillahPlaying) {
                      if (audioRef.current) audioRef.current.pause();
                      setIsPlaying(false);
                      setPlayingAyahKey(null);
                    } else {
                      playAyahDirect(1, 1);
                      setPlayingAyahKey(`${activeSurah}_bismillah`);
                    }
                  }}
                  className="flex items-center gap-1.5 hover:underline cursor-pointer py-1 px-3 rounded-full hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] transition-colors"
                  title={language === 'bn' ? 'বিসমিল্লাহ্ তেলাওয়াত শুনুন' : 'Listen to Bismillah Recitation'}
                >
                  {playingAyahKey === `${activeSurah}_bismillah` ? (
                    <>
                      <Pause className="w-3.5 h-3.5 fill-current" />
                      <span>{language === 'bn' ? 'বিরতি' : 'Pause'}</span>
                      <span className="w-1.5 h-1.5 rounded-full bg-[#0F5F62] dark:bg-[#B9E2DD] animate-ping" />
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{language === 'bn' ? 'বিসমিল্লাহ্ শুনুন' : 'Listen Bismillah'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : activeSurah === 9 ? (
            <div className="my-3 py-2.5 px-4 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#B9E2DD] dark:border-[#13545A] text-center">
              <p className="text-xs text-[#0F5F62] dark:text-[#B9E2DD] font-medium">
                {language === 'bn'
                  ? 'কুরআনিক নিয়ম ও সর্বসম্মত বিধান অনুযায়ী সূরা আত-তাওবাহ্-এর শুরুতে বিসমিল্লাহ্ পাঠ করা হয় না।'
                  : 'By established Quranic consensus, Bismillah is not recited at the start of Surah At-Tawbah.'}
              </p>
            </div>
          ) : null}

          {/* Ayahs List */}
          {loadingAyahs ? (
            <div className="py-20 text-center space-y-3">
              <div className="w-8 h-8 rounded-full border-2 border-[#0F5F62] border-t-transparent animate-spin mx-auto" />
              <p className="text-xs text-[#5E7475] dark:text-[#B9E2DD]/80">
                {language === 'bn'
                  ? `সূরা ${currentSurahMeta.nameBangla}-এর আয়াতসমূহ লোড হচ্ছে...`
                  : `Loading verses of Surah ${currentSurahMeta.nameEnglish}...`}
              </p>
            </div>
          ) : ayahs.length === 0 ? (
            <div className="py-14 text-center space-y-3 bg-white dark:bg-[#0C454B] rounded-3xl border border-[#D7E9E7] dark:border-[#13545A] p-6 shadow-xs">
              <p className="text-sm font-bold text-[#123234] dark:text-slate-100">
                {language === 'bn'
                  ? `সূরা ${currentSurahMeta.nameBangla}-এর আয়াত লোড করা যায়নি`
                  : `Could not load verses of Surah ${currentSurahMeta.nameEnglish}`}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                {language === 'bn'
                  ? 'অনুগ্রহ করে ইন্টারনেট সংযোগ চালু করে পুনরায় চেষ্টা করুন। একবার লোড হলে সম্পূর্ণ সূরাটি অফলাইনে সংরক্ষিত থাকবে।'
                  : 'Please check your internet connection and tap retry. Once loaded, it is saved offline.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(15);
                  setLoadingAyahs(true);
                  fetchSurahAyahs(activeSurah).then((data) => {
                    setAyahs(data);
                    setLoadingAyahs(false);
                  });
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F5F62] hover:bg-[#0D4E50] text-white text-xs font-bold transition-all shadow-xs cursor-pointer active:scale-95"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{language === 'bn' ? 'পুনরায় চেষ্টা করুন' : 'Retry'}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {ayahs.map((ayah) => {
                const ayahKey = `${activeSurah}_${ayah.numberInSurah}`;
                const isPlayingThis = playingAyahKey === ayahKey && isPlaying;
                const isBookmarkedThis = !!bookmarkedAyahs[ayahKey];
                const displayedAyahNumber = ayah.numberInSurah;
                const isLastReadThis = ayah.numberInSurah === lastReadAyah;

                return (
                  <div
                    key={ayah.numberInSurah}
                    id={`study-ayah-${ayah.numberInSurah}`}
                    data-ayah-number={ayah.numberInSurah}
                    onClick={() => handleRecordAyahRead(activeSurah, ayah.numberInSurah, ayah.page)}
                    className={`p-4 sm:p-5 rounded-3xl transition-all duration-300 space-y-3 shadow-2xs cursor-pointer ${
                      isPlayingThis
                        ? 'bg-linear-to-b from-[#F3FAF9] via-white to-[#F3FAF9] dark:from-[#0C454B] dark:via-[#083B40] dark:to-[#0C454B] border-2 border-[#0F5F62] ring-4 ring-[#B9E2DD]/40 shadow-lg'
                        : isLastReadThis
                        ? 'bg-white dark:bg-[#0C454B] border-2 border-[#0F5F62]/60 dark:border-[#B9E2DD]/60 ring-2 ring-[#B9E2DD]/30 shadow-xs'
                        : 'bg-white dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A]'
                    }`}
                  >
                    {/* Ayah Card Top: Number badge & Playing Status */}
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#5E7475] dark:text-[#A2C0BE] border-b border-[#D7E9E7]/60 dark:border-[#13545A] pb-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#F3FAF9] dark:bg-[#083B40] text-[#0F5F62] dark:text-[#B9E2DD] font-mono font-bold border border-[#D7E9E7] dark:border-[#13545A]">
                          {language === 'bn' ? `আয়াত ${toBengaliNumber(displayedAyahNumber)}` : `Ayah ${displayedAyahNumber}`}
                        </span>
                        {isLastReadThis && (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#0F5F62]/15 text-[#0F5F62] dark:text-[#B9E2DD] border border-[#0F5F62]/30 text-[10px] font-bold flex items-center gap-1 shadow-2xs">
                            <span>{language === 'bn' ? 'সর্বশেষ পঠিত' : 'Last Read'}</span>
                          </span>
                        )}
                        {isPlayingThis && (
                          <motion.span
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0F5F62] text-white text-[10px] font-bold shadow-xs"
                          >
                            <Volume2 className="w-3 h-3 animate-pulse text-[#B9E2DD]" />
                            <span>{language === 'bn' ? 'তিলাওয়াত চলছে' : 'Reciting'}</span>
                            <span className="w-1 h-2.5 bg-[#B9E2DD] rounded-full animate-pulse" />
                            <span className="w-1 h-3.5 bg-[#B9E2DD] rounded-full animate-pulse delay-75" />
                            <span className="w-1 h-2 bg-[#B9E2DD] rounded-full animate-pulse delay-150" />
                          </motion.span>
                        )}
                      </div>
                      <span className="text-[11px] font-mono text-[#5E7475] dark:text-[#A2C0BE] shrink-0">
                        {language === 'bn'
                          ? `পারা ${toBengaliNumber(ayah.juz)} · পৃষ্ঠা ${toBengaliNumber(ayah.page)}`
                          : `Juz ${ayah.juz} · Page ${ayah.page}`}
                      </span>
                    </div>

                    {/* Prominent Verified Arabic Text (Deep Charcoal/White, Pearl glow when playing) */}
                    <div
                      className={`py-3 px-3.5 rounded-2xl text-center transition-all duration-300 ${
                        isPlayingThis
                          ? 'bg-[#B9E2DD]/25 dark:bg-[#B9E2DD]/15 ring-2 ring-[#0F5F62] dark:ring-[#B9E2DD] shadow-xs'
                          : ''
                      }`}
                      dir="rtl"
                    >
                      <p
                        className="font-normal font-arabic select-text text-[#123234] dark:text-[#F3FAF9]"
                        style={{
                          fontSize: `${arabicFontSize}px`,
                          lineHeight: lineSpacing,
                          fontFamily: getArabicFontFamilyStyle(selectedArabicFont),
                        }}
                      >
                        {(() => {
                          const isAyah1OfOtherSurah = activeSurah !== 1 && ayah.numberInSurah === 1;
                          const hasIndoPak = useIndoPakScript && !!ayah.textIndoPak;
                          const sourceText = hasIndoPak ? ayah.textIndoPak! : ayah.textArabic;
                          let rawArabic = hasIndoPak
                            ? cleanIndoPakQuranText(isAyah1OfOtherSurah ? stripBismillahPrefix(sourceText) : sourceText)
                            : normalizeQuranArabic(isAyah1OfOtherSurah ? stripBismillahPrefix(sourceText) : sourceText);
                          if (isAyah1OfOtherSurah && /^[\s\uFEFF\u200B\u200C]*بِ?س[ْۡ]?مِ?/u.test(rawArabic)) {
                            rawArabic = hasIndoPak
                              ? cleanIndoPakQuranText(stripBismillahPrefix(rawArabic))
                              : normalizeQuranArabic(stripBismillahPrefix(rawArabic));
                          }
                          const rawTajweed = showTajweed ? applyAccessibleTajweed(rawArabic, hasIndoPak) : undefined;

                          if (showTajweed && rawTajweed) {
                            return <span dangerouslySetInnerHTML={{ __html: rawTajweed }} />;
                          }
                          return rawArabic;
                        })()}
                        <span
                          className="inline-flex items-center justify-center mx-1.5 align-middle select-none"
                          dir="ltr"
                          title={language === 'bn' ? `আয়াত ${toBengaliNumber(ayah.numberInSurah)}` : `Ayah ${ayah.numberInSurah}`}
                        >
                          <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1 text-[11px] font-bold rounded-full border border-[#0F5F62]/60 dark:border-[#B9E2DD]/70 bg-[#F3FAF9] dark:bg-[#083B40] text-[#0F5F62] dark:text-[#B9E2DD]">
                            {language === 'bn' ? toBengaliNumber(ayah.numberInSurah) : ayah.numberInSurah}
                          </span>
                        </span>
                      </p>
                    </div>

                    {/* Translation Meaning (Visible only when showBengaliTranslation is true) */}
                    {showBengaliTranslation && (
                      <div className="text-center px-2 sm:px-6 pt-1">
                        {language === 'en' ? (
                          ayah.translationEn ? (
                            <p
                              className="text-[#1F2937] dark:text-slate-100 font-sans leading-relaxed font-normal"
                              style={{ fontSize: `${bengaliFontSize}px` }}
                            >
                              "{ayah.translationEn}"
                            </p>
                          ) : null
                        ) : ayah.translationBn ? (
                          <p
                            className="text-[#1F2937] dark:text-slate-100 font-bengali leading-relaxed font-normal"
                            style={{ fontSize: `${bengaliFontSize}px` }}
                          >
                            "{ayah.translationBn}"
                          </p>
                        ) : null}
                      </div>
                    )}

                    {/* Optional Secondary English Translation if user specifically enabled it in Bengali mode */}
                    {language === 'bn' && showEnglishTranslation && ayah.translationEn && (
                      <div className="text-center px-2 sm:px-6 pt-0.5">
                        <p className="text-xs sm:text-sm text-[#6B7280] dark:text-slate-400 italic font-sans leading-relaxed">
                          {ayah.translationEn}
                        </p>
                      </div>
                    )}

                    {/* Controls: Listen, Tafsir, Bookmark, Image Card, Share */}
                    <div className="pt-2 border-t border-[#D7E9E7]/60 dark:border-[#13545A] grid grid-cols-5 gap-1 text-[11px] sm:text-xs font-semibold text-[#0F5F62] dark:text-[#B9E2DD]">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRecordAyahRead(activeSurah, ayah.numberInSurah, ayah.page);
                          handleToggleAyahAudio(activeSurah, ayah.numberInSurah);
                        }}
                        className="min-h-[42px] flex items-center justify-center gap-1 rounded-xl hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] transition-colors cursor-pointer px-1"
                        title={language === 'bn' ? 'তেলাওয়াত শুনুন' : 'Listen Recitation'}
                      >
                        {isPlayingThis ? (
                          <>
                            <Pause className="w-3.5 h-3.5 fill-current shrink-0" />
                            <span className="truncate">{language === 'bn' ? 'বিরতি' : 'Pause'}</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{language === 'bn' ? 'শুনুন' : 'Play'}</span>
                          </>
                        )}
                      </button>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleTafsir(ayah);
                        }}
                        className={`min-h-[42px] flex items-center justify-center gap-1 rounded-xl transition-colors cursor-pointer px-1 ${
                          expandedTafsirKey === ayahKey
                            ? 'bg-[#0F5F62] text-white'
                            : 'hover:bg-[#F3FAF9] dark:hover:bg-[#083B40]'
                        }`}
                        title={language === 'bn' ? 'সংক্ষিপ্ত তাফসীর দেখুন' : 'View Concise Tafsir'}
                      >
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{language === 'bn' ? 'তাফসীর' : 'Tafsir'}</span>
                      </button>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRecordAyahRead(activeSurah, ayah.numberInSurah, ayah.page);
                          handleToggleAyahBookmark(activeSurah, ayah.numberInSurah);
                        }}
                        className="min-h-[42px] flex items-center justify-center gap-1 rounded-xl hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] transition-colors cursor-pointer px-1"
                        title={language === 'bn' ? 'বুকমার্ক করুন' : 'Bookmark'}
                      >
                        <Bookmark className={`w-3.5 h-3.5 shrink-0 ${isBookmarkedThis ? 'fill-current' : ''}`} />
                        <span className="truncate">
                          {isBookmarkedThis
                            ? (language === 'bn' ? 'সেভড' : 'Saved')
                            : (language === 'bn' ? 'সেভ' : 'Save')}
                        </span>
                      </button>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenAyahImageCard(ayah);
                        }}
                        className="min-h-[42px] flex items-center justify-center gap-1 rounded-xl hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] transition-colors cursor-pointer px-1"
                        title={language === 'bn' ? 'ছবি কার্ড তৈরি ও শেয়ার' : 'Image Card'}
                      >
                        <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{language === 'bn' ? 'কার্ড' : 'Card'}</span>
                      </button>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRecordAyahRead(activeSurah, ayah.numberInSurah, ayah.page);
                          handleShareAyah(ayah, language === 'bn' ? currentSurahMeta.nameBangla : currentSurahMeta.nameEnglish);
                        }}
                        className="min-h-[42px] flex items-center justify-center gap-1 rounded-xl hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] transition-colors cursor-pointer px-1"
                        title={language === 'bn' ? 'শেয়ার করুন' : 'Share'}
                      >
                        <Share2 className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{language === 'bn' ? 'শেয়ার' : 'Share'}</span>
                      </button>
                    </div>

                    {/* Expandable Concise Tafsir Panel */}
                    {expandedTafsirKey === ayahKey && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="p-3.5 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#B9E2DD] dark:border-[#194E52] space-y-1.5 text-xs animate-in fade-in duration-200"
                      >
                        {loadingTafsirKey === ayahKey ? (
                          <div className="text-[#5E7475] dark:text-[#B9E2DD]">
                            {language === 'bn' ? 'তাফসীর লোড হচ্ছে...' : 'Loading concise tafsir...'}
                          </div>
                        ) : tafsirMap[ayahKey] ? (
                          <>
                            <div className="flex items-center justify-between gap-2 border-b border-[#D7E9E7] dark:border-[#13545A] pb-1.5">
                              <span className="font-bold text-[#0F5F62] dark:text-[#B9E2DD]">
                                {language === 'bn'
                                  ? tafsirMap[ayahKey].sourceLabelBn
                                  : tafsirMap[ayahKey].sourceLabelEn}
                              </span>
                              <button
                                type="button"
                                onClick={() => setExpandedTafsirKey(null)}
                                className="text-slate-400 hover:text-[#083B40] dark:hover:text-white cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <p className="text-[#123234] dark:text-slate-200 leading-relaxed whitespace-pre-line">
                              {language === 'bn'
                                ? tafsirMap[ayahKey].summaryBn
                                : tafsirMap[ayahKey].summaryEn}
                            </p>
                          </>
                        ) : null}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </main>
      )}

      {/* =========================================================================
          COMPACT MINI AUDIO PLAYER (Docked above bottom navigation)
          ========================================================================= */}
      {playingAyahDetails && (
        <div className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] left-0 right-0 z-[45] p-2 sm:p-3 pointer-events-none">
          <div className="max-w-md mx-auto p-2.5 sm:p-3 rounded-2xl bg-[#083B40]/95 text-white border border-[#0F5F62] shadow-2xl backdrop-blur-md pointer-events-auto space-y-2 animate-in slide-in-from-bottom-2">
            {/* Row 1: Play Button, Surah/Ayah Title, Transport & Close */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <button
                  onClick={() => {
                    triggerHaptic(15);
                    if (audioRef.current) {
                      if (isPlaying) {
                        audioRef.current.pause();
                        setIsPlaying(false);
                      } else {
                        audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
                      }
                    }
                  }}
                  className="w-9 h-9 rounded-xl bg-[#0F5F62] hover:bg-[#0C454B] text-white flex items-center justify-center shrink-0 cursor-pointer shadow-xs"
                >
                  {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
                </button>

                <div className="min-w-0 flex-1 text-xs">
                  <span className="font-bold block truncate">
                    {language === 'bn'
                      ? `সূরা ${playingAyahDetails.surahNameBangla} (আয়াত ${toBengaliNumber(playingAyahDetails.ayahNumber)})`
                      : `Surah ${playingAyahDetails.surahNameBangla} (Ayah ${playingAyahDetails.ayahNumber})`}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleCyclePlaybackSpeed}
                  className="px-1.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[#B9E2DD] text-[10.5px] font-mono font-bold cursor-pointer"
                  title={language === 'bn' ? 'গতি' : 'Speed'}
                >
                  {playbackSpeed}x
                </button>
                <button
                  type="button"
                  onClick={handleCycleHifzRepeat}
                  className="px-1.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[#B9E2DD] text-[10.5px] font-bold cursor-pointer flex items-center gap-0.5"
                  title={language === 'bn' ? 'হিফজ পুনরাবৃত্তি' : 'Hifz Repeat'}
                >
                  <Repeat className="w-3 h-3" />
                  <span>
                    {hifzRepeatTarget === 0
                      ? '∞'
                      : hifzRepeatTarget > 1
                      ? `${hifzRepeatDone}/${hifzRepeatTarget}`
                      : '1x'}
                  </span>
                </button>
                <button
                  onClick={handleAdvanceNextAyah}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-white/85 cursor-pointer"
                  title={language === 'bn' ? 'পরবর্তী আয়াত' : 'Next Ayah'}
                >
                  <SkipForward className="w-4 h-4" />
                </button>
                <button
                  onClick={() => {
                    triggerHaptic(15);
                    if (audioRef.current) audioRef.current.pause();
                    setIsPlaying(false);
                    setPlayingAyahKey(null);
                    setPlayingAyahDetails(null);
                  }}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-white/85 cursor-pointer"
                  title={language === 'bn' ? 'বন্ধ করুন' : 'Close'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Row 2: Clean Reciter Selector Pills (Saad Al-Ghamdi & Mishary Alafasy) */}
            <div className="flex items-center gap-1.5 pt-1 border-t border-white/10 overflow-x-auto no-scrollbar">
              {QURAN_RECITERS.map((rec) => {
                const isActiveRec = selectedReciterRef.current === rec.id;
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic(12);
                      selectedReciterRef.current = rec.id as 'ghamadi' | 'alafasy';
                      onChangeReciter(rec.id);
                      playAyahDirect(playingAyahDetails.surahNumber, playingAyahDetails.ayahNumber, true);
                    }}
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-colors cursor-pointer shrink-0 ${
                      isActiveRec
                        ? 'bg-[#B9E2DD] text-[#083B40]'
                        : 'bg-white/10 text-[#B9E2DD] hover:bg-white/20'
                    }`}
                  >
                    {language === 'bn' ? rec.nameBn : rec.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          SURAH SELECTOR BOTTOM SHEET (Quran.com Style)
          ========================================================================= */}
      <SurahNavigationSheet
        isOpen={showSurahModal}
        onClose={() => setShowSurahModal(false)}
        activeSurah={activeSurah}
        onSelectSurah={(surahNumber, pageStart) => {
          triggerHaptic(15);
          setActiveSurah(surahNumber);
          setCurrentMushafPage(pageStart);
          try {
            localStorage.setItem('noor_quran_last_mushaf_page', pageStart.toString());
          } catch {
            // ignore
          }
          setShowSurahModal(false);
        }}
        language={language}
      />

      {/* =========================================================================
          READING SETTINGS BOTTOM SHEET
          ========================================================================= */}
      {showSettingsSheet && (
        <div
          className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowSettingsSheet(false)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#0B2527] rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] space-y-4 shadow-2xl border-t sm:border border-[#D7E9E7] dark:border-[#13545A] max-h-[88dvh] overflow-y-auto text-[#123234] dark:text-[#F3FAF9]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#D7E9E7] dark:border-[#13545A] pb-2.5">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD]" />
                <h3 className="text-sm font-bold text-[#123234] dark:text-white">
                  কুরআন পঠন ও মুসহাফ সেটিংস
                </h3>
              </div>
              <button
                onClick={() => setShowSettingsSheet(false)}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Reading Mode Selector */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[#5E7475] dark:text-[#B9E2DD]/80 block">পঠন মোড:</span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  onClick={() => handleToggleMode('mushaf')}
                  className={`min-h-[42px] p-2.5 rounded-xl border text-center font-bold cursor-pointer transition-colors ${
                    readingMode === 'mushaf'
                      ? 'bg-[#0F5F62] text-white border-[#0F5F62]'
                      : 'border-[#D7E9E7] dark:border-[#13545A] text-[#123234] dark:text-[#F3FAF9] hover:bg-[#F3FAF9] dark:hover:bg-[#083B40]'
                  }`}
                >
                  📖 মুসহাফ পেজ মোড
                </button>
                <button
                  onClick={() => handleToggleMode('study')}
                  className={`min-h-[42px] p-2.5 rounded-xl border text-center font-bold cursor-pointer transition-colors ${
                    readingMode === 'study'
                      ? 'bg-[#0F5F62] text-white border-[#0F5F62]'
                      : 'border-[#D7E9E7] dark:border-[#13545A] text-[#123234] dark:text-[#F3FAF9] hover:bg-[#F3FAF9] dark:hover:bg-[#083B40]'
                  }`}
                >
                  📝 স্টাডি কার্ড মোড
                </button>
              </div>
            </div>

            {/* 6 Mushaf Editions */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[#123234] dark:text-slate-300 block">মুসহাফ সংস্করণ (৬টি প্রিন্টেড মোড):</span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {[
                  { id: 'standard' as MushafEdition, name: 'মদিনা উসমানি (Madani)' },
                  { id: 'tajweed' as MushafEdition, name: 'কালার তাজবীদ (Tajweed)' },
                  { id: 'hafezi_15' as MushafEdition, name: '১৫ লাইন হাফেজি (Hafezi)' },
                  { id: 'indo_pak' as MushafEdition, name: 'ইন্দো-পাক (Indo-Pak)' },
                  { id: 'nurani_easy' as MushafEdition, name: 'নূরানী সহজ পাঠ (Nurani)' },
                  { id: 'arabic_only' as MushafEdition, name: 'শুধু আরবি (Arabic Only)' },
                ].map((ed) => (
                  <button
                    key={ed.id}
                    onClick={() => handleSelectMushafEdition(ed.id)}
                    className={`min-h-[40px] p-2 rounded-xl border text-center font-semibold transition-all cursor-pointer ${
                      mushafEdition === ed.id
                        ? 'bg-[#F3FAF9] dark:bg-[#083B40] border-[#0F5F62] text-[#0F5F62] dark:text-[#B9E2DD] font-bold shadow-xs'
                        : 'border-[#D7E9E7] dark:border-[#13545A] text-slate-700 dark:text-slate-300 hover:bg-[#F3FAF9] dark:hover:bg-[#083B40]'
                    }`}
                  >
                    {ed.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Tajweed Toggles */}
            <div className="p-3 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-[#123234] dark:text-white block">তাজবীদ কালার</span>
                  <span className="text-[10px] text-[#5E7475] dark:text-[#B9E2DD]/75">৬টি বিশুদ্ধ তাজবীদ নিয়মের রঙিন বিন্যাস</span>
                </div>
                <button
                  onClick={onToggleTajweed}
                  className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
                    showTajweed ? 'bg-[#0F5F62]' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                      showTajweed ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#D7E9E7] dark:border-[#13545A]">
                <div>
                  <span className="font-bold text-[#123234] dark:text-white block">কালার-ব্লাইন্ড মোড</span>
                  <span className="text-[10px] text-[#5E7475] dark:text-[#B9E2DD]/75">হালকা ব্যাকগ্রাউন্ডে তাজবীদ পার্থক্য</span>
                </div>
                <button
                  onClick={handleToggleColorBlindMode}
                  className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
                    colorBlindMode ? 'bg-[#0F5F62]' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                      colorBlindMode ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Arabic Font Selector */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[#5E7475] dark:text-[#B9E2DD]/80 block">আরবি ফন্ট (নূরানী / উসমানি):</span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-xs">
                {[
                  { id: 'indopak-nastaleeq' as ArabicFontFamily, name: 'নূরানী ইন্দো-পাক' },
                  { id: 'alqalam-majeed' as ArabicFontFamily, name: 'আল-কলম মাজীদ' },
                  { id: 'noorehidayat' as ArabicFontFamily, name: 'নূরে হিদায়াত' },
                  { id: 'uthmanic-hafs' as ArabicFontFamily, name: 'মদিনা উসমানি' },
                  { id: 'scheherazade' as ArabicFontFamily, name: 'শাহারাজাদ' },
                  { id: 'amiri-quran' as ArabicFontFamily, name: 'আমিরি উসমানি' },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => handleSelectFont(f.id)}
                    className={`min-h-[40px] p-2 rounded-xl border text-center transition-all cursor-pointer ${
                      selectedArabicFont === f.id
                        ? 'bg-[#0F5F62] text-white font-bold border-[#0F5F62]'
                        : 'border-[#D7E9E7] dark:border-[#13545A] text-slate-700 dark:text-slate-300 hover:bg-[#F3FAF9] dark:hover:bg-[#083B40]'
                    }`}
                  >
                    {f.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Reciter Selector (Strictly Saad Al-Ghamdi & Mishary Alafasy) */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[#5E7475] dark:text-[#B9E2DD]/80 block">
                {language === 'bn' ? 'ক্বারী (তিলাওয়াত কণ্ঠ):' : 'Quran Reciter:'}
              </span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {QURAN_RECITERS.map((rec) => {
                  const isActiveRec = normalizeReciterId(selectedReciter) === rec.id;
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic(12);
                        selectedReciterRef.current = rec.id as 'ghamadi' | 'alafasy';
                        onChangeReciter(rec.id);
                        if (isPlaying && playingAyahDetails) {
                          playAyahDirect(playingAyahDetails.surahNumber, playingAyahDetails.ayahNumber, true);
                        }
                      }}
                      className={`min-h-[40px] p-2 rounded-xl border text-center font-bold transition-all cursor-pointer ${
                        isActiveRec
                          ? 'bg-[#0F5F62] text-white border-[#0F5F62]'
                          : 'border-[#D7E9E7] dark:border-[#13545A] text-slate-700 dark:text-slate-300 hover:bg-[#F3FAF9] dark:hover:bg-[#083B40]'
                      }`}
                    >
                      {language === 'bn' ? rec.nameBn : rec.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Font Size Sliders */}
            <div className="space-y-3 pt-1">
              <div>
                <div className="flex items-center justify-between text-xs font-semibold mb-1">
                  <span>আরবি হরফের আকার</span>
                  <span className="font-mono text-[#0F5F62] dark:text-[#B9E2DD]">
                    {arabicFontSize}px
                  </span>
                </div>
                <input
                  type="range"
                  min="20"
                  max="44"
                  value={arabicFontSize}
                  onChange={(e) => onUpdateFontSize(parseInt(e.target.value, 10), bengaliFontSize)}
                  className="w-full accent-[#0F5F62]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-semibold mb-1">
                  <span>বাংলা অনুবাদের আকার</span>
                  <span className="font-mono text-[#0F5F62] dark:text-[#B9E2DD]">
                    {bengaliFontSize}px
                  </span>
                </div>
                <input
                  type="range"
                  min="13"
                  max="24"
                  value={bengaliFontSize}
                  onChange={(e) => onUpdateFontSize(arabicFontSize, parseInt(e.target.value, 10))}
                  className="w-full accent-[#0F5F62]"
                />
              </div>
            </div>

            <button
              onClick={() => setShowSettingsSheet(false)}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-[#0F5F62] text-white font-bold text-xs hover:bg-[#083B40] transition-colors cursor-pointer"
            >
              সম্পন্ন
            </button>
          </div>
        </div>
      )}

      {/* Shareable Ayah Image Card Generator Modal */}
      <AyahCardModal
        isOpen={!!cardModalPayload}
        onClose={() => setCardModalPayload(null)}
        payload={cardModalPayload}
        language={language}
      />
    </div>
  );
};
