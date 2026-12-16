/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Bell, X } from 'lucide-react';
import {
  AppLanguage,
  AppTheme,
  ColorTheme,
  UserGender,
  LocationInfo,
  UserPreferences,
  PrayerTimesData,
  ArabicFontFamily,
} from './types';
import { DEFAULT_LOCATION, ALL_PRESET_LOCATIONS } from './data/districtsBD';
import { calculatePrayerTimes, getSuggestedCalculationMethod } from './utils/prayerTimes';
import { triggerHaptic, normalizeReciterId } from './utils/audioPlayer';
import {
  checkAndTriggerPrayerNotifications,
  getNotificationPermission,
  getPrayerNotificationSettings,
  savePrayerNotificationSettings,
  subscribeToWebPush,
} from './utils/prayerNotifications';
import {
  checkAndTriggerDailyInspirationNotifications,
  getDailyReminderSettings,
  shouldShowNotificationPermissionPrompt,
} from './utils/dailyNotifications';
import { Header } from './components/Header';
import { BottomNav, MainTabType } from './components/BottomNav';

const MAIN_TABS: MainTabType[] = ['home', 'quran', 'prayer', 'search', 'more'];
import { fetchSurahAyahs } from './data/quranData';
import { getQuranLastRead } from './utils/quranTracker';
import { HomeDashboard } from './components/HomeDashboard';
import { QuranReader } from './components/QuranReader';
import { GlobalSearch } from './components/GlobalSearch';
import { PrayerSchedule } from './components/PrayerSchedule';
import { SalahGuide } from './components/SalahGuide';
import { DuaAzkar } from './components/DuaAzkar';
import { TasbeehCounter } from './components/TasbeehCounter';
import { HadithSection } from './components/HadithSection';
import { QiblaCompass } from './components/QiblaCompass';
import { PeriodTracker } from './components/PeriodTracker';
import { MasalaSection } from './components/MasalaSection';
import { RuqyahHome } from './components/RuqyahHome';
import { ZakatCalculator } from './components/ZakatCalculator';
import { HijriCalendar } from './components/HijriCalendar';
import { MoreMenu } from './components/MoreMenu';
import { LocationModal } from './components/LocationModal';
import { SettingsModal, SettingsCategoryId } from './components/SettingsModal';
import { GenderSelectionModal } from './components/GenderSelectionModal';
import { FeatureTipsModal } from './components/FeatureTipsModal';
import { NotificationPermissionPrompt } from './components/NotificationPermissionPrompt';
import { SplashScreen } from './components/SplashScreen';
import { applyThemeToDOM } from './utils/themeManager';

const PREFERENCES_KEY = 'noor_quran_user_preferences_v1';

export default function App() {
  // Load preferences or initialize default
  const [preferences, setPreferences] = useState<UserPreferences>(() => {
    let savedGender: UserGender | null = null;
    let savedColorTheme: ColorTheme | null = null;
    let savedCustomColor: string | undefined = undefined;
    if (typeof window !== 'undefined') {
      try {
        savedGender = (localStorage.getItem('noor_quran_user_gender') as UserGender) || null;
        savedColorTheme = (localStorage.getItem('noor_quran_user_color_theme') as ColorTheme) || null;
        savedCustomColor = localStorage.getItem('noor_quran_user_custom_primary_color') || undefined;
      } catch {
        // ignore
      }
    }

    try {
      const saved = localStorage.getItem(PREFERENCES_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        // Ensure pronunciation is ON by default
        if (parsed.showTransliteration === undefined) {
          parsed.showTransliteration = true;
        }
        parsed.gender = parsed.gender !== undefined ? parsed.gender : savedGender;
        parsed.colorTheme = parsed.colorTheme || savedColorTheme || 'teal';
        parsed.customPrimaryColor = parsed.customPrimaryColor || savedCustomColor;
        parsed.selectedReciter = normalizeReciterId(parsed.selectedReciter);
        try {
          const migrated = localStorage.getItem('noor_quran_noorani_font_migrated_v1');
          if (!migrated) {
            const legacyFont = parsed.arabicFont;
            if (!legacyFont || legacyFont === 'noto-naskh' || legacyFont === 'amiri-quran' || legacyFont === 'amiri') {
              parsed.arabicFont = 'indopak-nastaleeq';
              localStorage.setItem('noor_quran_user_arabic_font', 'indopak-nastaleeq');
            }
            localStorage.setItem('noor_quran_noorani_font_migrated_v1', 'true');
          }
        } catch {
          // ignore
        }
        return parsed;
      }
    } catch {
      // ignore
    }
    return {
      language: 'bn',
      theme: 'light',
      colorTheme: savedColorTheme || 'teal',
      customPrimaryColor: savedCustomColor,
      gender: savedGender,
      location: DEFAULT_LOCATION,
      calculationMethod: 'IFB',
      asrMethod: 'hanafi',
      ramadanMode: false,
      fontSizeArabic: 28,
      fontSizeBengali: 15,
      arabicFont: (() => {
        if (typeof window !== 'undefined') {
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
          } catch {
            // ignore
          }
        }
        return 'indopak-nastaleeq';
      })(),
      showTransliteration: true,
      showEnglishTranslation: false,
      showTajweedColors: true,
      selectedReciter: 'alafasy',
      reducedMotion: false,
      quranMode: 'study',
      lineSpacing: 2.2,
      soundEnabled: true,
      vibrationEnabled: true,
      bookmarks: [1, 67, 112],
      favoriteAyahs: [],
      favoriteDuas: ['sayyidul_istighfar'],
      tasbeehCounts: { subhanallah: 33, alhamdulillah: 33, allahuakbar: 34, istighfar: 100 },
      tasbeehLifetimeCounts: {
        istighfar: 21234,
        subhanallah: 3450,
        alhamdulillah: 3120,
        allahuakbar: 3340,
        darood: 5100,
        tahlil: 2500,
        hawqala: 1200,
      },
      activeTasbeehDhikr: 'istighfar',
      dailyAmalChecklist: {},
      onboardingCompleted: true, // will trigger if false
    };
  });

  // Current view tab (Supports deep-link ?tab=quran&surah=...&ayah=... or ?tab=hadith from notifications)
  const [currentTab, setCurrentTab] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      if (tabParam) return tabParam;
    }
    return 'home';
  });
  const [activeSurahToOpen, setActiveSurahToOpen] = useState<number | undefined>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const surahParam = Number(params.get('surah'));
      if (Number.isFinite(surahParam) && surahParam >= 1 && surahParam <= 114) {
        return surahParam;
      }
    }
    const lr = getQuranLastRead();
    return lr ? lr.surahNumber : 1;
  });
  const [targetAyahToScroll, setTargetAyahToScroll] = useState<number | undefined>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const ayahParam = Number(params.get('ayah'));
      if (Number.isFinite(ayahParam) && ayahParam >= 1) {
        return ayahParam;
      }
    }
    const lr = getQuranLastRead();
    return lr ? lr.ayahNumber : undefined;
  });
  const [targetPageToOpen, setTargetPageToOpen] = useState<number | undefined>(undefined);
  const [quranJumpKey, setQuranJumpKey] = useState<number>(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('surah=')) {
      return 1;
    }
    return 0;
  });
  const [ruqyahAutoPlay, setRuqyahAutoPlay] = useState<boolean>(false);
  const [duaInitialCategory, setDuaInitialCategory] = useState<string | undefined>(undefined);
  const [duaNavKey, setDuaNavKey] = useState<number>(0);

  // Keep activeSurah and targetAyah synced in real-time when user reads any Ayah
  useEffect(() => {
    const handleLastReadSync = (e: CustomEvent) => {
      if (e.detail && e.detail.surahNumber) {
        setActiveSurahToOpen(e.detail.surahNumber);
        if (e.detail.ayahNumber) {
          setTargetAyahToScroll(e.detail.ayahNumber);
        }
      }
    };
    window.addEventListener('quran_last_read_updated', handleLastReadSync as EventListener);
    return () => {
      window.removeEventListener('quran_last_read_updated', handleLastReadSync as EventListener);
    };
  }, []);

  // Clean URL query params after consuming notification deep link and listen for SW notification clicks
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.location.search.includes('tab=')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'NOTIFICATION_NAVIGATE' && event.data.data) {
        const navData = event.data.data as { tab?: string; surah?: number; ayah?: number };
        if (navData.tab === 'quran' && navData.surah) {
          setActiveSurahToOpen(navData.surah);
          setTargetAyahToScroll(navData.ayah);
          setTargetPageToOpen(undefined);
          setQuranJumpKey((k) => k + 1);
          setCurrentTab('quran');
        } else if (navData.tab) {
          setCurrentTab(navData.tab);
        }
      }
    };
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }
    return () => {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
    };
  }, []);

  // Google Maps Case A quota exceeded state & automatic worldwide GPS permission state
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [locationPermState, setLocationPermState] = useState<'prompt' | 'granted' | 'denied' | 'unsupported'>(() =>
    typeof navigator !== 'undefined' && 'geolocation' in navigator ? 'prompt' : 'unsupported'
  );
  const [isDetectingLocation, setIsDetectingLocation] = useState(false);

  // Modals & Screen States (Frictionless startup: never block launch with popups)
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [settingsCategory, setSettingsCategory] = useState<SettingsCategoryId>('theme');
  const [showNotifPrompt, setShowNotifPrompt] = useState<boolean>(false);

  // Minimal Starting Splash Screen (shows once per session unless opened from deep link)
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      if (window.location.search.includes('tab=')) return false;
      return sessionStorage.getItem('deen_day_splash_shown') !== '1';
    } catch {
      return true;
    }
  });

  // Feature Tour & Gender Selection stay accessible via Settings / MoreMenu without blocking first launch
  const [showFeatureTour, setShowFeatureTour] = useState<boolean>(false);
  const [isGenderModalOpen, setIsGenderModalOpen] = useState<boolean>(false);
  const [inAppNotification, setInAppNotification] = useState<{ title: string; body: string } | null>(null);

  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  useEffect(() => {
    let dismissTimer: number | undefined;
    const handleInAppNotif = (e: Event) => {
      const detail = (e as CustomEvent<{ title?: string; body?: string }>).detail;
      if (!detail?.title) return;
      setInAppNotification({ title: detail.title, body: detail.body || '' });
      if (dismissTimer) window.clearTimeout(dismissTimer);
      dismissTimer = window.setTimeout(() => {
        setInAppNotification(null);
      }, 6500);
    };
    window.addEventListener('noor_in_app_notification', handleInAppNotif);
    return () => {
      window.removeEventListener('noor_in_app_notification', handleInAppNotif);
      if (dismissTimer) window.clearTimeout(dismissTimer);
    };
  }, []);

  const handleCompleteFeatureTour = () => {
    try {
      localStorage.setItem('noor_quran_feature_tour_completed', 'true');
    } catch {
      // ignore
    }
    setShowFeatureTour(false);
  };

  // Synchronize Preferences to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
    } catch (e) {
      console.warn('Failed to save preferences to localStorage', e);
    }
  }, [preferences]);

  // Apply Theme Mode (Light / Dark / AMOLED) to document HTML root
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'theme-amoled');
    if (preferences.theme === 'dark') {
      root.classList.add('dark');
    } else if (preferences.theme === 'amoled') {
      root.classList.add('dark', 'theme-amoled');
    }
    if (preferences.reducedMotion) {
      root.classList.add('reduce-motion');
    } else {
      root.classList.remove('reduce-motion');
    }
  }, [preferences.theme, preferences.reducedMotion]);

  // Apply Color Theme and Custom Primary Color dynamically via CSS variables
  useEffect(() => {
    const isDark = preferences.theme === 'dark' || preferences.theme === 'amoled';
    applyThemeToDOM(preferences.colorTheme || 'teal', preferences.customPrimaryColor, isDark);
    try {
      localStorage.setItem('noor_quran_user_color_theme', preferences.colorTheme || 'teal');
      if (preferences.customPrimaryColor) {
        localStorage.setItem('noor_quran_user_custom_primary_color', preferences.customPrimaryColor);
      }
    } catch {
      // ignore
    }
  }, [preferences.colorTheme, preferences.customPrimaryColor, preferences.theme]);

  // Intelligent Offline Preloader: pre-cache popular Surahs when online
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const timer = setTimeout(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        // Sequentially prefetch popular surahs in idle background without blocking UI
        const popularSurahs = [36, 55, 56, 67, 18];
        popularSurahs.forEach((sNum, idx) => {
          setTimeout(() => {
            fetchSurahAyahs(sNum).catch(() => {});
          }, idx * 1500);
        });
      }
    }, 3000);
    return () => clearTimeout(timer);
  }, []);


  // Worldwide Reverse-Geocode + Automatic Prayer Method Sync
  const applyWorldwideCoordinates = async (latitude: number, longitude: number) => {
    const fallbackNearby = (() => {
      let best = ALL_PRESET_LOCATIONS[0];
      let minDist = Infinity;
      for (const item of ALL_PRESET_LOCATIONS) {
        const d = Math.hypot(item.lat - latitude, item.lng - longitude);
        if (d < minDist) {
          minDist = d;
          best = item;
        }
      }
      const isCloseMatch = minDist < 1.8;
      if (isCloseMatch) {
        return {
          ...best,
          lat: latitude,
          lng: longitude,
        };
      }
      const isBdBounds = latitude >= 20.5 && latitude <= 26.7 && longitude >= 88.0 && longitude <= 92.7;
      return {
        name: isBdBounds ? 'Bangladesh (GPS)' : `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`,
        nameBn: isBdBounds ? 'বাংলাদেশ (GPS)' : `GPS (${latitude.toFixed(2)}, ${longitude.toFixed(2)})`,
        nameAr: `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`,
        lat: latitude,
        lng: longitude,
        country: isBdBounds ? 'Bangladesh' : 'International',
        countryCode: isBdBounds ? 'BD' : undefined,
        utcOffsetMinutes: isBdBounds ? 360 : Math.round(longitude / 15) * 60,
      } as LocationInfo;
    })();

    try {
      const resp = await fetch('/api/maps/reverse-geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lat: latitude,
          lng: longitude,
          language: preferences.language,
        }),
      });
      if (resp.status === 429) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        throw new Error('QUOTA_EXCEEDED');
      }
      if (resp.ok) {
        const data = await resp.json();
        if (data?.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (data?.location) {
          const suggestedMethod =
            data.calculationMethod ||
            getSuggestedCalculationMethod(data.location.countryCode, data.location.country);
          handleUpdatePreferences({
            location: data.location,
            calculationMethod: suggestedMethod,
          });
          return;
        }
      }
    } catch {
      // Fallback cleanly below
    }

    const fallbackMethod = getSuggestedCalculationMethod(fallbackNearby.countryCode, fallbackNearby.country);
    handleUpdatePreferences({
      location: fallbackNearby,
      calculationMethod: fallbackMethod,
    });
  };

  const requestWorldwideAutoLocation = (isManualRetry = false) => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      setLocationPermState('unsupported');
      return;
    }
    setIsDetectingLocation(true);
    try {
      localStorage.setItem('noor_quran_location_auto_prompted_v2', 'attempted');
    } catch {
      // ignore
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        setLocationPermState('granted');
        try {
          localStorage.setItem('noor_quran_location_auto_prompted_v2', 'granted');
          localStorage.setItem('noor_quran_location_setup_done_v1', 'true');
        } catch {
          // ignore
        }
        await applyWorldwideCoordinates(pos.coords.latitude, pos.coords.longitude);
        setIsDetectingLocation(false);
      },
      (err) => {
        setIsDetectingLocation(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocationPermState('denied');
          try {
            localStorage.setItem('noor_quran_location_auto_prompted_v2', 'denied');
          } catch {
            // ignore
          }
          if (isManualRetry) {
            setIsLocationModalOpen(true);
          }
        }
      },
      { timeout: 10000, enableHighAccuracy: true, maximumAge: 60000 }
    );
  };

  // Automatic first-launch location request & silent refresh on subsequent launches if granted
  useEffect(() => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      setLocationPermState('unsupported');
      return;
    }

    const checkAndSync = async () => {
      let permStatusState: 'prompt' | 'granted' | 'denied' = 'prompt';
      try {
        if (navigator.permissions && navigator.permissions.query) {
          const status = await navigator.permissions.query({ name: 'geolocation' });
          permStatusState = status.state as 'prompt' | 'granted' | 'denied';
          setLocationPermState(permStatusState);
          status.onchange = () => {
            const nextState = status.state as 'prompt' | 'granted' | 'denied';
            setLocationPermState(nextState);
            if (nextState === 'granted') {
              requestWorldwideAutoLocation(false);
            }
          };
        }
      } catch {
        // Fallback when Permissions API unavailable
      }

      const hasPromptedV2 = localStorage.getItem('noor_quran_location_auto_prompted_v2');
      if (permStatusState === 'granted' || !hasPromptedV2) {
        requestWorldwideAutoLocation(false);
      }
    };

    checkAndSync();
  }, []);

  // Prompt user for phone notification access after initial location sync settles (when permission is 'default')
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isDetectingLocation) return;
    const timer = setTimeout(() => {
      if (shouldShowNotificationPermissionPrompt()) {
        setShowNotifPrompt(true);
      }
    }, 1600);
    return () => clearTimeout(timer);
  }, [isDetectingLocation]);

  // Calculate Astronomical Prayer Times for current date & location
  const prayerTimes: PrayerTimesData = calculatePrayerTimes(
    new Date(),
    preferences.location,
    preferences.calculationMethod,
    preferences.asrMethod,
    preferences.prayerOffsets
  );

  // Monitor and deliver local prayer notifications & daily Ayah/Hadith popup alerts
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const runChecks = () => {
      checkAndTriggerPrayerNotifications(prayerTimes, preferences.language);
      checkAndTriggerDailyInspirationNotifications(preferences.language);
    };

    // Check immediately on render or when prayer times change
    runChecks();

    // Run periodic interval check every 30 seconds
    const intervalId = setInterval(runChecks, 30000);

    // Check immediately when user returns to or unlocks the phone/screen
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        runChecks();
      }
    };

    // Sync background Web Push subscription when permission is granted
    const syncPush = () => {
      if (getNotificationPermission() === 'granted') {
        void subscribeToWebPush({
          language: preferences.language,
          location: preferences.location,
          calculationMethod: preferences.calculationMethod,
          asrMethod: preferences.asrMethod,
          prayerOffsets: preferences.prayerOffsets,
          prayerSettings: getPrayerNotificationSettings(),
          dailySettings: getDailyReminderSettings() as unknown as Record<string, unknown>,
        });
      }
    };
    syncPush();

    const handlePermissionOrSettingsChange = () => {
      setShowNotifPrompt(shouldShowNotificationPermissionPrompt());
      runChecks();
      syncPush();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('prayer_notification_permission_changed', handlePermissionOrSettingsChange);
    window.addEventListener('prayer_notification_settings_updated', handlePermissionOrSettingsChange);
    window.addEventListener('daily_reminder_settings_updated', handlePermissionOrSettingsChange);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('prayer_notification_permission_changed', handlePermissionOrSettingsChange);
      window.removeEventListener('prayer_notification_settings_updated', handlePermissionOrSettingsChange);
      window.removeEventListener('daily_reminder_settings_updated', handlePermissionOrSettingsChange);
    };
  }, [prayerTimes, preferences.language, preferences.location, preferences.calculationMethod, preferences.asrMethod, preferences.prayerOffsets]);

  // Handlers
  const handleUpdatePreferences = (partial: Partial<UserPreferences>) => {
    if (partial.arabicFont && typeof window !== 'undefined') {
      try {
        localStorage.setItem('noor_quran_user_arabic_font', partial.arabicFont);
      } catch {
        // ignore
      }
    }
    setPreferences(prev => ({
      ...prev,
      ...partial,
    }));
  };

  const handleToggleTheme = () => {
    const nextTheme: AppTheme =
      preferences.theme === 'light'
        ? 'dark'
        : preferences.theme === 'dark'
        ? 'amoled'
        : 'light';
    handleUpdatePreferences({ theme: nextTheme });
  };

  const handleToggleBookmark = (surahNum: number) => {
    const exists = preferences.bookmarks.includes(surahNum);
    const updated = exists
      ? preferences.bookmarks.filter(b => b !== surahNum)
      : [...preferences.bookmarks, surahNum];
    handleUpdatePreferences({ bookmarks: updated });
  };

  const handleToggleFavoriteDua = (duaId: string) => {
    const exists = preferences.favoriteDuas.includes(duaId);
    const updated = exists
      ? preferences.favoriteDuas.filter(d => d !== duaId)
      : [...preferences.favoriteDuas, duaId];
    handleUpdatePreferences({ favoriteDuas: updated });
  };

  const handleToggleFavoriteHadith = (hadithId: string) => {
    const exists = preferences.favoriteHadiths.includes(hadithId);
    const updated = exists
      ? preferences.favoriteHadiths.filter(h => h !== hadithId)
      : [...preferences.favoriteHadiths, hadithId];
    handleUpdatePreferences({ favoriteHadiths: updated });
  };

  const handleToggleAmalHabit = (habitId: string) => {
    const updated = {
      ...preferences.dailyAmalChecklist,
      [habitId]: !preferences.dailyAmalChecklist[habitId],
    };
    handleUpdatePreferences({ dailyAmalChecklist: updated });
  };

  const handleUpdateTasbeehCount = (dhikrId: string, count: number, lifetimeDelta: number = 0) => {
    setPreferences((prev) => {
      const prevLifetime = prev.tasbeehLifetimeCounts?.[dhikrId] ?? 0;
      const nextLifetime = Math.max(0, prevLifetime + lifetimeDelta);
      return {
        ...prev,
        tasbeehCounts: {
          ...prev.tasbeehCounts,
          [dhikrId]: count,
        },
        tasbeehLifetimeCounts: {
          ...(prev.tasbeehLifetimeCounts || {}),
          [dhikrId]: nextLifetime,
        },
      };
    });
  };

  const handleSetLifetimeCount = (dhikrId: string, count: number) => {
    setPreferences((prev) => ({
      ...prev,
      tasbeehLifetimeCounts: {
        ...(prev.tasbeehLifetimeCounts || {}),
        [dhikrId]: Math.max(0, count),
      },
    }));
  };

  // Navigation history stack for mobile back-button support
  const tabHistoryRef = useRef<string[]>(['home']);

  const handleNavigate = (tab: string, extra?: unknown, pushToBrowserHistory = true) => {
    if (tab === 'quran') {
      if (typeof extra === 'number') {
        setActiveSurahToOpen(extra);
        setTargetAyahToScroll(undefined);
        setTargetPageToOpen(undefined);
        setQuranJumpKey((k) => k + 1);
      } else if (extra && typeof extra === 'object' && 'surah' in (extra as Record<string, unknown>)) {
        const obj = extra as { surah: number; ayah?: number; page?: number };
        setActiveSurahToOpen(obj.surah);
        setTargetAyahToScroll(obj.ayah);
        setTargetPageToOpen(obj.page);
        setQuranJumpKey((k) => k + 1);
      } else if (!extra) {
        // Tapping 'quran' from bottom nav or menu resumes from last read!
        setTargetPageToOpen(undefined);
        const lr = getQuranLastRead();
        if (lr) {
          setActiveSurahToOpen(lr.surahNumber);
          setTargetAyahToScroll(lr.ayahNumber);
        }
      }
    }
    // Female-only access guard for Period Tracker
    if (tab === 'tracker' && preferences.gender !== 'female') {
      setCurrentTab('home');
      return;
    }

    if (tab === 'ruqyah') {
      const wantsAuto =
        Boolean(extra && typeof extra === 'object' && (extra as { autoPlay?: boolean }).autoPlay);
      setRuqyahAutoPlay(wantsAuto);
    } else {
      setRuqyahAutoPlay(false);
    }

    if (tab === 'dua') {
      const targetCat =
        extra && typeof extra === 'object' && 'category' in (extra as Record<string, unknown>)
          ? String((extra as { category?: string }).category || 'all')
          : 'all';
      setDuaInitialCategory(targetCat);
      setDuaNavKey((k) => k + 1);
    }

    if (pushToBrowserHistory && tab !== currentTab) {
      tabHistoryRef.current.push(tab);
      if (typeof window !== 'undefined') {
        window.history.pushState({ tab, extra }, '', '');
      }
    }

    setCurrentTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGoBack = () => {
    triggerHaptic(15);
    if (typeof window !== 'undefined') {
      window.history.back();
    }
  };

  // Mobile Back Button (Hardware / Browser / Gesture) Integration
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Ensure baseline state exists
    if (!window.history.state) {
      window.history.replaceState({ tab: 'home' }, '', '');
    }

    const handlePopState = (e: PopStateEvent) => {
      // 1. If any modal is open, close modal and prevent app exit
      if (isSettingsModalOpen) {
        setIsSettingsModalOpen(false);
        return;
      }
      if (isLocationModalOpen) {
        setIsLocationModalOpen(false);
        return;
      }
      if (isGenderModalOpen && preferences.gender) {
        setIsGenderModalOpen(false);
        return;
      }

      // 2. Pop from our internal tab history stack
      if (tabHistoryRef.current.length > 1) {
        tabHistoryRef.current.pop();
        const prevTab = tabHistoryRef.current[tabHistoryRef.current.length - 1] || 'home';
        handleNavigate(prevTab, undefined, false);
      } else if (e.state && e.state.tab) {
        handleNavigate(e.state.tab, e.state.extra, false);
      } else {
        // Return to home if not on home
        setCurrentTab((curr) => {
          if (curr !== 'home') {
            window.history.replaceState({ tab: 'home' }, '', '');
            return 'home';
          }
          return curr;
        });
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isSettingsModalOpen, isLocationModalOpen, isGenderModalOpen, preferences.gender, currentTab]);

  // Horizontal swipe gestures to switch between tabs (Home, Quran, Prayer, Search, Menu)
  const touchStartRef = useRef<{ x: number; y: number; time: number; target: EventTarget | null } | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      time: Date.now(),
      target: e.target,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const touch = e.changedTouches[0];
    const deltaX = touch.clientX - touchStartRef.current.x;
    const deltaY = touch.clientY - touchStartRef.current.y;
    const deltaTime = Date.now() - touchStartRef.current.time;

    const target = touchStartRef.current.target as HTMLElement | null;
    touchStartRef.current = null;

    // Do not trigger swipe if user was dragging a slider, typing, or scrolling a horizontal carousel
    if (
      target &&
      (target.closest('input') ||
        target.closest('textarea') ||
        target.closest('select') ||
        target.closest('[role="slider"]') ||
        target.closest('.no-scrollbar') ||
        target.closest('.overflow-x-auto') ||
        target.closest('[data-prevent-swipe]'))
    ) {
      return;
    }

    // Clear horizontal swipe gesture check:
    // Distance >= 55px, horizontal-to-vertical dominance ratio >= 1.35, duration <= 550ms
    if (Math.abs(deltaX) >= 55 && Math.abs(deltaX) > Math.abs(deltaY) * 1.35 && deltaTime <= 550) {
      const currentIndex = MAIN_TABS.indexOf(currentTab as MainTabType);

      if (deltaX < 0) {
        // Swiped Right-to-Left (দান থেকে বামে সোয়াইপ) -> Next Tab
        if (currentIndex !== -1 && currentIndex < MAIN_TABS.length - 1) {
          triggerHaptic(20);
          handleNavigate(MAIN_TABS[currentIndex + 1]);
        }
      } else {
        // Swiped Left-to-Right (বাম থেকে ডানে সোয়াইপ) -> Previous Tab
        if (currentIndex > 0) {
          triggerHaptic(20);
          handleNavigate(MAIN_TABS[currentIndex - 1]);
        } else if (currentIndex === -1) {
          // If in a sub-view (e.g. hadith, tasbeeh, ruqyah, tracker), return to more menu
          triggerHaptic(20);
          handleNavigate('more');
        }
      }
    }
  };

  const handleSelectGender = (gender: UserGender) => {
    try {
      localStorage.setItem('noor_quran_user_gender', gender);
      localStorage.setItem('noor_quran_gender_prompt_completed_v2', 'true');
    } catch {
      // ignore
    }
    handleUpdatePreferences({ gender });
    setIsGenderModalOpen(false);
  };

  const handleResetAllData = () => {
    localStorage.clear();
    setPreferences({
      language: 'bn',
      theme: 'light',
      colorTheme: 'teal',
      gender: null,
      location: DEFAULT_LOCATION,
      calculationMethod: 'IFB',
      asrMethod: 'hanafi',
      ramadanMode: false,
      fontSizeArabic: 28,
      fontSizeBengali: 15,
      showTransliteration: true,
      showEnglishTranslation: false,
      showTajweedColors: true,
      selectedReciter: 'alafasy',
      soundEnabled: true,
      vibrationEnabled: true,
      bookmarks: [1, 67, 112],
      favoriteAyahs: [],
      favoriteDuas: ['sayyidul_istighfar'],
      favoriteHadiths: ['hadith_niyyah'],
      tasbeehCounts: { subhanallah: 33, alhamdulillah: 33, allahuakbar: 34 },
      activeTasbeehDhikr: 'subhanallah',
      dailyAmalChecklist: {},
      onboardingCompleted: true,
    });
    setCurrentTab('home');
  };

  return (
    <div className="min-h-[100dvh] w-full flex flex-col font-sans transition-colors duration-200">
      {showSplash && (
        <SplashScreen
          language={preferences.language}
          appName="Deen Day"
          onFinish={() => {
            try {
              sessionStorage.setItem('deen_day_splash_shown', '1');
            } catch {
              // ignore
            }
            setShowSplash(false);
          }}
        />
      )}

      {/* Mandatory Case A Google Maps Quota Exceeded Banner */}
      {quotaExceeded && (
        <div
          role="alert"
          className="sticky top-0 z-50 w-full bg-amber-500 text-amber-950 px-3 py-2 text-xs font-semibold flex flex-wrap items-center justify-between gap-2 shadow-md border-b border-amber-600/30"
        >
          <span className="flex-1 min-w-[200px]">
            {preferences.language === 'bn'
              ? 'Google Maps-এর নির্ধারিত কোটা অতিক্রম করেছে। কোটা সীমা সম্পর্কে জানতে সহায়তা দেখুন।'
              : 'Google Maps API quota exceeded for this session. Interactive maps are temporarily limited.'}
          </span>
          <a
            href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
            target="_blank"
            rel="noopener noreferrer"
            className="px-2.5 py-1 rounded-lg bg-amber-950 text-amber-100 font-bold text-[11px] hover:opacity-90 shrink-0"
          >
            {preferences.language === 'bn' ? 'সমাধান দেখুন' : 'Learn more'}
          </a>
        </div>
      )}

      {/* Top Header - Hidden on Quran Reader so QuranReader has its dedicated clean immersive header without collision */}
      {currentTab !== 'quran' && (
        <Header
          language={preferences.language}
          theme={preferences.theme}
          location={preferences.location}
          onOpenLocationModal={() => setIsLocationModalOpen(true)}
          onToggleTheme={handleToggleTheme}
          onChangeLanguage={(lang) => handleUpdatePreferences({ language: lang })}
          onOpenSettings={() => setIsSettingsModalOpen(true)}
          currentTab={currentTab}
          onBack={handleGoBack}
        />
      )}

      {/* Main Content Area with Touch Gestures for Tab Navigation */}
      <main
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={`flex-1 w-full mx-auto touch-pan-y ${
          currentTab === 'quran' ? 'max-w-4xl px-0 pt-0' : 'max-w-2xl px-2 sm:px-3 pt-1'
        } pb-[var(--bottom-nav-height,calc(5.2rem+env(safe-area-inset-bottom,0px)))]`}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={currentTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="w-full"
          >
            {currentTab === 'home' && (
              <HomeDashboard
                language={preferences.language}
                gender={preferences.gender}
                location={preferences.location}
                prayerTimes={prayerTimes}
                preferences={preferences}
                onUpdatePreferences={handleUpdatePreferences}
                onNavigate={handleNavigate}
                onOpenLocationModal={() => setIsLocationModalOpen(true)}
                locationPermState={locationPermState}
                isDetectingLocation={isDetectingLocation}
                onDetectAutoLocation={() => requestWorldwideAutoLocation(true)}
                ramadanMode={preferences.ramadanMode}
                onToggleRamadanMode={() =>
                  handleUpdatePreferences({ ramadanMode: !preferences.ramadanMode })
                }
              />
            )}

            {currentTab === 'quran' && (
              <QuranReader
                language={preferences.language}
                arabicFontSize={preferences.fontSizeArabic}
                bengaliFontSize={preferences.fontSizeBengali}
                arabicFont={preferences.arabicFont || 'indopak-nastaleeq'}
                showTajweed={preferences.showTajweedColors}
                showTransliteration={preferences.showTransliteration}
                showEnglishTranslation={preferences.showEnglishTranslation}
                selectedReciter={preferences.selectedReciter}
                bookmarks={preferences.bookmarks}
                onToggleBookmark={handleToggleBookmark}
                onUpdateFontSize={(ar, bn) =>
                  handleUpdatePreferences({ fontSizeArabic: ar, fontSizeBengali: bn })
                }
                onChangeArabicFont={(font) =>
                  handleUpdatePreferences({ arabicFont: font })
                }
                onToggleTajweed={() =>
                  handleUpdatePreferences({ showTajweedColors: !preferences.showTajweedColors })
                }
                onToggleTransliteration={() =>
                  handleUpdatePreferences({
                    showTransliteration: !preferences.showTransliteration,
                  })
                }
                onToggleEnglish={() =>
                  handleUpdatePreferences({
                    showEnglishTranslation: !preferences.showEnglishTranslation,
                  })
                }
                onChangeReciter={(reciterId) =>
                  handleUpdatePreferences({ selectedReciter: reciterId })
                }
                initialSurah={activeSurahToOpen}
                initialAyah={targetAyahToScroll}
                initialPage={targetPageToOpen}
                explicitJumpKey={quranJumpKey}
                onOpenProfile={() => setIsSettingsModalOpen(true)}
                onBack={handleGoBack}
              />
            )}

            {currentTab === 'search' && (
              <GlobalSearch
                language={preferences.language}
                onNavigate={(tab, extra) => handleNavigate(tab, extra)}
              />
            )}

            {currentTab === 'prayer' && (
              <PrayerSchedule
                language={preferences.language}
                location={preferences.location}
                prayerTimes={prayerTimes}
                calculationMethod={preferences.calculationMethod}
                asrMethod={preferences.asrMethod}
                onChangeCalculationMethod={(method) =>
                  handleUpdatePreferences({ calculationMethod: method })
                }
                onChangeAsrMethod={(asr) => handleUpdatePreferences({ asrMethod: asr })}
                onSelectLocation={(loc, method) => {
                  handleUpdatePreferences({
                    location: loc,
                    ...(method ? { calculationMethod: method } : {}),
                  });
                }}
                onOpenLocationModal={() => setIsLocationModalOpen(true)}
                onOpenSettings={() => setIsSettingsModalOpen(true)}
                ramadanMode={preferences.ramadanMode}
                onToggleRamadanMode={() =>
                  handleUpdatePreferences({ ramadanMode: !preferences.ramadanMode })
                }
              />
            )}

            {currentTab === 'dua' && (
              <DuaAzkar
                language={preferences.language}
                dailyAmalChecklist={preferences.dailyAmalChecklist}
                onToggleAmalHabit={handleToggleAmalHabit}
                favoriteDuas={preferences.favoriteDuas}
                onToggleFavoriteDua={handleToggleFavoriteDua}
                initialCategory={duaInitialCategory}
                navKey={duaNavKey}
              />
            )}

            {currentTab === 'tasbeeh' && (
              <TasbeehCounter
                language={preferences.language}
                activeTasbeehDhikr={preferences.activeTasbeehDhikr}
                onChangeDhikr={(dhikrId) =>
                  handleUpdatePreferences({ activeTasbeehDhikr: dhikrId })
                }
                tasbeehCounts={preferences.tasbeehCounts}
                tasbeehLifetimeCounts={preferences.tasbeehLifetimeCounts || {}}
                onUpdateCount={handleUpdateTasbeehCount}
                onSetLifetimeCount={handleSetLifetimeCount}
                soundEnabled={preferences.soundEnabled}
                vibrationEnabled={preferences.vibrationEnabled}
                onToggleSound={() => handleUpdatePreferences({ soundEnabled: !preferences.soundEnabled })}
                onToggleVibration={() => handleUpdatePreferences({ vibrationEnabled: !preferences.vibrationEnabled })}
                colorTheme={preferences.colorTheme || 'sapphire'}
                customDhikrs={preferences.customDhikrs}
                onAddCustomDhikr={(dhikr) =>
                  handleUpdatePreferences({
                    customDhikrs: [...(preferences.customDhikrs || []), dhikr],
                  })
                }
                onDeleteCustomDhikr={(dhikrId) =>
                  handleUpdatePreferences({
                    customDhikrs: (preferences.customDhikrs || []).filter((d) => d.id !== dhikrId),
                    activeTasbeehDhikr:
                      preferences.activeTasbeehDhikr === dhikrId ? 'istighfar' : preferences.activeTasbeehDhikr,
                  })
                }
              />
            )}

            {(currentTab === 'salahGuide' || currentTab === 'salah-guide') && (
              <SalahGuide language={preferences.language} />
            )}

            {currentTab === 'hadith' && (
              <HadithSection
                language={preferences.language}
                favoriteHadiths={preferences.favoriteHadiths}
                onToggleFavoriteHadith={handleToggleFavoriteHadith}
              />
            )}

            {currentTab === 'qibla' && (
              <QiblaCompass
                language={preferences.language}
                location={preferences.location}
              />
            )}

            {currentTab === 'tracker' && preferences.gender === 'female' && (
              <PeriodTracker
                language={preferences.language}
                userGender={preferences.gender}
                onSwitchGender={handleSelectGender}
                onBack={() => handleNavigate('home')}
              />
            )}

            {currentTab === 'masala' && (
              <MasalaSection language={preferences.language} />
            )}

            {currentTab === 'zakat' && (
              <ZakatCalculator language={preferences.language} />
            )}

            {currentTab === 'hijri-calendar' && (
              <HijriCalendar language={preferences.language} />
            )}

            {currentTab === 'ruqyah' && (
              <RuqyahHome
                language={preferences.language}
                autoPlay={ruqyahAutoPlay}
                onBack={() => handleNavigate('home')}
                onOpenSettings={() => setIsSettingsModalOpen(true)}
              />
            )}

            {currentTab === 'more' && (
              <MoreMenu
                language={preferences.language}
                gender={preferences.gender}
                onSelectFeature={(featId) => handleNavigate(featId)}
                onOpenSettings={() => setIsSettingsModalOpen(true)}
                onOpenGenderSelection={() => setIsGenderModalOpen(true)}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Ergonomic Bottom Navigation Bar */}
      <BottomNav
        currentTab={currentTab}
        onChangeTab={(tab) => handleNavigate(tab)}
        language={preferences.language}
        bottomNavSpacing={preferences.bottomNavSpacing}
      />

      {/* Location Picker Modal with Real-time Google Maps Grounding */}
      {isLocationModalOpen && (
        <LocationModal
          language={preferences.language}
          currentLocation={preferences.location}
          currentCalculationMethod={preferences.calculationMethod}
          onSelectLocation={(loc, method) => {
            try {
              localStorage.setItem('noor_quran_location_setup_done_v1', 'true');
            } catch {
              // ignore
            }
            const updates: Partial<UserPreferences> = { location: loc };
            if (method) updates.calculationMethod = method;
            handleUpdatePreferences(updates);
          }}
          onClose={() => setIsLocationModalOpen(false)}
        />
      )}

      {/* Settings Modal */}
      {isSettingsModalOpen && (
        <SettingsModal
          language={preferences.language}
          theme={preferences.theme}
          preferences={preferences}
          initialCategory={settingsCategory}
          onClose={() => {
            setIsSettingsModalOpen(false);
            setSettingsCategory('theme');
          }}
          onChangeLanguage={(lang) => handleUpdatePreferences({ language: lang })}
          onChangeTheme={(th) => handleUpdatePreferences({ theme: th })}
          onChangeColorTheme={(ct) => handleUpdatePreferences({ colorTheme: ct })}
          onUpdatePreferences={handleUpdatePreferences}
          onResetAllData={handleResetAllData}
          onOpenGenderSelection={() => setIsGenderModalOpen(true)}
          onReplayFeatureTour={() => {
            setIsSettingsModalOpen(false);
            setShowFeatureTour(true);
          }}
        />
      )}

      {/* 1. App Feature Tips Walkthrough Tour (Shows first on app install before Gender selection, skippable) */}
      {showFeatureTour && (
        <FeatureTipsModal
          language={preferences.language}
          onComplete={handleCompleteFeatureTour}
        />
      )}

      {/* 2. Gender Selection Modal (Prompts only after Feature Tour is completed/skipped, or accessed via settings/menu) */}
      {!showFeatureTour && isGenderModalOpen && (
        <GenderSelectionModal
          language={preferences.language}
          currentGender={preferences.gender}
          onSelectGender={handleSelectGender}
          onClose={preferences.gender ? () => setIsGenderModalOpen(false) : undefined}
        />
      )}

      {/* 3. Phone Notification Access Prompt for Daily Essential Ayah, Short Hadith & Prayer Popups */}
      {!showFeatureTour &&
        !isGenderModalOpen &&
        !isSettingsModalOpen &&
        !isLocationModalOpen &&
        showNotifPrompt && (
          <NotificationPermissionPrompt
            language={preferences.language}
            onClose={() => setShowNotifPrompt(false)}
            onGranted={() => {
              setShowNotifPrompt(false);
              const pSettings = getPrayerNotificationSettings();
              savePrayerNotificationSettings({
                ...pSettings,
                enabled: true,
                reminderOffsetMinutes: pSettings.reminderOffsetMinutes || 15,
              });
              checkAndTriggerPrayerNotifications(prayerTimes, preferences.language);
              checkAndTriggerDailyInspirationNotifications(preferences.language);
            }}
          />
        )}

      {/* In-App Floating Notification Fallback Toast (when browser blocks native OS popup) */}
      <AnimatePresence>
        {inAppNotification && (
          <motion.div
            initial={{ opacity: 0, y: -24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            role="status"
            aria-live="polite"
            className="fixed top-3 left-1/2 -translate-x-1/2 z-[90] w-[calc(100%-1.5rem)] max-w-md rounded-2xl bg-[#083B40] text-white border border-[#B9E2DD]/40 shadow-2xl p-3.5 flex items-start gap-3"
          >
            <div className="w-9 h-9 rounded-xl bg-[#B9E2DD]/20 text-[#B9E2DD] flex items-center justify-center shrink-0 mt-0.5">
              <Bell className="w-4.5 h-4.5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs sm:text-sm font-bold leading-snug text-white">
                {inAppNotification.title}
              </p>
              {inAppNotification.body && (
                <p className="text-[11px] sm:text-xs text-[#E6F3F2]/90 mt-1 leading-relaxed">
                  {inAppNotification.body}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setInAppNotification(null)}
              className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 text-white cursor-pointer"
              aria-label={preferences.language === 'bn' ? 'বন্ধ করুন' : 'Close'}
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
