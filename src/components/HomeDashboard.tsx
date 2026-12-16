import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AppLanguage, LocationInfo, PrayerTimesData, CurrentWaqtStatus, UserGender } from '../types';
import { TRANSLATIONS } from '../utils/translations';
import {
  getCurrentWaqtStatus,
  getBengaliDate,
  getHijriDate,
  formatPrayerTime12h,
  getRunningNaflPrayer,
  getNaflPrayersList,
} from '../utils/prayerTimes';
import { PrayerHeroCard } from './PrayerHeroCard';
import { NaflHeroCard } from './NaflHeroCard';
import { normalizeQuranArabic } from '../data/quranData';
import {
  getPeriodApproachingStatus,
  checkAndTriggerPeriodNotification,
  PeriodNotificationStatus,
} from '../utils/periodNotification';
import {
  BookOpen,
  Clock,
  Compass,
  Heart,
  BookmarkCheck,
  Sparkles,
  AlertTriangle,
  Sunrise,
  Sunset,
  Moon,
  ChevronRight,
  ChevronDown,
  Share2,
  Check,
  Shield,
  Volume2,
  VolumeX,
  RotateCw,
  ExternalLink,
  X,
  Calendar,
  Bookmark,
  CheckCircle2,
  MapPin,
  Calculator,
  Bell,
} from 'lucide-react';
import { triggerHaptic, speakArabic } from '../utils/audioPlayer';
import heroMosqueArt from '../assets/images/islamic_hero_mosque_1790957336258.jpg';
import { getQuranLastRead, QuranLastRead } from '../utils/quranTracker';
import { getAyyamBizStatus } from '../utils/ayyamBiz';
import { DailyAyahWidget } from './DailyAyahWidget';
import { DailyHadithWidget } from './DailyHadithWidget';
import { DailyRuqyahCard } from './DailyRuqyahCard';
import { UserPreferences } from '../types';
import {
  getNotificationPermission,
  isNotificationSupported,
  isInEmbeddedFrame,
  savePrayerNotificationSettings,
  getPrayerNotificationSettings,
} from '../utils/prayerNotifications';
import { enableDailyNotificationsWithWelcome } from '../utils/dailyNotifications';

interface HomeDashboardProps {
  language: AppLanguage;
  gender?: UserGender | null;
  location: LocationInfo;
  prayerTimes: PrayerTimesData;
  preferences?: UserPreferences;
  onUpdatePreferences?: (partial: Partial<UserPreferences>) => void;
  onNavigate: (tab: string, extra?: unknown) => void;
  onOpenLocationModal: () => void;
  locationPermState?: 'prompt' | 'granted' | 'denied' | 'unsupported';
  isDetectingLocation?: boolean;
  onDetectAutoLocation?: () => void;
  ramadanMode: boolean;
  onToggleRamadanMode?: () => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  language,
  gender,
  location,
  prayerTimes,
  onNavigate,
  onOpenLocationModal,
  locationPermState = 'granted',
  isDetectingLocation = false,
  onDetectAutoLocation,
  ramadanMode,
  onToggleRamadanMode,
}) => {
  const t = TRANSLATIONS[language];
  const [now, setNow] = useState<Date>(new Date());
  const [activeHomeView, setActiveHomeView] = useState<'standard' | 'ramadan'>('standard');
  const [showDuaType, setShowDuaType] = useState<'iftar' | 'niyyah'>('iftar');
  const [lastReadQuran, setLastReadQuran] = useState<QuranLastRead | null>(() => getQuranLastRead());
  const [showAyyamBizNiyyah, setShowAyyamBizNiyyah] = useState<boolean>(false);
  const [ayyamBizDismissed, setAyyamBizDismissed] = useState<boolean>(false);
  const [showMorningEveningQuls, setShowMorningEveningQuls] = useState<boolean>(false);
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermission()
  );
  const [notifBannerDismissed, setNotifBannerDismissed] = useState<boolean>(false);
  const [gpsBannerDismissed, setGpsBannerDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('noor_quran_location_setup_done_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [expandedHomeBenefits, setExpandedHomeBenefits] = useState<Record<string, boolean>>({});
  const [isEnablingNotif, setIsEnablingNotif] = useState<boolean>(false);
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);

  const toggleHomeBenefit = (key: string) => {
    triggerHaptic(10);
    setExpandedHomeBenefits((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    let setupDone = false;
    try {
      setupDone = localStorage.getItem('noor_quran_location_setup_done_v1') === 'true';
    } catch {
      // ignore
    }
    if (setupDone || locationPermState === 'granted' || location?.isMapsVerified) {
      try {
        localStorage.setItem('noor_quran_location_setup_done_v1', 'true');
      } catch {
        // ignore
      }
      setGpsBannerDismissed(true);
    }
  }, [locationPermState, location]);

  useEffect(() => {
    const syncPerm = () => setNotifPerm(getNotificationPermission());
    window.addEventListener('prayer_notification_permission_changed', syncPerm);
    window.addEventListener('focus', syncPerm);
    return () => {
      window.removeEventListener('prayer_notification_permission_changed', syncPerm);
      window.removeEventListener('focus', syncPerm);
    };
  }, []);

  const handleQuickEnableNotifications = async () => {
    triggerHaptic(20);
    setIsEnablingNotif(true);
    setNotifFeedback(null);
    const res = await enableDailyNotificationsWithWelcome(language);
    setNotifPerm(res.permission);
    if (res.granted) {
      const pSettings = getPrayerNotificationSettings();
      savePrayerNotificationSettings({
        ...pSettings,
        enabled: true,
        reminderOffsetMinutes: pSettings.reminderOffsetMinutes || 15,
      });
    } else {
      const embedded = isInEmbeddedFrame();
      setNotifFeedback(
        language === 'bn'
          ? embedded
            ? 'প্রিভিউ মোডে ব্রাউজার নোটিফিকেশন আটকে দিয়েছে। সরাসরি ব্রাউজারে খুললে ফোনের নোটিফিকেশন চালু হবে।'
            : res.permission === 'unsupported'
            ? 'এই ব্রাউজারে সরাসরি নোটিফিকেশন সাপোর্ট নেই। Chrome-এ খুলে Home Screen-এ ইনস্টল করুন।'
            : 'ফোনের ব্রাউজার সেটিংস থেকে এই সাইটের Notifications “Allow” করে দিন।'
          : embedded
          ? 'Notifications are blocked inside embedded preview. Open directly in a browser tab.'
          : 'Please allow Notifications in your browser Site Settings.'
      );
    }
    setIsEnablingNotif(false);
  };

  // 1-second timer for live countdown
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Listen for Quran reading progress updates across app (instant real-time sync)
  useEffect(() => {
    const refreshLastRead = () => {
      setLastReadQuran(getQuranLastRead());
    };
    window.addEventListener('quran_last_read_updated', refreshLastRead);
    window.addEventListener('storage', refreshLastRead);
    window.addEventListener('focus', refreshLastRead);
    return () => {
      window.removeEventListener('quran_last_read_updated', refreshLastRead);
      window.removeEventListener('storage', refreshLastRead);
      window.removeEventListener('focus', refreshLastRead);
    };
  }, []);

  const waqtStatus: CurrentWaqtStatus = getCurrentWaqtStatus(now, prayerTimes);
  const runningNafl = getRunningNaflPrayer(prayerTimes, now, language);
  const bengaliDate = getBengaliDate(now);
  const hijriDate = getHijriDate(now);
  const ayyamBiz = getAyyamBizStatus(now);

  // Helper to convert "HH:mm" on date to timestamp
  const parseTimeToMs = (date: Date, timeStr: string, dayOffset = 0): number => {
    const [h, m] = timeStr.split(':').map(Number);
    const d = new Date(date);
    d.setDate(d.getDate() + dayOffset);
    d.setHours(h, m, 0, 0);
    return d.getTime();
  };

  // Ramadan Fasting Calculations
  const nowMs = now.getTime();
  const fajrTodayMs = parseTimeToMs(now, prayerTimes.sahriEnd);
  const maghribTodayMs = parseTimeToMs(now, prayerTimes.iftar);
  const fajrTomorrowMs = parseTimeToMs(now, prayerTimes.sahriEnd, 1);
  const maghribYesterdayMs = parseTimeToMs(now, prayerTimes.iftar, -1);

  let isFasting = false;
  let fastingProgressPercent = 0;
  let remainingSec = 0;
  let targetEventLabelBn = '';
  let targetEventLabelEn = '';
  let targetEventTime24 = '';

  if (nowMs >= fajrTodayMs && nowMs < maghribTodayMs) {
    // Daytime Fasting (Fajr/Sahri End until Maghrib/Iftar)
    isFasting = true;
    const totalFastingMs = maghribTodayMs - fajrTodayMs;
    const elapsedFastingMs = nowMs - fajrTodayMs;
    fastingProgressPercent = Math.min(100, Math.max(0, (elapsedFastingMs / totalFastingMs) * 100));
    remainingSec = Math.max(0, Math.floor((maghribTodayMs - nowMs) / 1000));
    targetEventLabelBn = 'ইফতার হতে বাকি';
    targetEventLabelEn = 'Time until Iftar';
    targetEventTime24 = prayerTimes.iftar;
  } else if (nowMs >= maghribTodayMs) {
    // Night after Iftar (Preparing for next day Sahri)
    isFasting = false;
    const totalNightMs = fajrTomorrowMs - maghribTodayMs;
    const elapsedNightMs = nowMs - maghribTodayMs;
    fastingProgressPercent = Math.min(100, Math.max(0, (elapsedNightMs / totalNightMs) * 100));
    remainingSec = Math.max(0, Math.floor((fajrTomorrowMs - nowMs) / 1000));
    targetEventLabelBn = 'সাহরি শেষ হতে বাকি';
    targetEventLabelEn = 'Time until Suhoor ends';
    targetEventTime24 = prayerTimes.sahriEnd;
  } else {
    // Early Morning before Fajr
    isFasting = false;
    const totalNightMs = fajrTodayMs - maghribYesterdayMs;
    const elapsedNightMs = nowMs - maghribYesterdayMs;
    fastingProgressPercent = Math.min(100, Math.max(0, (elapsedNightMs / totalNightMs) * 100));
    remainingSec = Math.max(0, Math.floor((fajrTodayMs - nowMs) / 1000));
    targetEventLabelBn = 'সাহরি শেষ হতে বাকি';
    targetEventLabelEn = 'Time until Suhoor ends';
    targetEventTime24 = prayerTimes.sahriEnd;
  }

  // Format countdown string
  const countdownHours = Math.floor(remainingSec / 3600);
  const countdownMinutes = Math.floor((remainingSec % 3600) / 60);
  const countdownSeconds = remainingSec % 60;
  const formattedCountdown = `${countdownHours.toString().padStart(2, '0')}:${countdownMinutes
    .toString()
    .padStart(2, '0')}:${countdownSeconds.toString().padStart(2, '0')}`;

  // Digits converter based on language
  const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  const toBn = (num: number | string) => {
    if (language !== 'bn') return num.toString();
    return num
      .toString()
      .split('')
      .map((c) => bnDigits[parseInt(c, 10)] || c)
      .join('');
  };

  // Circular gauge geometry
  const radius = 72;
  const strokeWidth = 10;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (fastingProgressPercent / 100) * circumference;

  // Period countdown status for female users
  const [periodStatus, setPeriodStatus] = useState<PeriodNotificationStatus | null>(null);
  const [periodBannerDismissed, setPeriodBannerDismissed] = useState<boolean>(false);

  useEffect(() => {
    if (gender === 'female') {
      const status = getPeriodApproachingStatus(language);
      setPeriodStatus(status);
      checkAndTriggerPeriodNotification();
    } else {
      setPeriodStatus(null);
    }
  }, [gender, language]);

  // Day of week & Friday / Thursday Maghrib detection
  const dayOfWeek = now.getDay(); // 0 = Sun, 4 = Thu, 5 = Fri
  const isFriday = dayOfWeek === 5;
  const isThursday = dayOfWeek === 4;

  let isThursdayPostMaghrib = false;
  if (isThursday && prayerTimes.maghrib) {
    const [mHour, mMin] = prayerTimes.maghrib.split(':').map(Number);
    const maghribDate = new Date(now);
    maghribDate.setHours(mHour, mMin, 0, 0);
    isThursdayPostMaghrib = now >= maghribDate;
  }

  // Jumuah special amals widget shows ONLY on Thursday after Maghrib and on Friday
  const showJumuahWidget = isThursdayPostMaghrib || isFriday;

  // On Friday: Dhuhr is replaced with Jumu'ah (জুমু'আ)
  const getWaqtName = (name: string) => {
    if (name === 'fajr') return t.fajr;
    if (name === 'sunrise') return t.sunrise;
    if (name === 'dhuhr') {
      if (isFriday) {
        return language === 'bn' ? 'জুমু\'আ' : language === 'ar' ? 'الجمعة' : 'Jumu\'ah';
      }
      return t.dhuhr;
    }
    if (name === 'asr') return t.asr;
    if (name === 'maghrib') return t.maghrib;
    if (name === 'isha') return t.isha;
    if (name === 'prohibited_sunrise') return language === 'bn' ? 'সূর্যোদয় (নিষিদ্ধ)' : 'Sunrise (Makruh)';
    if (name === 'prohibited_zawal') return language === 'bn' ? 'দ্বিপ্রহর (নিষিদ্ধ)' : 'Noon (Makruh)';
    if (name === 'prohibited_sunset') return language === 'bn' ? 'সূর্যাস্ত (নিষিদ্ধ)' : 'Sunset (Makruh)';
    return name;
  };

  // 5 Daily Prayer Waqts for Home Prayer Cards with Active Waqt highlight
  const dailyPrayerWaqts = [
    { id: 'fajr', label: t.fajr, time: prayerTimes.fajr, icon: '🌅' },
    {
      id: 'dhuhr',
      label: isFriday
        ? (language === 'bn' ? "জুমু'আ" : language === 'ar' ? 'الجمعة' : "Jumu'ah")
        : t.dhuhr,
      time: prayerTimes.dhuhr,
      icon: isFriday ? '🕌' : '☀️',
    },
    { id: 'asr', label: t.asr, time: prayerTimes.asr, icon: '🌤️' },
    { id: 'maghrib', label: t.maghrib, time: prayerTimes.maghrib, icon: '🌇' },
    { id: 'isha', label: t.isha, time: prayerTimes.isha, icon: '🌙' },
  ];

  // Jumuah special serial guide expanded state
  const [isJumuahCardExpanded, setIsJumuahCardExpanded] = useState(true);

  const jumuahAmalsList = isThursdayPostMaghrib
    ? [
        {
          id: 'kahf_thu',
          title: 'সূরা আল-কাহফ তিলাওয়াত',
          titleEn: 'Recitation of Surah Al-Kahf',
          subtitle: 'বৃহস্পতিবার মাগরিবের পর থেকেই সূরা কাহফ পড়া সুন্নাত',
          subtitleEn: 'Sunnah to recite Surah Kahf starting from Thursday after Maghrib',
          reward: 'রাসূলুল্লাহ (ﷺ) বলেছেন: যে ব্যক্তি জুমুআর রাতে সূরা কাহফ পাঠ করবে, তার ও কা\'বা শরীফের মধ্যবর্তী স্থান নূর দ্বারা আলোকিত হয়ে যাবে (সুনান দারিমী: ৩৪৫০)। এটি দাজ্জালের ফিতনা থেকে নিরাপত্তা দেয়।',
          rewardEn: 'The Prophet (ﷺ) said: Whoever recites Surah Al-Kahf on the night of Jumuah will have a light shining between him and the Ancient House (Sunan Darimi: 3450). It shields against Dajjal.',
          hasQuranAction: true,
        },
        {
          id: 'durood_thu',
          title: 'অধিক পরিমাণে দরূদ শরীফ পাঠ',
          titleEn: 'Abundant Salawat upon the Prophet',
          subtitle: 'নবীজি (ﷺ)-এর ওপর বেশি বেশি দরূদে ইবরাহিম বা সংক্ষিপ্ত দরূদ পাঠ',
          subtitleEn: 'Reciting Durood Ibrahim or concise salawat frequently',
          reward: 'রাসূলুল্লাহ (ﷺ) বলেন: তোমরা জুমুআর দিনে ও জুমুআর রাতে আমার ওপর অধিক দরূদ পড়ো। যে ব্যক্তি ১ বার দরূদ পড়বে, আল্লাহ তার ওপর ১০টি রহমত বর্ষণ করবেন, ১০টি গুনাহ মাফ করবেন এবং ১০টি মর্যাদা বৃদ্ধি করবেন (সুনান নাসায়ী, বায়হাকী)।',
          rewardEn: 'The Prophet (ﷺ) said: Increase your supplications for blessings on me on Friday and the night of Friday; whoever sends blessings on me once, Allah will send blessings on him ten times (Sunan an-Nasa\'i).',
        },
        {
          id: 'dua_thu',
          title: 'জুমু\'আর রাতের খাস দোয়া ও ইস্তিগফার',
          titleEn: 'Special Dua & Istighfar on Jumuah Night',
          subtitle: 'মাগরিব-এশা ও তাহাজ্জুদের সময়ে মন খুলে দোয়া ও ক্ষমা প্রার্থনা',
          subtitleEn: 'Heartfelt supplication and repentance during Maghrib-Isha and Tahajjud',
          reward: 'জুমু\'আর রাত দোয়া কবুলের অন্যতম শ্রেষ্ঠ সুবর্ণ সুযোগ। আল্লাহর নৈকট্য লাভ ও গোনাহ মাফের মহিমান্বিত সময়।',
          rewardEn: 'The night of Friday is a blessed time for acceptance of supplications, gaining nearness to Allah and receiving forgiveness of sins.',
        },
        {
          id: 'prep_thu',
          title: 'শুক্রবার জুমু\'আর সার্বিক প্রস্তুতি ও নিয়ত',
          titleEn: 'Preparation & Sincere Intention for Friday',
          subtitle: 'নখ কাটা, পরিষ্কার জামাকাপড় রাখা ও সকালে মসজিদে আগেভাগে যাওয়ার নিয়ত',
          subtitleEn: 'Clipping nails, preparing clean clothes, and intending early arrival at the mosque',
          reward: 'পরদিনের বরকতময় জুমু\'আর প্রতিটি নেক আমলের জন্য পূর্ণ আত্মিক প্রস্তুতি ও সওয়াবের নিয়ত।',
          rewardEn: 'Spiritual readiness and multiplying intentions for every virtuous deed on the blessed day of Jumuah.',
        },
      ]
    : [
        {
          id: 'ghusl_fri',
          title: 'গোসল, মিসওয়াক, সুগন্ধি ও উত্তম পোশাক',
          titleEn: 'Ghusl, Miswak, Fragrance & Clean Clothes',
          subtitle: 'জুমু\'আর উদ্দেশ্যে গোসল করা, মিসওয়াক ও পরিচ্ছন্ন পোশাক পরিধান',
          subtitleEn: 'Taking a ritual bath, using miswak, and wearing clean, pleasant clothes',
          reward: 'রাসূলুল্লাহ (ﷺ) বলেছেন: যে ব্যক্তি জুমুআর দিন গোসল করে, মিসওয়াক করে ও সুগন্ধি মেখে মসজিদে যায়, তার পূর্ববর্তী জুমুআ থেকে এ জুমুআ পর্যন্ত সব সগীরা গুনাহ ক্ষমা করে দেওয়া হয় (সহীহ বুখারী: ৮৮৩)।',
          rewardEn: 'The Prophet (ﷺ) said: Whoever takes a bath on Friday, uses tooth-stick (miswak), applies scent and goes to the mosque, his minor sins between that Friday and the next are forgiven (Sahih Bukhari: 883).',
        },
        {
          id: 'early_mosque_fri',
          title: 'মসজিদে প্রথমভাগে উপস্থিত হওয়া',
          titleEn: 'Arriving Early at the Mosque',
          subtitle: 'আজানের অপেক্ষা না করে প্রথম প্রহরেই মসজিদে আগে আগে রওয়ানা হওয়া',
          subtitleEn: 'Setting off early in the first hour before the Adhan',
          reward: 'যে প্রথম প্রহরে যায় সে যেন একটি উট কোরবানি করল, দ্বিতীয় প্রহরে গরু, তৃতীয় প্রহরে ছাগল কোরবানির সওয়াব লাভ করে। খুতবা শুরু হলে ফেরেশতারা খাতা গুটিয়ে খুতবা শুনতে বসেন (সহীহ বুখারী: ৮৮১)।',
          rewardEn: 'He who goes in the first hour is like one who sacrificed a camel; in the second hour like a cow; in the third like a sheep. When the Khutbah begins, angels close their records to listen (Sahih Bukhari: 881).',
        },
        {
          id: 'khutbah_silence_fri',
          title: 'খুতবা চলাকালে পূর্ণ নীরবতা পালন',
          titleEn: 'Absolute Silence during the Khutbah',
          subtitle: 'খুতবার সময় কথা বলা এমনকি অন্যকে \'চুপ কর\' বলা থেকেও বিরত থাকা',
          subtitleEn: 'Refraining from speech or even telling someone to be quiet during the sermon',
          reward: 'খুতবার সময় কথা বলা সম্পূর্ণ নিষিদ্ধ। সম্পূর্ণ মনোযোগ দিয়ে খুতবা শোনা জুমু\'আর পরিপূর্ণ সওয়াব অর্জনের শর্ত (সহীহ বুখারী: ৯৩৪)।',
          rewardEn: 'Speaking during the sermon nullifies the special reward of Jumuah. Attentive listening is essential (Sahih Bukhari: 934).',
        },
        {
          id: 'kahf_fri',
          title: 'সূরা আল-কাহফ তিলাওয়াত করা',
          titleEn: 'Reciting Surah Al-Kahf',
          subtitle: 'জুমু\'আর দিনে ১ থেকে ১১০ আয়াত পর্যন্ত তিলাওয়াত',
          subtitleEn: 'Reciting Verses 1 to 110 on the day of Jumuah',
          reward: 'যে ব্যক্তি জুমুআর দিনে সূরা কাহফ পাঠ করবে, পরবর্তী জুমুআ পর্যন্ত তার জন্য একটি বিশেষ নূর চমকাতে থাকবে (মুস্তাদরাক হাকিম, বায়হাকী: ৫৯৯৬)।',
          rewardEn: 'Whoever reads Surah Al-Kahf on Friday will have a light shining for him from one Friday to the next (Mustadrak Hakim, Bayhaqi: 5996).',
          hasQuranAction: true,
        },
        {
          id: 'asr_dua_fri',
          title: 'আসরের পর থেকে মাগরিব পর্যন্ত খাস দোয়া',
          titleEn: 'Special Dua Between Asr and Maghrib',
          subtitle: 'দোয়া কবুলের বিশেষ মুহূর্তে একাগ্রচিত্তে মোনাজাত ও জিকির',
          subtitleEn: 'Heartfelt Dua during the special hour of guaranteed acceptance',
          reward: 'জুমুআর দিনে এমন একটি মুহূর্ত রয়েছে, যাতে বান্দা যা প্রার্থনা করে আল্লাহ তা কবুল করেন। অধিকাংশ সাহাবীর মতে এটি আসরের পর থেকে সূর্যাস্ত পর্যন্ত সময় (সহীহ বুখারী: ৯৩৫, মুসলিম: ৮৫২)।',
          rewardEn: 'On Friday there is an hour wherein if a Muslim servant asks Allah for something, Allah grants it. Most Sahabah noted this as the hour between Asr and sunset (Sahih Bukhari: 935, Muslim: 852).',
        },
        {
          id: 'durood_fri',
          title: '৮০ বার বা অধিক দরূদ শরীফ পাঠ',
          titleEn: 'Sending Abundant Salawat (Durood)',
          subtitle: 'আসরের নামাজের পর জায়নামাজে বসে দরূদ পাঠ করা',
          subtitleEn: 'Reciting Salawat upon the Prophet ﷺ after Asr prayer',
          reward: 'নবীজি (ﷺ)-এর ওপর অধিক দরূদ পাঠের মাধ্যমে গুনাহ মার্জনা এবং কিয়ামতের দিন তাঁর বিশেষ শাফায়াত নসিব হবে (সুনান আবু দাউদ)।',
          rewardEn: 'Sending abundant blessings upon the Prophet (ﷺ) brings remission of sins and earns his intercession on the Day of Judgment (Sunan Abu Dawood).',
        },
      ];

  const gregorianDateStr = now.toLocaleDateString(
    language === 'bn' ? 'bn-BD' : language === 'ar' ? 'ar-EG' : 'en-US',
    {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }
  );

  return (
    <div className="pb-32 pt-1 sm:pt-2 px-3 sm:px-4 w-full max-w-lg mx-auto space-y-3.5 sm:space-y-4">
      {/* 1. Date & Location Card (Compact Gregorian, Bangla & Hijri) */}
      <div className="bg-white dark:bg-[#142042] rounded-2xl p-3 border border-[#E7D9DE] dark:border-[#1C2D5A] shadow-2xs space-y-1">
        <div className="flex items-center justify-between text-xs text-[#6B7280] dark:text-slate-400">
          <span className="font-semibold text-[#1F2937] dark:text-slate-200">{gregorianDateStr}</span>
          <button
            onClick={onOpenLocationModal}
            className="text-[#21409A] dark:text-[#E9B7C3] font-semibold hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>{language === 'bn' ? location.nameBn : location.name}</span>
          </button>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-[#6B7280] dark:text-slate-400 flex-wrap">
          {language === 'bn' ? (
            <>
              <span>{bengaliDate.fullBn}</span>
              <span aria-hidden="true" className="text-[#E7D9DE] dark:text-slate-700">·</span>
              <span className="font-uthmani font-semibold text-[#10235A] dark:text-[#F8E8ED]">{hijriDate.fullBn}</span>
            </>
          ) : (
            <span className="font-semibold text-[#10235A] dark:text-[#F8E8ED]">{hijriDate.fullEn}</span>
          )}
        </div>
      </div>

      {/* 2. Prayer / Ramadan Mode Segmented Selector */}
      <div className="grid grid-cols-2 gap-1 p-1 bg-[#F3FAF9] dark:bg-[#083B40]/60 rounded-2xl text-xs font-semibold border border-[#D7E9E7] dark:border-[#13545A]">
        <button
          onClick={() => {
            triggerHaptic(15);
            setActiveHomeView('standard');
          }}
          className={`min-h-[40px] py-2 rounded-xl transition-all duration-200 flex items-center justify-center gap-1.5 cursor-pointer ${
            activeHomeView === 'standard'
              ? 'bg-[#0F5F62] text-white shadow-xs font-bold'
              : 'text-[#123234] dark:text-[#B9E2DD]/80 hover:text-[#0F5F62]'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>{language === 'bn' ? 'নামাজের ওয়াক্ত' : 'Prayer Times'}</span>
        </button>

        <button
          onClick={() => {
            triggerHaptic(15);
            setActiveHomeView('ramadan');
            if (onToggleRamadanMode && !ramadanMode) {
              onToggleRamadanMode();
            }
          }}
          className={`min-h-[40px] py-2 rounded-xl transition-all duration-200 flex items-center justify-center gap-1.5 cursor-pointer ${
            activeHomeView === 'ramadan'
              ? 'bg-[#0F5F62] text-white shadow-xs font-bold'
              : 'text-[#123234] dark:text-[#B9E2DD]/80 hover:text-[#0F5F62]'
          }`}
        >
          <Moon className="w-3.5 h-3.5 text-[#B9E2DD]" />
          <span>{language === 'bn' ? 'রমাদান ও রোজা মোড' : 'Ramadan & Fasting Mode'}</span>
        </button>
      </div>

      {/* 3. PRAYER HERO CARD (Standard vs Ramadan Fasting) */}
      <AnimatePresence mode="wait" initial={false}>
        {activeHomeView === 'ramadan' ? (
          <motion.div
            key="ramadan"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="space-y-3"
          >
            {/* Ramadan Hero Card (Deep Teal + Pearl) */}
            <div className="relative overflow-hidden rounded-3xl bg-linear-to-br from-[#083B40] via-[#0b484e] to-[#062c30] text-white shadow-md border border-[#13545A] p-5">
              <img
                src={heroMosqueArt}
                alt=""
                role="presentation"
                loading="eager"
                onError={(e) => {
                  (e.currentTarget as HTMLElement).style.display = 'none';
                }}
                className="absolute inset-0 w-full h-full object-cover opacity-10 mix-blend-overlay pointer-events-none"
              />

              <div className="relative z-10 space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs uppercase tracking-wider text-[#B9E2DD] font-bold flex items-center gap-1.5">
                    <span className="inline-block w-2 h-2 rounded-full bg-[#B9E2DD] animate-pulse" />
                    {language === 'bn'
                      ? (isFasting ? 'রোজা চলমান (দিবাভাগ)' : 'সাহরির প্রস্তুতি ও অপেক্ষা')
                      : (isFasting ? 'Fasting in Progress (Daytime)' : 'Preparing for Sahoor')}
                  </span>
                  <span className="text-xs text-[#B9E2DD]/90 font-medium">
                    {language === 'bn' ? targetEventLabelBn : targetEventLabelEn}: <strong className="text-white font-mono">{formatPrayerTime12h(targetEventTime24, language)}</strong>
                  </span>
                </div>

                {/* Circular Progress Gauge */}
                <div className="flex flex-col items-center justify-center py-1">
                  <div className="relative w-40 h-40 flex items-center justify-center">
                    <svg className="w-full h-full -rotate-90 transform" viewBox="0 0 170 170">
                      <circle
                        cx="85"
                        cy="85"
                        r={radius}
                        stroke="currentColor"
                        strokeWidth={strokeWidth}
                        className="text-white/15"
                        fill="transparent"
                      />
                      <circle
                        cx="85"
                        cy="85"
                        r={radius}
                        stroke="#B9E2DD"
                        strokeWidth={strokeWidth}
                        strokeDasharray={circumference}
                        strokeDashoffset={strokeDashoffset}
                        strokeLinecap="round"
                        className="transition-all duration-700 ease-out"
                        fill="transparent"
                      />
                    </svg>

                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-3">
                      <span className="text-[11px] text-[#F3FAF9]/90 font-medium">
                        {language === 'bn'
                          ? (isFasting ? 'ইফতার বাকি' : 'সাহরি শেষ বাকি')
                          : (isFasting ? 'Time until Iftar' : 'Time until Sahoor ends')}
                      </span>
                      <span className="text-2xl font-bold font-mono tabular-nums tracking-tight text-white drop-shadow-xs mt-0.5">
                        {formattedCountdown}
                      </span>
                      <span className="mt-1 px-2.5 py-0.5 rounded-full bg-[#0C454B]/80 text-[10px] font-bold font-mono text-[#B9E2DD] backdrop-blur-xs border border-[#13545A]">
                        {language === 'bn'
                          ? `${toBn(Math.round(fastingProgressPercent))}% সম্পন্ন`
                          : `${Math.round(fastingProgressPercent)}% completed`}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-[#B9E2DD]/85 mt-1.5 text-center">
                    {language === 'bn'
                      ? (isFasting
                          ? `সূর্যোদয় থেকে সূর্যাস্ত পর্যন্ত রোজার অগ্রগতি (${toBn(Math.round(fastingProgressPercent))}%)`
                          : 'পরবর্তী রোজার জন্য সাহরি গ্রহণ ও প্রস্তুতি নিন')
                      : (isFasting
                          ? `Fasting progress from sunrise to sunset (${Math.round(fastingProgressPercent)}%)`
                          : 'Prepare Sahoor and make intention for tomorrow’s fast')}
                  </p>
                </div>

                {/* Sahri, Sunrise, Sunset & Iftar 4 Badges */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  <div className="p-2.5 rounded-2xl bg-[#0C454B]/80 backdrop-blur-xs border border-[#13545A] space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] text-[#B9E2DD]">
                      <Sunrise className="w-3.5 h-3.5 text-[#B9E2DD]" />
                      <span className="font-semibold text-white truncate">
                        {language === 'bn' ? 'সাহরি শেষ' : 'Sahoor Ends'}
                      </span>
                    </div>
                    <span className="text-base font-bold font-mono text-white block">
                      {formatPrayerTime12h(prayerTimes.sahriEnd, language)}
                    </span>
                    <span className="text-[9px] text-[#B9E2DD] block truncate">
                      {language === 'bn' ? 'সতর্কতা: ' : 'Warning: '}
                      {formatPrayerTime12h(prayerTimes.sahriWarning, language)}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-2xl bg-[#0C454B]/80 backdrop-blur-xs border border-[#13545A] space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] text-[#B9E2DD]">
                      <Sunrise className="w-3.5 h-3.5 text-[#B9E2DD]" />
                      <span className="font-semibold text-white truncate">{t.sunrise}</span>
                    </div>
                    <span className="text-base font-bold font-mono text-white block">
                      {formatPrayerTime12h(prayerTimes.sunrise, language)}
                    </span>
                    <span className="text-[9px] text-[#B9E2DD]/80 block truncate">
                      {language === 'bn' ? 'সূর্যোদয় মুহূর্ত' : 'Sunrise'}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-2xl bg-[#0C454B]/80 backdrop-blur-xs border border-[#13545A] space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] text-[#B9E2DD]">
                      <Sunset className="w-3.5 h-3.5 text-[#B9E2DD]" />
                      <span className="font-semibold text-white truncate">{t.sunset || (language === 'bn' ? 'সূর্যাস্ত' : 'Sunset')}</span>
                    </div>
                    <span className="text-base font-bold font-mono text-white block">
                      {formatPrayerTime12h(prayerTimes.sunset, language)}
                    </span>
                    <span className="text-[9px] text-[#B9E2DD]/80 block truncate">
                      {language === 'bn' ? 'দিবসের সমাপ্তি' : 'Day End'}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-2xl bg-[#0C454B]/80 backdrop-blur-xs border border-[#13545A] space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] text-[#B9E2DD]">
                      <Sunset className="w-3.5 h-3.5 text-[#B9E2DD]" />
                      <span className="font-semibold text-white truncate">{t.iftar}</span>
                    </div>
                    <span className="text-base font-bold font-mono text-[#B9E2DD] block">
                      {formatPrayerTime12h(prayerTimes.iftar, language)}
                    </span>
                    <span className="text-[9px] text-[#B9E2DD]/80 block truncate">
                      {language === 'bn' ? 'সূর্যাস্তে ইফতার' : 'Iftar at Sunset'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Ramadan Duas Card */}
            <div className="p-4 rounded-2xl bg-white dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] shadow-2xs space-y-3">
              <div className="flex items-center justify-between border-b border-[#D7E9E7] dark:border-[#13545A] pb-2">
                <div className="flex items-center gap-1.5 bg-[#F3FAF9] dark:bg-[#083B40] p-0.5 rounded-xl text-xs font-semibold">
                  <button
                    onClick={() => setShowDuaType('iftar')}
                    className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                      showDuaType === 'iftar'
                        ? 'bg-[#0F5F62] text-white shadow-xs'
                        : 'text-[#123234] dark:text-[#B9E2DD]'
                    }`}
                  >
                    {language === 'bn' ? 'ইফতারের দোয়া' : 'Iftar Dua'}
                  </button>
                  <button
                    onClick={() => setShowDuaType('niyyah')}
                    className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                      showDuaType === 'niyyah'
                        ? 'bg-[#0F5F62] text-white shadow-xs'
                        : 'text-[#123234] dark:text-[#B9E2DD]'
                    }`}
                  >
                    {language === 'bn' ? 'রোজার নিয়ত' : 'Fasting Intention'}
                  </button>
                </div>

                <button
                  onClick={() =>
                    speakArabic(
                      showDuaType === 'iftar'
                        ? 'ذَهَبَ الظَّمَأُ وَابْتَلَّتِ الْعُرُوقُ وَثَبَتَ الأَجْرُ إِنْ شَاءَ اللَّهُ'
                        : 'نَوَيْتُ أَنْ أَصُومَ غَدًا مِنْ شَهْرِ رَمَضَانَ الْمُبَارَكِ'
                    )
                  }
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-[#0F5F62] dark:text-[#B9E2DD] hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] transition-colors cursor-pointer"
                  title={language === 'bn' ? 'উচ্চারণ শুনুন' : 'Listen audio'}
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>

              {showDuaType === 'iftar' ? (
                <div className="space-y-2 text-xs">
                  <p className="font-uthmani text-lg leading-loose text-right text-[#123234] dark:text-white font-bold block" dir="rtl">
                    {normalizeQuranArabic('ذَهَبَ الظَّمَأُ وَابْتَلَّتِ الْعُرُوقُ وَثَبَتَ الأَجْرُ إِنْ شَاءَ اللَّهُ')}
                  </p>
                  <p className="text-[#123234] dark:text-[#F3FAF9] font-medium text-left block" dir="ltr">
                    {language === 'bn'
                      ? 'উচ্চারণ: যাহাবায জামাউ ওয়াবতাল্লাতিল উরূক্বু ওয়া সাবাতাল আজরু ইনশাআল্লাহ।'
                      : "Pronunciation: Dhahabadh-dhama'u wabtallatil 'urooqu wa thabatal ajru insha'Allah."}
                  </p>
                  <p className="text-[#5E7475] dark:text-slate-200 font-medium text-left block" dir="ltr">
                    {language === 'bn'
                      ? 'অর্থ: "পিপাসা দূর হলো, শিরা-উপশিরা সিক্ত হলো এবং ইনশাআল্লাহ প্রতিদান ও সওয়াব নির্ধারিত হলো।"'
                      : 'Meaning: "The thirst is gone, the veins are moistened, and the reward is confirmed, if Allah wills."'}
                  </p>
                  <span className="text-[10px] text-[#5E7475] dark:text-slate-400 block pt-1 text-left" dir="ltr">
                    {language === 'bn' ? 'সূত্র: সুনান আবু দাউদ: ২৩৫৭ (সহিহ)' : 'Source: Sunan Abi Dawud: 2357 (Sahih)'}
                  </span>
                </div>
              ) : (
                <div className="space-y-2 text-xs">
                  <p className="font-uthmani text-lg leading-loose text-right text-[#123234] dark:text-white font-bold block" dir="rtl">
                    {normalizeQuranArabic('نَوَيْتُ أَنْ أَصُومَ غَدًا مِنْ شَهْرِ رَمَضَانَ الْمُبَارَكِ فَرْضًا لَكَ يَا اللَّهُ')}
                  </p>
                  <p className="text-[#123234] dark:text-[#F3FAF9] font-medium text-left block" dir="ltr">
                    {language === 'bn'
                      ? 'উচ্চারণ: নাওয়াইতু আন আসূমা গাদাম মিন শাহরি রামাদানাল মুবারাকি ফারদাল্লাকা ইয়া আল্লাহ।'
                      : 'Pronunciation: Nawaytu an asooma ghadan min shahri Ramadanal mubaraki fardallaka ya Allah.'}
                  </p>
                  <p className="text-[#5E7475] dark:text-slate-200 font-medium text-left block" dir="ltr">
                    {language === 'bn'
                      ? 'অর্থ: "হে আল্লাহ! আমি আগামীকাল পবিত্র রমাদান মাসের আপনার নির্দেশিত ফরজ রোজা রাখার আন্তরিক নিয়ত করছি।"'
                      : 'Meaning: "O Allah, I intend to observe the obligatory fast of tomorrow in the blessed month of Ramadan for Your sake."'}
                  </p>
                  <span className="text-[10px] text-[#5E7475] dark:text-slate-400 block pt-1 text-left" dir="ltr">
                    {language === 'bn'
                      ? 'জ্ঞাতব্য: মুখে উচ্চারণ জরুরি নয়, অন্তরের দৃঢ় সংকল্পই নিয়তের জন্য যথেষ্ট।'
                      : 'Note: Verbal utterance is not mandatory; sincere intention in the heart is sufficient.'}
                  </span>
                </div>
              )}
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="standard"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="space-y-3"
          >
            {/* PRAYER HERO CARD - Multi-Style Card with Tap to Cycle 6 Styles & Sunset */}
            <PrayerHeroCard
              waqtStatus={waqtStatus}
              prayerTimes={prayerTimes}
              language={language}
              isFriday={isFriday}
              t={t}
              getWaqtName={getWaqtName}
              formatPrayerTime12h={formatPrayerTime12h}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* SHARED 5 DAILY PRAYER TIME CARDS (Single unified strip for both modes) */}
      <div className="grid grid-cols-5 gap-1.5 sm:gap-2 pt-0.5">
        {dailyPrayerWaqts.map((item) => {
          const isActive = waqtStatus.currentWaqt === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate('prayer')}
              className={`relative p-2 sm:p-2.5 rounded-2xl flex flex-col items-center justify-between text-center transition-all duration-300 cursor-pointer min-h-[72px] sm:min-h-[78px] border ${
                isActive
                  ? 'prayer-active-glow ring-2 ring-[#0F5F62] dark:ring-[#B9E2DD] bg-[#F3FAF9] dark:bg-[#083B40] border-[#0F5F62] dark:border-[#B9E2DD] text-[#0F5F62] dark:text-[#B9E2DD] shadow-md z-10'
                  : 'bg-white dark:bg-[#083B40]/40 border-[#B9E2DD]/60 dark:border-[#0F5F62]/60 text-[#123234] dark:text-slate-200 hover:border-[#0F5F62]/40 hover:bg-[#F3FAF9]/50 dark:hover:bg-[#083B40]/60 shadow-2xs'
              }`}
              title={
                language === 'bn'
                  ? `${item.label} সালাতের সময়সূচি দেখুন${isActive ? ' (চলমান ওয়াক্ত)' : ''}`
                  : `View ${item.label} prayer time${isActive ? ' (Active Waqt)' : ''}`
              }
              aria-label={`${item.label}: ${formatPrayerTime12h(item.time, language)}${isActive ? ' Active' : ''}`}
            >
              {isActive && (
                <span className="absolute -top-2 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-full bg-[#0F5F62] text-white dark:bg-[#B9E2DD] dark:text-[#083B40] text-[8px] font-black uppercase tracking-wider shadow-xs flex items-center gap-1 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-white dark:bg-[#083B40] animate-ping" />
                  <span>{language === 'bn' ? 'চলমান' : 'Active'}</span>
                </span>
              )}
              <span className="text-sm sm:text-base select-none leading-none pt-0.5">
                {item.icon}
              </span>
              <span
                className={`text-[10px] xs:text-[10.5px] sm:text-xs font-bold truncate max-w-full leading-tight mt-0.5 ${
                  isActive
                    ? 'text-[#0F5F62] dark:text-[#B9E2DD] font-black'
                    : 'text-[#123234] dark:text-slate-200'
                }`}
              >
                {item.label}
              </span>
              <span
                className={`text-[9.5px] xs:text-[10.5px] sm:text-[11.5px] font-bold font-mono tabular-nums leading-none pb-0.5 ${
                  isActive
                    ? 'text-[#0F5F62] dark:text-[#B9E2DD] font-black'
                    : 'text-[#123234]/80 dark:text-slate-300'
                }`}
              >
                {formatPrayerTime12h(item.time, language)}
              </span>
            </button>
          );
        })}
      </div>

      {/* FIRST-TIME ONLY GPS LOCATION SETUP BAR (Hidden permanently once user sets location or dismisses) */}
      {(locationPermState === 'prompt' || locationPermState === 'denied') &&
        !gpsBannerDismissed &&
        !location?.isMapsVerified &&
        onDetectAutoLocation && (
          <div className="rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/60 border border-[#0F5F62]/30 dark:border-[#B9E2DD]/30 p-3 flex items-center justify-between gap-2.5 shadow-2xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#0F5F62] text-white flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-[#083B40] dark:text-white truncate">
                  {language === 'bn'
                    ? 'আপনার লোকেশন সেট করুন'
                    : 'Set Your Prayer Location'}
                </h4>
                <p className="text-[10.5px] text-[#5E7475] dark:text-[#B9E2DD]/85 leading-snug line-clamp-2">
                  {language === 'bn'
                    ? 'সঠিক নামাজের সময় ও কিবলার জন্য ডিভাইস লোকেশন দিন। পরবর্তীতে যেকোনো সময় ওপরের লোকেশন থেকে পরিবর্তন করা যাবে।'
                    : 'Allow GPS once for accurate prayer times & Qibla. You can update it anytime from the top Location menu.'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(15);
                  onOpenLocationModal();
                }}
                className="px-2 py-2 rounded-xl bg-white dark:bg-[#0B2527] text-[#0F5F62] dark:text-[#B9E2DD] border border-[#D7E9E7] dark:border-[#194E52] text-[11px] font-bold cursor-pointer active:scale-95 transition-all whitespace-nowrap"
              >
                {language === 'bn' ? 'ম্যাপ' : 'Map'}
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(15);
                  onDetectAutoLocation();
                }}
                disabled={isDetectingLocation}
                className="px-2.5 sm:px-3 py-2 rounded-xl bg-[#0F5F62] hover:bg-[#083B40] text-white text-[11px] font-bold cursor-pointer active:scale-95 transition-all whitespace-nowrap"
              >
                {isDetectingLocation
                  ? language === 'bn' ? 'শনাক্ত হচ্ছে...' : 'Locating...'
                  : language === 'bn' ? 'লোকেশন দিন' : 'Enable GPS'}
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.setItem('noor_quran_location_setup_done_v1', 'true');
                  } catch {
                    // ignore
                  }
                  setGpsBannerDismissed(true);
                }}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white flex items-center justify-center cursor-pointer"
                aria-label="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

      {/* INLINE MOBILE NOTIFICATION PERMISSION BAR (Shows when permission is default or denied with guidance) */}
      {isNotificationSupported() &&
        (notifPerm === 'default' || (notifPerm === 'denied' && notifFeedback)) &&
        !notifBannerDismissed && (
          <div className="rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/60 border border-[#0F5F62]/30 dark:border-[#B9E2DD]/30 p-3 space-y-2 shadow-2xs">
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#0F5F62] text-white flex items-center justify-center shrink-0">
                  <Bell className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-bold text-[#083B40] dark:text-white truncate">
                    {language === 'bn' ? 'ফোনে নামাজ ও আস্তাগফিরুল্লাহ নোটিফিকেশন' : 'Prayer & Daily Istighfar Alerts'}
                  </h4>
                  <p className="text-[10.5px] text-[#5E7475] dark:text-[#B9E2DD]/85 leading-snug line-clamp-2">
                    {language === 'bn'
                      ? 'প্রতি ওয়াক্তের ১৫ মিনিট আগে অ্যালার্ট এবং দৈনিক আস্তাগফিরুল্লাহ, আয়াত ও হাদিস পেতে অনুমতি দিন'
                      : 'Get 15m pre-prayer alerts and daily Astaghfirullah, Ayah & Hadith popups'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {notifPerm === 'default' && (
                  <button
                    type="button"
                    onClick={handleQuickEnableNotifications}
                    disabled={isEnablingNotif}
                    className="px-3 py-2 rounded-xl bg-[#0F5F62] hover:bg-[#083B40] text-white text-[11px] font-bold cursor-pointer active:scale-95 transition-all"
                  >
                    {isEnablingNotif
                      ? language === 'bn' ? 'চালু হচ্ছে...' : 'Enabling...'
                      : language === 'bn' ? 'অনুমতি দিন' : 'Enable'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setNotifBannerDismissed(true);
                    setNotifFeedback(null);
                  }}
                  className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white flex items-center justify-center cursor-pointer"
                  aria-label="Dismiss"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            {notifFeedback && (
              <div className="text-[10.5px] text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 rounded-xl px-2.5 py-2 leading-snug space-y-1.5">
                <p>{notifFeedback}</p>
                {isInEmbeddedFrame() && (
                  <a
                    href={typeof window !== 'undefined' ? window.location.href : '/'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-[#0F5F62] text-white font-bold text-[10.5px]"
                  >
                    {language === 'bn' ? 'সরাসরি ব্রাউজারে খুলুন' : 'Open Directly in Browser'}
                  </a>
                )}
              </div>
            )}
          </div>
        )}

      {/* SMART CONTEXTUAL AMAL BANNER (Morning 4 AM–10 AM & Evening 5 PM–7 PM with 3 Quls, Jumuah, Night Al-Mulk) */}
      {(() => {
        const hour = now.getHours();
        const isMorningWindow = hour >= 4 && hour < 10; // 4:00 AM to 9:59 AM
        const isEveningWindow = hour >= 17 && hour < 19; // 5:00 PM to 6:59 PM
        const isThuFri = isThursdayPostMaghrib || isFriday;
        const isNightMulk = waqtStatus.currentWaqt === 'isha' && (hour >= 21 || hour < 4);

        if (!isMorningWindow && !isEveningWindow && !isThuFri && !isNightMulk) {
          return null;
        }

        let badgeBn = '';
        let badgeEn = '';
        let titleBn = '';
        let titleEn = '';
        let descBn = '';
        let descEn = '';
        let ctaBn = '';
        let ctaEn = '';
        let targetTab = 'dua';
        let targetExtra: unknown = undefined;
        let showThreeQulsGuide = false;

        if (isMorningWindow) {
          badgeBn = 'সকালের বরকতময় আমল';
          badgeEn = 'Blessed Morning';
          titleBn = 'সকালের মাসনূন আজকার ও দোয়া';
          titleEn = 'Morning Azkar & Duas';
          descBn = 'প্রতিদিন সকালে পঠিতব্য সুরক্ষা, তাওয়াক্কুল, হেফাজত ও কল্যাণকর মাসনূন দোয়া সমূহ';
          descEn = 'Daily morning supplications for protection, reliance on Allah, and complete wellbeing';
          ctaBn = 'সকালের সব দোয়া';
          ctaEn = 'Morning Duas';
          targetTab = 'dua';
          targetExtra = { category: 'morning_evening' };
          showThreeQulsGuide = true;
        } else if (isEveningWindow) {
          badgeBn = 'সন্ধ্যার বরকতময় আমল';
          badgeEn = 'Blessed Evening';
          titleBn = 'সন্ধ্যার মাসনূন আজকার ও দোয়া';
          titleEn = 'Evening Azkar & Duas';
          descBn = 'প্রতিদিন সন্ধ্যায় পঠিতব্য সুরক্ষা, তাওয়াক্কুল, হেফাজত ও কল্যাণকর মাসনূন দোয়া সমূহ';
          descEn = 'Daily evening supplications for protection, reliance on Allah, and complete wellbeing';
          ctaBn = 'সন্ধ্যার সব দোয়া';
          ctaEn = 'Evening Duas';
          targetTab = 'dua';
          targetExtra = { category: 'morning_evening' };
          showThreeQulsGuide = true;
        } else if (isThuFri) {
          badgeBn = isThursdayPostMaghrib ? 'বৃহস্পতিবার রাত (জুমুআ শুরু)' : 'পবিত্র জুমুআ মুবারক';
          badgeEn = isThursdayPostMaghrib ? 'Jumuah Night' : 'Blessed Friday';
          titleBn = 'সূরা আল-কাহফ ও দরূদ শরীফ';
          titleEn = 'Surah Al-Kahf & Abundant Salawat';
          descBn = 'জুমুআয় সূরা কাহফ পাঠে আগামী জুমুআ পর্যন্ত নূর ও বিশেষ রহমত নসিব হয়';
          descEn = 'Recite Surah Al-Kahf for spiritual light from one Friday to the next';
          ctaBn = 'সূরা কাহফ পড়ুন';
          ctaEn = 'Read Al-Kahf';
          targetTab = 'quran';
          targetExtra = { surah: 18, ayah: 1, page: 293 };
        } else {
          badgeBn = 'রাতের বিশেষ আমল';
          badgeEn = 'Night Sunnah';
          titleBn = 'ঘুমানোর আগে সূরা আল-মুলক (৬৭)';
          titleEn = 'Surah Al-Mulk Before Sleep';
          descBn = 'প্রতি রাতে সূরা মুলক তিলাওয়াত কবরের আজাব থেকে নাজাতের মাধ্যম';
          descEn = 'Reciting Surah Al-Mulk every night protects from the trial of the grave';
          ctaBn = 'সূরা মুলক পড়ুন';
          ctaEn = 'Read Al-Mulk';
          targetTab = 'quran';
          targetExtra = { surah: 67, ayah: 1, page: 562 };
        }

        const morningEveningCoreDuas = [
          {
            id: 'me_evil_protection',
            titleBn: '১. সৃষ্ট সকল কিছুর অনিষ্ট থেকে আশ্রয়ের দোয়া (সকাল ও সন্ধ্যায় ৩ বার)',
            ar: 'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ',
            pronBn: 'উচ্চারণ: আঊযু বিকালিমাতিল্লাহিত তাম্মাতি মিন শাররি মা খালাক্ব।',
            bn: 'অর্থ: আমি আল্লাহর পরিপূর্ণ কালিমাসমূহের আশ্রয় প্রার্থনা করছি— তাঁর সৃষ্ট সকল কিছুর অনিষ্ট থেকে।',
            sourceBn: 'জামে আত-তিরমিজি: ৩৬০৪',
            benefitBn: 'সকাল ও সন্ধ্যায় ৩ বার এ দোয়া পাঠ করলে কোনো বিষাক্ত প্রাণী, জাদু, বদনজর বা আল্লাহর সৃষ্ট কোনো কিছুর অনিষ্ট ও ক্ষতি স্পর্শ করতে পারে না।',
          },
          {
            id: 'me_earth_heaven',
            titleBn: '২. আসমান ও জমিনের সর্বপ্রকার ক্ষতি থেকে নিরাপত্তার দোয়া (সকাল ও সন্ধ্যায় ৩ বার)',
            ar: 'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ',
            pronBn: 'উচ্চারণ: বিসমিল্লাহিল্লাযী লা ইয়াদুররু মাআসমিহী শাইউন ফিল আরদ্বি ওয়ালা ফিস সামা-ই ওয়াহুয়াস সামীউল আলীম।',
            bn: 'অর্থ: সেই আল্লাহর নামে আশ্রয় নিচ্ছি, যাঁর নামের বরকতে আসমান ও জমিনের কোনো কিছুই কোনো ক্ষতি করতে পারে না; আর তিনি সর্বশ্রোতা, সর্বজ্ঞ।',
            sourceBn: 'জামে আত-তিরমিজি: ৩৩৮৮',
            benefitBn: 'সকালে ৩ বার ও সন্ধ্যায় ৩ বার পাঠ করলে দিন বা রাতের মধ্যে হঠাৎ কোনো বিপদ, দুর্ঘটনা বা কোনো ক্ষতিকর কিছু আঘাত করতে পারবে না।',
          },
          {
            id: 'me_hasbiyallah',
            titleBn: '৩. মহান আরশের অধিপতি আল্লাহর ওপর তাওয়াক্কুলের দোয়া (সকাল ও সন্ধ্যায় ৭ বার)',
            ar: 'حَسْبِيَ اللَّهُ لَا إِلَهَ إِلَّا هُوَ، عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ',
            pronBn: 'উচ্চারণ: হাসবিয়াল্লাহু লা ইলাহা ইল্লা হুয়া, আলাইহি তাওয়াক্কালতু ওয়াহুয়া রাব্বুল আরশিল আযীম।',
            bn: 'অর্থ: আমার জন্য আল্লাহই যথেষ্ট; তিনি ছাড়া কোনো সত্য উপাস্য নেই। আমি তাঁরই ওপর ভরসা করি এবং তিনি মহান আরশের অধিপতি।',
            sourceBn: 'সূরা আত-তাওবাহ (৯:১২৯), সুনান আবি দাউদ: ৫০৮১',
            benefitBn: 'সকাল ও সন্ধ্যায় ৭ বার এ দোয়া পাঠ করলে দুনিয়া ও আখেরাতের যেসব বিষয় মানুষকে চিন্তিত ও অস্থির করে, আল্লাহ নিজেই তার সব দুশ্চিন্তার জন্য যথেষ্ট হয়ে যাবেন।',
          },
          {
            id: 'me_tahlil',
            titleBn: '৪. তাহলীল ও আল্লাহর প্রশংসা (সকালে ১০০ বার, অথবা ফজর ও আসরের পর অন্তত ১০ বার)',
            ar: 'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
            pronBn: 'উচ্চারণ: লা ইলাহা ইল্লাল্লাহু ওয়াহদাহু লা শারীকা লাহু, লাহুল মুলকু ওয়ালাহুল হামদু ওয়াহুয়া আলা কুল্লি শাইয়িন ক্বাদীর।',
            bn: 'অর্থ: এক আল্লাহ ছাড়া কোনো সত্য উপাস্য নেই, তাঁর কোনো শরিক নেই। সমস্ত রাজত্ব তাঁরই এবং সমস্ত প্রশংসা তাঁরই; তিনি সব কিছুর ওপর সর্বশক্তিমান।',
            sourceBn: 'সহিহ মুসলিম: ২৬৯১, সুনান আবি দাউদ: ৫০৭৭',
            benefitBn: 'সকালে ১০০ বার পড়লে ১০টি দাস মুক্ত করার সমান সওয়াব হয়, ১০০টি নেকি লেখা হয়, ১০০টি গুনাহ মাফ হয় এবং সন্ধ্যা পর্যন্ত শয়তান থেকে নিরাপদ থাকা যায়। ফজর ও আসরের পর অন্তত ১০ বার পড়লেও ৪টি দাস মুক্ত করার সওয়াব, ১০টি নেকি, ১০টি গুনাহ মাফ ও সুরক্ষা লাভ হয়।',
          },
        ];

        const separateThreeQuls = [
          {
            id: 'qul_ikhlas',
            titleBn: '১. সূরা আল-ইখলাস (সকাল ও সন্ধ্যায় ৩ বার)',
            ar: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ ۝ قُلْ هُوَ اللَّهُ أَحَدٌ ۝ اللَّهُ الصَّمَدُ ۝ لَمْ يَلِدْ وَلَمْ يُولَدْ ۝ وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ',
            pronBn: 'উচ্চারণ: বিসমিল্লাহির রাহমানির রাহীম। কুল হুওয়াল্লাহু আহাদ। আল্লাহুস সামাদ। লাম ইয়ালিদ ওয়ালাম ইউলাদ। ওয়ালাম ইয়াকুল্লাহু কুফুওয়ান আহাদ।',
            bn: 'অর্থ: বলুন, তিনিই আল্লাহ, এক-অদ্বিতীয়। আল্লাহ অমুখাপেক্ষী। তিনি কাউকে জন্ম দেননি এবং কারও থেকে জন্ম নেননি। আর তাঁর সমতুল্য কেউই নেই।',
            sourceBn: 'সুনান আবি দাউদ: ৫০৮২',
            benefitBn: 'সূরা আল-ইখলাস পবিত্র কুরআনের এক-তৃতীয়াংশের সমান সওয়াবের সমতুল্য; সকাল-সন্ধ্যা ৩ বার করে পড়লে তাওহীদের দৃঢ়তা ও আল্লাহর বিশেষ হেফাজত লাভ হয়।',
          },
          {
            id: 'qul_falaq',
            titleBn: '২. সূরা আল-ফালাক্ব (সকাল ও সন্ধ্যায় ৩ বার)',
            ar: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ ۝ قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ ۝ مِن شَرِّ مَا خَلَقَ ۝ وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ ۝ وَمِن شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ ۝ وَمِن شَرِّ حَاسِدٍ إِذَا حَسَدَ',
            pronBn: 'উচ্চারণ: বিসমিল্লাহির রাহমানির রাহীম। কুল আউযু বিরাব্বিল ফালাক্ব। মিন শাররি মা খালাক্ব। ওয়ামিন শাররি গাসিক্বিন ইযা ওয়াক্বাব। ওয়ামিন শাররিন নাফফাসাতি ফিল উক্বাদ। ওয়ামিন শাররি হাসিদিন ইযা হাসাদ।',
            bn: 'অর্থ: বলুন, আমি আশ্রয় চাই ঊষার প্রতিপালকের নিকট— তাঁর সৃষ্ট সকল কিছুর অনিষ্ট থেকে, রাতের অন্ধকারের অনিষ্ট থেকে যখন তা গভীর হয়, গিরায় ফুঁ দানকারী জাদুকরদের অনিষ্ট থেকে এবং হিংসুকের অনিষ্ট থেকে যখন সে হিংসা করে।',
            sourceBn: 'সুনান আবি দাউদ: ৫০৮২',
            benefitBn: 'সকাল ও সন্ধ্যায় ৩ বার সূরা আল-ফালাক্ব পাঠ করলে জাদু-টোনা, হিংসা, বদনজর ও রাতের সকল গোপন অনিষ্ট থেকে পূর্ণ নিরাপত্তা মেলে।',
          },
          {
            id: 'qul_nas',
            titleBn: '৩. সূরা আন-নাস (সকাল ও সন্ধ্যায় ৩ বার)',
            ar: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ ۝ قُلْ أَعُوذُ بِرَبِّ النَّاسِ ۝ مَلِكِ النَّاسِ ۝ إِلَٰهِ النَّاسِ ۝ مِن شَرِّ الْوَسْوَاسِ الْخَنَّاسِ ۝ الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ ۝ مِنَ الْجِنَّةِ وَالنَّاسِ',
            pronBn: 'উচ্চারণ: বিসমিল্লাহির রাহমানির রাহীম। কুল আউযু বিরাব্বিন নাস। মালিকিন নাস। ইলাহিন নাস। মিন শাররিল ওয়াসওয়াসিল খান্নাস। আল্লাযী ইউওয়াসউইসু ফী সুদূরিন নাস। মিনাল জিন্নাতি ওয়ান্নাস।',
            bn: 'অর্থ: বলুন, আমি আশ্রয় চাই মানুষের প্রতিপালকের, মানুষের অধিপতির, মানুষের প্রকৃত উপাস্যের নিকট— আত্মগোপনকারী কুমন্ত্রণাদাতার অনিষ্ট থেকে, যে মানুষের অন্তরে কুমন্ত্রণা দেয়— জ্বিনদের মধ্য থেকে এবং মানুষের মধ্য থেকে।',
            sourceBn: 'সুনান আবি দাউদ: ৫০৮২',
            benefitBn: 'শয়তানের কুমন্ত্রণা, অশান্তি, ভয়ভীতি এবং জ্বিন ও মানুষের কু-প্রভাব থেকে হৃদয়কে নিরাপদ রাখতে সকাল-সন্ধ্যা ৩ বার করে পাঠ অতুলনীয়।',
          },
        ];

        return (
          <div
            className={`rounded-2xl text-white p-3.5 shadow-xs border space-y-2.5 ${
              isEveningWindow
                ? 'bg-gradient-to-r from-[#21409A] via-[#1B3582] to-[#10235A] border-[#E9B7C3]/30'
                : 'bg-gradient-to-r from-[#0F5F62] via-[#0C4C4F] to-[#083B40] border-[#B9E2DD]/30'
            }`}
          >
            <div className="flex items-start sm:items-center justify-between gap-2.5">
              <div className="min-w-0 flex-1 space-y-1">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 text-[#B9E2DD] text-[10px] font-bold">
                  {isEveningWindow ? <Moon className="w-3 h-3" /> : isMorningWindow ? <Sunrise className="w-3 h-3" /> : <Sparkles className="w-3 h-3" />}
                  <span>{language === 'bn' ? badgeBn : badgeEn}</span>
                </span>
                <h4 className="text-xs sm:text-sm font-bold text-white">
                  {language === 'bn' ? titleBn : titleEn}
                </h4>
                <p className="text-[11px] text-white/85 leading-snug">
                  {language === 'bn' ? descBn : descEn}
                </p>
              </div>

              <div className="flex flex-col gap-1.5 shrink-0">
                {showThreeQulsGuide && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(12);
                      setShowMorningEveningQuls((p) => !p);
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-[10.5px] font-bold transition-colors cursor-pointer flex items-center justify-center gap-1 border border-white/20"
                  >
                    <span>
                      {showMorningEveningQuls
                        ? language === 'bn' ? 'বন্ধ করুন' : 'Hide'
                        : language === 'bn' ? 'দোয়া পড়ুন' : 'Read Duas'}
                    </span>
                    <ChevronDown className={`w-3 h-3 transition-transform ${showMorningEveningQuls ? 'rotate-180' : ''}`} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(15);
                    onNavigate(targetTab, targetExtra);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white text-[#083B40] hover:bg-[#E6F3F2] text-[10.5px] font-black shadow-xs transition-transform active:scale-95 cursor-pointer flex items-center justify-center gap-1"
                >
                  <span>{language === 'bn' ? ctaBn : ctaEn}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Inline Morning & Evening Masnoon Adhkar + Separate 3 Quls with Bengali Benefit Dropdowns */}
            {showThreeQulsGuide && showMorningEveningQuls && (
              <div className="pt-2.5 border-t border-white/15 space-y-2.5 text-xs">
                <div className="text-[11px] font-bold text-[#B9E2DD]">
                  {language === 'bn'
                    ? (isMorningWindow ? 'সকালের বিশেষ মাসনূন আজকার ও দোয়া' : 'সন্ধ্যার বিশেষ মাসনূন আজকার ও দোয়া')
                    : 'Daily Morning & Evening Protective Duas'}
                </div>

                {morningEveningCoreDuas.map((d) => {
                  const isOpen = !!expandedHomeBenefits[d.id];
                  return (
                    <div key={d.id} className="p-2.5 rounded-xl bg-black/25 border border-white/15 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#B9E2DD] text-[11px]">{d.titleBn}</span>
                        <button
                          type="button"
                          onClick={() => speakArabic(d.ar)}
                          className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
                          title="শুনুন"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="font-uthmani text-base leading-loose text-right text-white" dir="rtl">
                        {normalizeQuranArabic(d.ar)}
                      </p>
                      <p className="text-[10.5px] text-[#B9E2DD]/95 italic leading-snug">{d.pronBn}</p>
                      <p className="text-[10.5px] text-white/90 leading-snug">{d.bn}</p>

                      <div className="pt-1 border-t border-white/10">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] text-white/70">{d.sourceBn}</span>
                          <button
                            type="button"
                            onClick={() => toggleHomeBenefit(d.id)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/15 hover:bg-white/25 text-[#B9E2DD] text-[10px] font-bold cursor-pointer transition-colors"
                          >
                            <span>পড়লে কী হয়?</span>
                            <ChevronDown className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                          </button>
                        </div>
                        {isOpen && (
                          <div className="mt-1.5 p-2 rounded-lg bg-black/30 text-[10.5px] text-white/95 leading-relaxed">
                            <strong className="text-[#B9E2DD]">ফজিলত ও উপকারিতা: </strong>
                            {d.benefitBn}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                <div className="text-[11px] font-bold text-[#B9E2DD] pt-1">
                  {language === 'bn'
                    ? 'তিন কুল (আলাদাভাবে প্রতিটি সূরা ৩ বার করে পাঠ করুন — সুনান আবি দাউদ: ৫০৮২)'
                    : 'The Three Quls (Recite each Surah separately 3 times)'}
                </div>

                {separateThreeQuls.map((qul) => {
                  const isOpen = !!expandedHomeBenefits[qul.id];
                  return (
                    <div key={qul.id} className="p-2.5 rounded-xl bg-black/25 border border-white/15 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#B9E2DD] text-[11px]">{qul.titleBn}</span>
                        <button
                          type="button"
                          onClick={() => speakArabic(qul.ar)}
                          className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
                          title="শুনুন"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="font-uthmani text-base leading-loose text-right text-white" dir="rtl">
                        {normalizeQuranArabic(qul.ar)}
                      </p>
                      <p className="text-[10.5px] text-[#B9E2DD]/95 italic leading-snug">{qul.pronBn}</p>
                      <p className="text-[10.5px] text-white/90 leading-snug">{qul.bn}</p>

                      <div className="pt-1 border-t border-white/10">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] text-white/70">{qul.sourceBn}</span>
                          <button
                            type="button"
                            onClick={() => toggleHomeBenefit(qul.id)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/15 hover:bg-white/25 text-[#B9E2DD] text-[10px] font-bold cursor-pointer transition-colors"
                          >
                            <span>পড়লে কী হয়?</span>
                            <ChevronDown className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                          </button>
                        </div>
                        {isOpen && (
                          <div className="mt-1.5 p-2 rounded-lg bg-black/30 text-[10.5px] text-white/95 leading-relaxed">
                            <strong className="text-[#B9E2DD]">ফজিলত ও উপকারিতা: </strong>
                            {qul.benefitBn}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* 3. CONTINUE QURAN READING (FOCUSED CALM DEFAULT) */}
      <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-white dark:bg-[#083B40]/40 border border-[#B9E2DD]/60 dark:border-[#0F5F62]/60 p-4 sm:p-4.5 shadow-xs hover:border-[#0F5F62]/50 transition-all">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40] text-[#0F5F62] dark:text-[#B9E2DD] flex items-center justify-center shrink-0 border border-[#B9E2DD]/50 shadow-2xs">
                <BookOpen className="w-5 h-5 stroke-[2.2]" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#0F5F62] dark:text-[#B9E2DD]">
                    {language === 'bn' ? 'সর্বশেষ পঠিত কুরআন' : 'Last Read Quran'}
                  </span>
                  {lastReadQuran && (
                    <span className="px-2 py-0.5 rounded-full bg-[#F3FAF9] dark:bg-[#083B40] text-[#0F5F62] dark:text-[#B9E2DD] text-[10px] font-bold font-mono border border-[#B9E2DD]/60">
                      {toBn(lastReadQuran.progressPercent)}% {language === 'bn' ? 'সম্পন্ন' : 'done'}
                    </span>
                  )}
                </div>
                <h4 className={`text-sm sm:text-base font-bold text-[#123234] dark:text-white truncate mt-0.5 ${language === 'bn' ? 'font-bengali' : 'font-sans'}`}>
                  {lastReadQuran
                    ? (language === 'bn'
                        ? `সূরা ${lastReadQuran.surahNameBn} • আয়াত ${toBn(lastReadQuran.ayahNumber)}`
                        : `Surah ${lastReadQuran.surahNameEn || lastReadQuran.surahNameBn} • Ayah ${lastReadQuran.ayahNumber}`)
                    : (language === 'bn' ? 'কুরআন তিলাওয়াত শুরু করুন' : 'Start Reading Quran')}
                </h4>
                <p className={`text-xs text-slate-500 dark:text-slate-300 truncate ${language === 'bn' ? 'font-bengali' : 'font-sans'}`}>
                  {lastReadQuran
                    ? (language === 'bn'
                        ? `পৃষ্ঠা ${toBn(lastReadQuran.pageNumber)} · মোট ${toBn(lastReadQuran.totalAyahs)} আয়াত`
                        : `Page ${lastReadQuran.pageNumber} · ${lastReadQuran.totalAyahs} Ayahs`)
                    : (language === 'bn' ? 'সূরা আল-ফাতিহা থেকে শুরু করুন' : 'Begin with Surah Al-Fatihah')}
                </p>
              </div>
            </div>

            <button
              onClick={() => {
                triggerHaptic(15);
                if (lastReadQuran) {
                  onNavigate('quran', { surah: lastReadQuran.surahNumber, ayah: lastReadQuran.ayahNumber });
                } else {
                  onNavigate('quran', { surah: 1, ayah: 1 });
                }
              }}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl sm:rounded-2xl bg-[#0F5F62] hover:bg-[#083B40] text-white text-xs font-bold flex items-center justify-center gap-2 transition-all active:scale-95 shadow-xs cursor-pointer shrink-0"
            >
              <span>{lastReadQuran ? (language === 'bn' ? 'পড়া চালিয়ে যান' : 'Continue Reading') : (language === 'bn' ? 'কুরআন পড়ুন' : 'Read Quran')}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Progress Bar */}
          {lastReadQuran && (
            <div className="mt-3 pt-2.5 border-t border-[#B9E2DD]/40 dark:border-[#0F5F62]/40">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-300 mb-1">
                <span>{language === 'bn' ? 'পড়ার অগ্রগতি' : 'Reading Progress'}</span>
                <span className="font-mono font-bold text-[#0F5F62] dark:text-[#B9E2DD]">
                  {toBn(lastReadQuran.ayahNumber)} / {toBn(lastReadQuran.totalAyahs)} {language === 'bn' ? 'আয়াত' : 'Ayahs'}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0F5F62] dark:bg-[#B9E2DD] transition-all duration-500"
                  style={{ width: `${Math.max(3, lastReadQuran.progressPercent)}%` }}
                />
              </div>
            </div>
          )}
        </div>

      {/* 4. PLAY DAILY RUQYAH (FOCUSED CALM DEFAULT) */}
      <DailyRuqyahCard
        language={language}
        onNavigate={onNavigate}
      />

      {/* 5. QUICK ACCESS GRID (FOCUSED CALM DEFAULT) */}
      <div className="bg-white dark:bg-[#083B40]/40 rounded-2xl p-3 sm:p-4 border border-[#B9E2DD]/60 dark:border-[#0F5F62]/60 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#083B40] dark:text-[#B9E2DD]">
              {t.quickLinks || 'দ্রুত প্রবেশ'}
            </h3>
          </div>

          <div className="grid grid-cols-4 gap-1.5 xs:gap-2 sm:gap-2.5">
            {/* 1. Quran */}
            <button
              onClick={() => {
                triggerHaptic(15);
                onNavigate('quran');
              }}
              className="flex flex-col items-center justify-center p-1.5 xs:p-2 sm:p-2.5 rounded-xl hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] transition-all duration-200 active:scale-95 text-center min-h-[66px] xs:min-h-[72px] cursor-pointer"
            >
              <div className="w-10 h-10 xs:w-11 xs:h-11 rounded-full bg-[#F3FAF9] dark:bg-[#083B40] text-[#0F5F62] dark:text-[#B9E2DD] border border-[#B9E2DD]/40 flex items-center justify-center mb-1 shadow-2xs shrink-0">
                <BookOpen className="w-4 h-4 xs:w-5 xs:h-5 stroke-[2]" />
              </div>
              <span className="text-[10px] xs:text-[11px] font-semibold text-[#123234] dark:text-slate-200 truncate w-full">
                {t.quran}
              </span>
            </button>

            {/* 2. Prayer */}
            <button
              onClick={() => {
                triggerHaptic(15);
                onNavigate('prayer');
              }}
              className="flex flex-col items-center justify-center p-1.5 xs:p-2 sm:p-2.5 rounded-xl hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] transition-all duration-200 active:scale-95 text-center min-h-[66px] xs:min-h-[72px] cursor-pointer"
            >
              <div className="w-10 h-10 xs:w-11 xs:h-11 rounded-full bg-[#F3FAF9] dark:bg-[#083B40] text-[#0F5F62] dark:text-[#B9E2DD] border border-[#B9E2DD]/40 flex items-center justify-center mb-1 shadow-2xs shrink-0">
                <Clock className="w-4 h-4 xs:w-5 xs:h-5 stroke-[2]" />
              </div>
              <span className="text-[10px] xs:text-[11px] font-semibold text-[#123234] dark:text-slate-200 truncate w-full">
                {t.prayer}
              </span>
            </button>

            {/* 3. Tasbeeh */}
            <button
              onClick={() => {
                triggerHaptic(15);
                onNavigate('tasbeeh');
              }}
              className="flex flex-col items-center justify-center p-1.5 xs:p-2 sm:p-2.5 rounded-xl hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] transition-all duration-200 active:scale-95 text-center min-h-[66px] xs:min-h-[72px] cursor-pointer"
            >
              <div className="w-10 h-10 xs:w-11 xs:h-11 rounded-full bg-[#F3FAF9] dark:bg-[#083B40] text-[#0F5F62] dark:text-[#B9E2DD] border border-[#B9E2DD]/40 flex items-center justify-center mb-1 shadow-2xs shrink-0">
                <Sparkles className="w-4 h-4 xs:w-5 xs:h-5 stroke-[2]" />
              </div>
              <span className="text-[10px] xs:text-[11px] font-semibold text-[#123234] dark:text-slate-200 truncate w-full">
                {t.tasbeeh}
              </span>
            </button>

            {/* 4. Dua */}
            <button
              onClick={() => {
                triggerHaptic(15);
                onNavigate('dua');
              }}
              className="flex flex-col items-center justify-center p-1.5 xs:p-2 sm:p-2.5 rounded-xl hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] transition-all duration-200 active:scale-95 text-center min-h-[66px] xs:min-h-[72px] cursor-pointer"
            >
              <div className="w-10 h-10 xs:w-11 xs:h-11 rounded-full bg-[#F3FAF9] dark:bg-[#083B40] text-[#0F5F62] dark:text-[#B9E2DD] border border-[#B9E2DD]/40 flex items-center justify-center mb-1 shadow-2xs shrink-0">
                <Heart className="w-4 h-4 xs:w-5 xs:h-5 stroke-[2]" />
              </div>
              <span className="text-[10px] xs:text-[11px] font-semibold text-[#123234] dark:text-slate-200 truncate w-full">
                {t.dua}
              </span>
            </button>

            {/* 5. Ruqyah */}
            <button
              onClick={() => {
                triggerHaptic(15);
                onNavigate('ruqyah');
              }}
              className="flex flex-col items-center justify-center p-1.5 xs:p-2 sm:p-2.5 rounded-xl hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] transition-all duration-200 active:scale-95 text-center min-h-[66px] xs:min-h-[72px] cursor-pointer"
            >
              <div className="w-10 h-10 xs:w-11 xs:h-11 rounded-full bg-[#F3FAF9] dark:bg-[#083B40] text-[#0F5F62] dark:text-[#B9E2DD] border border-[#B9E2DD]/40 flex items-center justify-center mb-1 shadow-2xs shrink-0">
                <Shield className="w-4 h-4 xs:w-5 xs:h-5 stroke-[2]" />
              </div>
              <span className="text-[10px] xs:text-[11px] font-semibold text-[#123234] dark:text-slate-200 truncate w-full">
                {language === 'bn' ? 'রুকইয়াহ' : 'Ruqyah'}
              </span>
            </button>

            {/* 6. Salah Guide */}
            <button
              onClick={() => {
                triggerHaptic(15);
                onNavigate('salahGuide');
              }}
              className="flex flex-col items-center justify-center p-1.5 xs:p-2 sm:p-2.5 rounded-xl hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] transition-all duration-200 active:scale-95 text-center min-h-[66px] xs:min-h-[72px] cursor-pointer"
            >
              <div className="w-10 h-10 xs:w-11 xs:h-11 rounded-full bg-[#F3FAF9] dark:bg-[#083B40] text-[#0F5F62] dark:text-[#B9E2DD] border border-[#B9E2DD]/40 flex items-center justify-center mb-1 shadow-2xs shrink-0">
                <BookmarkCheck className="w-4 h-4 xs:w-5 xs:h-5 stroke-[2]" />
              </div>
              <span className="text-[10px] xs:text-[11px] font-semibold text-[#123234] dark:text-slate-200 truncate w-full">
                {t.salahGuide}
              </span>
            </button>

            {/* 7. Qibla */}
            <button
              onClick={() => {
                triggerHaptic(15);
                onNavigate('qibla');
              }}
              className="flex flex-col items-center justify-center p-1.5 xs:p-2 sm:p-2.5 rounded-xl hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] transition-all duration-200 active:scale-95 text-center min-h-[66px] xs:min-h-[72px] cursor-pointer"
            >
              <div className="w-10 h-10 xs:w-11 xs:h-11 rounded-full bg-[#F3FAF9] dark:bg-[#083B40] text-[#0F5F62] dark:text-[#B9E2DD] border border-[#B9E2DD]/40 flex items-center justify-center mb-1 shadow-2xs shrink-0">
                <Compass className="w-4 h-4 xs:w-5 xs:h-5 stroke-[2]" />
              </div>
              <span className="text-[10px] xs:text-[11px] font-semibold text-[#123234] dark:text-slate-200 truncate w-full">
                {t.qibla}
              </span>
            </button>

            {/* 8. Hadith or Period Tracker */}
            {gender === 'female' ? (
              <button
                onClick={() => {
                  triggerHaptic(15);
                  onNavigate('tracker');
                }}
                className="flex flex-col items-center justify-center p-1.5 xs:p-2 sm:p-2.5 rounded-xl hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] transition-all duration-200 active:scale-95 text-center min-h-[66px] xs:min-h-[72px] cursor-pointer"
              >
                <div className="w-10 h-10 xs:w-11 xs:h-11 rounded-full bg-[#F3FAF9] dark:bg-[#083B40] text-[#0F5F62] dark:text-[#B9E2DD] border border-[#B9E2DD]/40 flex items-center justify-center mb-1 shadow-2xs shrink-0">
                  <Heart className="w-4 h-4 xs:w-5 xs:h-5 fill-current text-[#0F5F62] dark:text-[#B9E2DD]" />
                </div>
                <span className="text-[10px] xs:text-[11px] font-semibold text-[#123234] dark:text-slate-200 truncate w-full">
                  {language === 'bn' ? 'পবিত্রতা ও তাহরাত' : 'Period Tracker'}
                </span>
              </button>
            ) : (
              <button
                onClick={() => {
                  triggerHaptic(15);
                  onNavigate('hadith');
                }}
                className="flex flex-col items-center justify-center p-1.5 xs:p-2 sm:p-2.5 rounded-xl hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] transition-all duration-200 active:scale-95 text-center min-h-[66px] xs:min-h-[72px] cursor-pointer"
              >
                <div className="w-10 h-10 xs:w-11 xs:h-11 rounded-full bg-[#F3FAF9] dark:bg-[#083B40] text-[#0F5F62] dark:text-[#B9E2DD] border border-[#B9E2DD]/40 flex items-center justify-center mb-1 shadow-2xs shrink-0">
                  <BookOpen className="w-4 h-4 xs:w-5 xs:h-5 stroke-[2]" />
                </div>
                <span className="text-[10px] xs:text-[11px] font-semibold text-[#123234] dark:text-slate-200 truncate w-full">
                  {language === 'bn' ? 'সহিহ হাদিস' : 'Hadith'}
                </span>
              </button>
            )}
          </div>

          {/* Islamic Utility Tools Strip: Zakat Calculator & Hijri Calendar */}
          <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#B9E2DD]/40 dark:border-[#0F5F62]/40">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(15);
                onNavigate('zakat');
              }}
              className="p-2.5 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] hover:bg-[#E6F3F2] dark:hover:bg-[#0C454B] border border-[#B9E2DD]/60 dark:border-[#13545A] flex items-center gap-2.5 text-left transition-colors cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-[#0F5F62] text-white flex items-center justify-center shrink-0">
                <Calculator className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-[#123234] dark:text-white block truncate">
                  {language === 'bn' ? 'যাকাত ও ফিতরা' : 'Zakat & Fitrah'}
                </span>
                <span className="text-[10px] text-[#5E7475] dark:text-[#B9E2DD]/80 block truncate">
                  {language === 'bn' ? 'নিসাব ও হিসাব' : '2.5% Calculator'}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(15);
                onNavigate('hijri-calendar');
              }}
              className="p-2.5 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] hover:bg-[#E6F3F2] dark:hover:bg-[#0C454B] border border-[#B9E2DD]/60 dark:border-[#13545A] flex items-center gap-2.5 text-left transition-colors cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-[#0F5F62] text-white flex items-center justify-center shrink-0">
                <Calendar className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-[#123234] dark:text-white block truncate">
                  {language === 'bn' ? 'হিজরি ক্যালেন্ডার' : 'Hijri Calendar'}
                </span>
                <span className="text-[10px] text-[#5E7475] dark:text-[#B9E2DD]/80 block truncate">
                  {language === 'bn' ? 'আইয়ামে বীজ ও ঈদ' : 'Events & Months'}
                </span>
              </div>
            </button>
          </div>
        </div>

      {/* AYYAM-E-BIZ (13, 14, 15 HIJRI) MINIMAL CARD */}
      {ayyamBiz.isActive && !ayyamBizDismissed && (
        <div className="rounded-2xl bg-linear-to-r from-[#0F5F62] via-[#0D4E50] to-[#083B40] text-white p-3 shadow-xs border border-[#B9E2DD]/30 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-xl bg-[#B9E2DD]/20 text-[#B9E2DD] flex items-center justify-center shrink-0 text-xs">
                🌙
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h4 className="text-xs font-bold text-white truncate">
                    {language === 'bn' ? 'আইয়ামে বীজের সুন্নাত রোজা' : 'Ayyam-e-Biz Fasting'}
                  </h4>
                  <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold border ${
                    ayyamBiz.isFastingToday
                      ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/40 animate-pulse'
                      : 'bg-amber-500/25 text-amber-200 border-amber-400/40'
                  }`}>
                    {ayyamBiz.isFastingToday
                      ? (language === 'bn' ? `আজ ${toBn(ayyamBiz.currentFastDay || 1)}ম রোজা` : `Fast Day ${ayyamBiz.currentFastDay || 1}`)
                      : (language === 'bn' ? `আর ${toBn(ayyamBiz.daysUntilStart)} দিন বাকি` : `${ayyamBiz.daysUntilStart}d left`)}
                  </span>
                </div>
                <p className="text-[10px] text-[#B9E2DD]/90 truncate">
                  {language === 'bn'
                    ? `১৩, ১৪ ও ১৫ ${ayyamBiz.hijriMonthBn} (${ayyamBiz.dates.day13Date.getDate()}–${ayyamBiz.dates.day15Date.getDate()} তারিখ)`
                    : `13th–15th ${ayyamBiz.hijriMonthEn}`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setShowAyyamBizNiyyah((prev) => !prev);
                }}
                className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[#B9E2DD] text-[10px] font-bold transition-colors cursor-pointer"
              >
                {showAyyamBizNiyyah
                  ? (language === 'bn' ? 'সংক্ষেপ' : 'Less')
                  : (language === 'bn' ? 'নিয়ত ও তারিখ' : 'Dates')}
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setAyyamBizDismissed(true);
                }}
                className="text-[#B9E2DD]/60 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                title={language === 'bn' ? 'লুকান' : 'Dismiss'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {showAyyamBizNiyyah && (
            <div className="pt-2 border-t border-white/15 space-y-2 text-xs">
              <div className="grid grid-cols-3 gap-1 text-[10px]">
                <div className={`p-1.5 rounded-lg border text-center ${
                  ayyamBiz.hijriDay === 13 ? 'bg-[#B9E2DD]/30 border-[#B9E2DD] text-white font-bold' : 'bg-black/20 border-white/10 text-white/80'
                }`}>
                  <span className="block text-[#B9E2DD]">১ম (১৩ হিজরি)</span>
                  <span className="block font-semibold">{ayyamBiz.dates.day13Bn.split(',')[1] || ayyamBiz.dates.day13Bn}</span>
                </div>
                <div className={`p-1.5 rounded-lg border text-center ${
                  ayyamBiz.hijriDay === 14 ? 'bg-[#B9E2DD]/30 border-[#B9E2DD] text-white font-bold' : 'bg-black/20 border-white/10 text-white/80'
                }`}>
                  <span className="block text-[#B9E2DD]">২য় (১৪ হিজরি)</span>
                  <span className="block font-semibold">{ayyamBiz.dates.day14Bn.split(',')[1] || ayyamBiz.dates.day14Bn}</span>
                </div>
                <div className={`p-1.5 rounded-lg border text-center ${
                  ayyamBiz.hijriDay === 15 ? 'bg-[#B9E2DD]/30 border-[#B9E2DD] text-white font-bold' : 'bg-black/20 border-white/10 text-white/80'
                }`}>
                  <span className="block text-[#B9E2DD]">৩য় (১৫ হিজরি)</span>
                  <span className="block font-semibold">{ayyamBiz.dates.day15Bn.split(',')[1] || ayyamBiz.dates.day15Bn}</span>
                </div>
              </div>
              <div className="p-2 rounded-xl bg-black/30 border border-white/10 space-y-1 text-[11px]">
                <p className="font-uthmani text-sm text-right text-white font-bold" dir="rtl">
                  {normalizeQuranArabic(ayyamBiz.niyyahAr)}
                </p>
                <p className="text-[#B9E2DD] font-bengali text-[10px] leading-tight">
                  {ayyamBiz.niyyahBn}
                </p>
                <p className="text-white/80 text-[10px] pt-1 border-t border-white/10 italic">
                  "{ayyamBiz.hadithBn}" — <span className="text-[#B9E2DD] not-italic">{ayyamBiz.hadithSourceBn}</span>
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* GENTLE PERIOD REMINDER BANNER (PRIVATE & SENSITIVE) */}
      {gender === 'female' && periodStatus && (periodStatus.isApproaching || periodStatus.isActive) && !periodBannerDismissed && (
        <div className="rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/40 border border-[#B9E2DD] dark:border-[#0F5F62] p-3.5 shadow-xs space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#0F5F62]/10 text-[#0F5F62] dark:text-[#B9E2DD] flex items-center justify-center shrink-0">
                <Heart className="w-4.5 h-4.5 fill-current text-[#0F5F62] dark:text-[#B9E2DD]" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-[#123234] dark:text-white">
                  {language === 'bn'
                    ? (periodStatus.isActive ? 'পবিত্রতা ও তাহরাত সতর্কতা (মাসিক চলমান)' : 'আসন্ন পিরিয়ডের রিমাইন্ডার')
                    : (periodStatus.isActive ? 'Taharah & Health Notice' : 'Upcoming Period Reminder')}
                </h4>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  {periodStatus.isActive
                    ? (language === 'bn' ? 'আপনার মাসিক চক্র চলমান। শারীরিক যত্ন ও বিশ্রাম বজায় রাখুন।' : 'Monthly cycle is active. Prioritize rest.')
                    : (language === 'bn' ? `সম্ভাব্য তারিখ: ${periodStatus.nextDateFormatted}` : `Expected: ${periodStatus.nextDateFormatted}`)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                setPeriodBannerDismissed(true);
              }}
              className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* DAILY AYAH WIDGET */}
      <DailyAyahWidget
              language={language}
              onNavigate={onNavigate}
              toBn={toBn}
            />

            {/* DAILY SAHIH HADITH WIDGET */}
            <DailyHadithWidget
              language={language}
              onNavigate={onNavigate}
              toBn={toBn}
            />

            {/* JUMU'AH SPECIAL AMALS (IF THURSDAY EVENING / FRIDAY) */}
            {showJumuahWidget && (
              <div className="rounded-2xl bg-white dark:bg-[#083B40]/40 border border-[#B9E2DD]/60 dark:border-[#0F5F62]/60 border-t-4 border-t-[#0F5F62] p-4 shadow-xs space-y-3 transition-all">
                <div className="flex items-start justify-between gap-2 border-b border-[#B9E2DD]/40 pb-2.5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] text-[#0F5F62] dark:text-[#B9E2DD] flex items-center justify-center font-bold text-lg shrink-0">
                      {isThursdayPostMaghrib ? '🌙' : '🕌'}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#123234] dark:text-white leading-tight">
                        {isThursdayPostMaghrib
                          ? (language === 'bn' ? 'পবিত্র জুমু\'আর রাত (মাগরিব পরবর্তী আমল)' : 'Blessed Jumuah Night')
                          : (language === 'bn' ? 'পবিত্র জুমু\'আ মুবারক — বিশেষ আমল' : 'Blessed Jumuah Mubarak')}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-300">
                        {language === 'bn' ? 'সুন্নাহ সম্মত আমল ও অফুরন্ত সওয়াব' : 'Authentic Sunnah deeds & rewards'}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      triggerHaptic(15);
                      setIsJumuahCardExpanded(!isJumuahCardExpanded);
                    }}
                    className="text-xs text-[#0F5F62] dark:text-[#B9E2DD] flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F3FAF9] dark:bg-[#083B40] font-bold shrink-0 cursor-pointer"
                  >
                    <span>{isJumuahCardExpanded ? (language === 'bn' ? 'সংক্ষেপ' : 'Collapse') : (language === 'bn' ? 'আমল' : 'Deeds')}</span>
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isJumuahCardExpanded ? 'rotate-180' : ''}`} />
                  </button>
                </div>

                {/* Quick Surah Kahf Action */}
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#B9E2DD]/50">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD]" />
                    <span className="text-xs font-bold text-[#123234] dark:text-white">
                      {language === 'bn' ? 'সূরা আল-কাহফ তিলাওয়াত' : 'Recitation of Surah Al-Kahf'}
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      triggerHaptic(15);
                      onNavigate('quran', 18);
                    }}
                    className="px-3 py-1 rounded-lg bg-[#0F5F62] hover:bg-[#083B40] text-white text-xs font-bold transition-all cursor-pointer"
                  >
                    {language === 'bn' ? 'পড়ুন' : 'Read'}
                  </button>
                </div>

                {/* Expanded Amals */}
                {isJumuahCardExpanded && (
                  <div className="space-y-2 pt-1">
                    {jumuahAmalsList.map((amal, index) => (
                      <div key={amal.id} className="p-2.5 rounded-xl border bg-white dark:bg-[#083B40]/60 border-[#B9E2DD]/40 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#123234] dark:text-white">
                            {language === 'bn' ? `${toBn(index + 1)}. ${amal.title}` : `${index + 1}. ${amal.titleEn}`}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#0F5F62] dark:text-[#B9E2DD]">
                          {language === 'bn' ? amal.reward : amal.rewardEn}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

      {/* ACTIVE NAFL PRAYER BANNER (Only when running) */}
      {runningNafl && (
        <NaflHeroCard
          runningNafl={runningNafl}
          language={language}
          onNavigate={onNavigate}
        />
      )}
    </div>
  );
};
