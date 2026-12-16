import { DAILY_AYAHS_LIST, DailyAyahItem } from '../data/dailyAyahData';
import { HADITHS_LIST } from '../data/hadithData';
import { AppLanguage, HadithItem } from '../types';
import {
  getNotificationPermission,
  isInEmbeddedFrame,
  isNotificationSupported,
  requestNotificationPermission,
  showSystemNotification,
} from './prayerNotifications';
import { toBn } from './prayerTimes';

export interface DailyReminderSettings {
  enabled: boolean;
  dailyAyahEnabled: boolean;
  dailyHadithEnabled: boolean;
  dailyIstighfarEnabled: boolean;
  ayahTime: string; // HH:mm (24h), e.g., "08:00"
  hadithTime: string; // HH:mm (24h), e.g., "19:30"
  istighfarTime: string; // HH:mm (24h), e.g., "16:30"
  vibrateEnabled: boolean;
}

export const STORAGE_KEY_DAILY_REMINDER_SETTINGS = 'noor_daily_reminder_settings_v1';
export const STORAGE_KEY_DAILY_REMINDER_SENT_LOG = 'noor_daily_reminder_sent_log_v1';
export const STORAGE_KEY_NOTIFICATION_PROMPT_STATE = 'noor_notification_prompt_state_v1';

export const DEFAULT_DAILY_REMINDER_SETTINGS: DailyReminderSettings = {
  enabled: true,
  dailyAyahEnabled: true,
  dailyHadithEnabled: true,
  dailyIstighfarEnabled: true,
  ayahTime: '08:00',
  hadithTime: '19:30',
  istighfarTime: '16:30',
  vibrateEnabled: true,
};

/**
 * Additional verified concise Sahih Hadiths tailored for crisp mobile notification popups
 */
const CONCISE_DAILY_HADITHS: Array<{
  id: string;
  translationBn: string;
  translationEn: string;
  sourceBn: string;
  sourceEn: string;
}> = [
  {
    id: 'short_hadith_smile',
    translationBn: 'তোমার ভাইয়ের দিকে হাসিমুখে তাকানোও একটি সদকা।',
    translationEn: 'Smiling in the face of your brother is charity.',
    sourceBn: 'জামে আত-তিরমিজি: ১৯৫৬ (সহিহ)',
    sourceEn: 'Jami` at-Tirmidhi: 1956 (Sahih)',
  },
  {
    id: 'short_hadith_good_word',
    translationBn: 'উত্তম ও সুন্দর কথা বলাও একটি সদকা।',
    translationEn: 'A good word is charity.',
    sourceBn: 'সহিহ বুখারি: ২৯৮৯, সহিহ মুসলিম: ১০০৯',
    sourceEn: 'Sahih al-Bukhari: 2989, Muslim: 1009',
  },
  {
    id: 'short_hadith_cleanliness',
    translationBn: 'পবিত্রতা হলো ঈমানের অর্ধেক।',
    translationEn: 'Purity (cleanliness) is half of faith.',
    sourceBn: 'সহিহ মুসলিম: ২২৩',
    sourceEn: 'Sahih Muslim: 223',
  },
  {
    id: 'short_hadith_quran_best',
    translationBn: 'তোমাদের মধ্যে সর্বোত্তম সেই ব্যক্তি, যে নিজে কুরআন শেখে এবং অন্যকে শেখায়।',
    translationEn: 'The best among you are those who learn the Quran and teach it.',
    sourceBn: 'সহিহ বুখারি: ৫০২৭',
    sourceEn: 'Sahih al-Bukhari: 5027',
  },
  {
    id: 'short_hadith_mercy',
    translationBn: 'যে মানুষের প্রতি দয়া করে না, আল্লাহও তার প্রতি দয়া করেন না।',
    translationEn: 'He who does not show mercy to people will not be shown mercy by Allah.',
    sourceBn: 'সহিহ বুখারি: ৭৩৭৬, সহিহ মুসলিম: ২৩১৯',
    sourceEn: 'Sahih al-Bukhari: 7376, Muslim: 2319',
  },
  {
    id: 'short_hadith_dua_essence',
    translationBn: 'দোয়াই হলো ইবাদতের মূল ও সারবস্তু।',
    translationEn: 'Supplication (Dua) is the essence of worship.',
    sourceBn: 'জামে আত-তিরমিজি: ৩৩৭২ (সহিহ)',
    sourceEn: 'Jami` at-Tirmidhi: 3372 (Sahih)',
  },
  {
    id: 'short_hadith_ease',
    translationBn: 'সহজ করো, কঠিন করো না; সুসংবাদ দাও, ঘৃণা ছড়িও না।',
    translationEn: 'Make things easy and do not make them difficult; give glad tidings.',
    sourceBn: 'সহিহ বুখারি: ৬৯, সহিহ মুসলিম: ১৭৩৪',
    sourceEn: 'Sahih al-Bukhari: 69, Muslim: 1734',
  },
  {
    id: 'short_hadith_istighfar',
    translationBn: 'যে নিয়মিত ইস্তিগফার করে, আল্লাহ তার প্রতিটি সংকট থেকে মুক্তির পথ বের করে দেন।',
    translationEn: 'Whoever persists in seeking forgiveness, Allah will make a way out of every distress.',
    sourceBn: 'সুনান আবু দাউদ: ১৫১৮',
    sourceEn: 'Sunan Abi Dawud: 1518',
  },
  {
    id: 'short_hadith_anger',
    translationBn: 'প্রকৃত শক্তিশালী সে নয় যে কুস্তিতে জেতে; বরং শক্তিশালী হলো যে রাগের সময় নিজেকে নিয়ন্ত্রণ করে।',
    translationEn: 'The strong person is the one who controls himself when he is angry.',
    sourceBn: 'সহিহ বুখারি: ৬১১৪, সহিহ মুসলিম: ২৬০৯',
    sourceEn: 'Sahih al-Bukhari: 6114, Muslim: 2609',
  },
  {
    id: 'short_hadith_dhikr_light',
    translationBn: 'দুটি বাক্য উচ্চারণে সহজ, মিজানের পাল্লায় ভারী ও আল্লাহর কাছে প্রিয়: সুবহানাল্লাহি ওয়া বিহামদিহি, সুবহানাল্লাহিল আজিম।',
    translationEn: 'Two words light on the tongue, heavy on the scale: SubhanAllahi wa bihamdihi, SubhanAllahil-Azim.',
    sourceBn: 'সহিহ বুখারি: ৬৪০৬, সহিহ মুসলিম: ২৬৯৪',
    sourceEn: 'Sahih al-Bukhari: 6406, Muslim: 2694',
  },
];

function getTodayDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDayOfYear(date: Date = new Date()): number {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date.getTime() - start.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

export function getDailyReminderSettings(): DailyReminderSettings {
  if (typeof window === 'undefined') return DEFAULT_DAILY_REMINDER_SETTINGS;
  try {
    const saved = localStorage.getItem(STORAGE_KEY_DAILY_REMINDER_SETTINGS);
    if (saved) {
      return {
        ...DEFAULT_DAILY_REMINDER_SETTINGS,
        ...JSON.parse(saved),
      };
    }
  } catch {
    // ignore
  }
  return DEFAULT_DAILY_REMINDER_SETTINGS;
}

export function saveDailyReminderSettings(settings: DailyReminderSettings): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY_DAILY_REMINDER_SETTINGS, JSON.stringify(settings));
    window.dispatchEvent(new CustomEvent('daily_reminder_settings_updated', { detail: settings }));
  } catch {
    // ignore
  }
}

export function updateDailyReminderSettings(
  partial: Partial<DailyReminderSettings>
): DailyReminderSettings {
  const current = getDailyReminderSettings();
  const updated: DailyReminderSettings = {
    ...current,
    ...partial,
  };
  saveDailyReminderSettings(updated);
  return updated;
}

export function getTodaysEssentialAyah(date: Date = new Date(), offset = 0): DailyAyahItem {
  const index = (getDayOfYear(date) + offset) % DAILY_AYAHS_LIST.length;
  return DAILY_AYAHS_LIST[index];
}

export function getTodaysShortHadith(date: Date = new Date(), offset = 0): {
  id: string;
  translationBn: string;
  translationEn: string;
  sourceBn: string;
  sourceEn: string;
} {
  const combined = [
    ...CONCISE_DAILY_HADITHS,
    ...HADITHS_LIST.map((h: HadithItem) => ({
      id: h.id,
      translationBn: h.translationBn,
      translationEn: h.translationEn || h.translationBn,
      sourceBn: h.sourceBn,
      sourceEn: h.source || h.sourceBn,
    })),
  ];
  const index = (getDayOfYear(date) + offset) % combined.length;
  return combined[index];
}

/**
 * Check if we should display the friendly permission prompt to the user
 */
export function shouldShowNotificationPermissionPrompt(): boolean {
  if (typeof window === 'undefined') return false;
  if (!isNotificationSupported()) return false;
  const perm = getNotificationPermission();
  if (perm !== 'default') return false;

  try {
    const raw = localStorage.getItem(STORAGE_KEY_NOTIFICATION_PROMPT_STATE);
    if (raw) {
      const parsed = JSON.parse(raw) as { dismissedDate?: string; permanentlyDismissed?: boolean };
      if (parsed.permanentlyDismissed) return false;
      if (parsed.dismissedDate === getTodayDateString()) return false;
    }
  } catch {
    // ignore
  }
  return true;
}

export function dismissNotificationPermissionPrompt(permanent = false): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      STORAGE_KEY_NOTIFICATION_PROMPT_STATE,
      JSON.stringify({
        dismissedDate: getTodayDateString(),
        permanentlyDismissed: permanent,
      })
    );
  } catch {
    // ignore
  }
}

/**
 * Send Daily Essential Ayah Notification
 */
export async function sendDailyAyahNotification(
  language: AppLanguage = 'bn',
  isTest = false,
  offset = 0
): Promise<boolean> {
  const settings = getDailyReminderSettings();
  const ayah = getTodaysEssentialAyah(new Date(), offset);
  const todayStr = getTodayDateString();

  const title =
    language === 'bn'
      ? `📖 আজকের দরকারি আয়াত · সূরা ${ayah.surahNameBn} (${toBn(ayah.surahNumber)}:${toBn(ayah.ayahNumber)})`
      : `📖 Daily Essential Ayah · ${ayah.surahNameEn} (${ayah.surahNumber}:${ayah.ayahNumber})`;

  const body =
    language === 'bn'
      ? `"${ayah.translationBn}"${ayah.themeBn ? ` — (${ayah.themeBn})` : ''}`
      : `"${ayah.translationEn}"${ayah.themeEn ? ` — (${ayah.themeEn})` : ''}`;

  return showSystemNotification(title, {
    body,
    tag: isTest ? `test-daily-ayah-${Date.now()}` : `daily-ayah-${todayStr}`,
    playTone: false,
    allowInAppFallback: isTest,
    vibratePattern: settings.vibrateEnabled ? [120, 60, 120] : undefined,
    data: {
      url: `/?tab=quran&surah=${ayah.surahNumber}&ayah=${ayah.ayahNumber}`,
      tab: 'quran',
      surah: ayah.surahNumber,
      ayah: ayah.ayahNumber,
      timestamp: Date.now(),
    },
  });
}

/**
 * Send Daily Short Hadith Notification
 */
export async function sendDailyHadithNotification(
  language: AppLanguage = 'bn',
  isTest = false,
  offset = 0
): Promise<boolean> {
  const settings = getDailyReminderSettings();
  const hadith = getTodaysShortHadith(new Date(), offset);
  const todayStr = getTodayDateString();

  const title =
    language === 'bn'
      ? `📜 আজকের ছোট্ট হাদিস · ${hadith.sourceBn}`
      : `📜 Daily Short Hadith · ${hadith.sourceEn}`;

  const body =
    language === 'bn' ? `"${hadith.translationBn}"` : `"${hadith.translationEn}"`;

  return showSystemNotification(title, {
    body,
    tag: isTest ? `test-daily-hadith-${Date.now()}` : `daily-hadith-${todayStr}`,
    playTone: false,
    allowInAppFallback: isTest,
    vibratePattern: settings.vibrateEnabled ? [120, 60, 120] : undefined,
    data: {
      url: `/?tab=hadith`,
      tab: 'hadith',
      hadithId: hadith.id,
      timestamp: Date.now(),
    },
  });
}

/**
 * Send Daily Astaghfirullah Reminder Notification
 */
export async function sendDailyAstaghfirullahNotification(
  language: AppLanguage = 'bn',
  isTest = false
): Promise<boolean> {
  const settings = getDailyReminderSettings();
  const todayStr = getTodayDateString();

  const title =
    language === 'bn'
      ? '🤲 দৈনিক ইস্তিগফার: আস্তাগফিরুল্লাহ পাঠ করুন'
      : '🤲 Daily Istighfar Reminder: Astaghfirullah';

  const body =
    language === 'bn'
      ? 'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ — নিয়মিত আস্তাগফিরুল্লাহ পড়লে আল্লাহ সকল দুশ্চিন্তা দূর করেন ও রিজিকে বরকত দান করেন (আবু দাউদ: ১৫১৮)।'
      : 'Astaghfirullah al-Azim — Seek forgiveness abundantly; Allah grants a way out of every hardship and expands sustenance.';

  return showSystemNotification(title, {
    body,
    tag: isTest ? `test-daily-istighfar-${Date.now()}` : `daily-istighfar-${todayStr}`,
    playTone: false,
    allowInAppFallback: isTest,
    vibratePattern: settings.vibrateEnabled ? [140, 70, 140] : undefined,
    data: {
      url: `/?tab=tasbeeh`,
      tab: 'tasbeeh',
      timestamp: Date.now(),
    },
  });
}

/**
 * Request notification permission via user interaction and immediately send today's Ayah, Hadith & Astaghfirullah popups
 */
export async function enableDailyNotificationsWithWelcome(language: AppLanguage = 'bn'): Promise<{
  granted: boolean;
  permission: NotificationPermission | 'unsupported';
  sentCount: number;
}> {
  const res = await requestNotificationPermission();
  if (!res.granted) {
    return { granted: false, permission: res.permission, sentCount: 0 };
  }

  // Ensure daily reminder settings are active
  updateDailyReminderSettings({
    enabled: true,
    dailyAyahEnabled: true,
    dailyHadithEnabled: true,
    dailyIstighfarEnabled: true,
  });

  const todayStr = getTodayDateString();
  let sentCount = 0;

  const ayahSent = await sendDailyAyahNotification(language, false);
  if (ayahSent) sentCount++;

  // Brief gap so notifications appear cleanly stacked on Android/iOS
  await new Promise((resolve) => setTimeout(resolve, 550));
  const hadithSent = await sendDailyHadithNotification(language, false);
  if (hadithSent) sentCount++;

  await new Promise((resolve) => setTimeout(resolve, 550));
  const istighfarSent = await sendDailyAstaghfirullahNotification(language, false);
  if (istighfarSent) sentCount++;

  // Record that today's welcome notifications have been delivered
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DAILY_REMINDER_SENT_LOG);
    const log = raw ? JSON.parse(raw) : {};
    if (ayahSent) log.ayah = todayStr;
    if (hadithSent) log.hadith = todayStr;
    if (istighfarSent) log.istighfar = todayStr;
    localStorage.setItem(STORAGE_KEY_DAILY_REMINDER_SENT_LOG, JSON.stringify(log));
  } catch {
    // ignore
  }

  return { granted: true, permission: res.permission, sentCount };
}

/**
 * Send immediate test notifications for Daily Ayah, Short Hadith & Astaghfirullah
 */
export async function sendTestDailyInspirationNotifications(language: AppLanguage = 'bn'): Promise<{
  success: boolean;
  inAppOnly?: boolean;
  message: string;
}> {
  let perm = getNotificationPermission();
  let blockedByFrame = false;

  if (perm !== 'granted' && perm !== 'unsupported') {
    const req = await requestNotificationPermission();
    perm = req.permission;
    blockedByFrame = Boolean(req.blockedByFrame);
  }

  if (perm !== 'granted') {
    await sendDailyAyahNotification(language, true);
    return {
      success: false,
      inAppOnly: true,
      message:
        blockedByFrame || isInEmbeddedFrame()
          ? language === 'bn'
            ? 'অ্যাপের ভেতরে আয়াত পপ-আপ দেখানো হয়েছে। ফোনের সিস্টেম নোটিফিকেশনে পেতে "সরাসরি ব্রাউজারে খুলুন" ব্যবহার করুন।'
            : 'In-app Ayah popup shown. Open directly in browser tab for phone system notifications.'
          : language === 'bn'
          ? 'অ্যাপের ভেতরে পপ-আপ দেখানো হয়েছে। ফোনের নোটিফিকেশন পেতে ব্রাউজার সেটিংস থেকে Allow করুন।'
          : 'In-app popup shown. Please allow Notifications in browser settings for phone alerts.',
    };
  }

  const ayahOk = await sendDailyAyahNotification(language, true);
  await new Promise((resolve) => setTimeout(resolve, 500));
  const hadithOk = await sendDailyHadithNotification(language, true);
  await new Promise((resolve) => setTimeout(resolve, 500));
  const istighfarOk = await sendDailyAstaghfirullahNotification(language, true);

  const ok = ayahOk || hadithOk || istighfarOk;
  return {
    success: ok,
    message: ok
      ? language === 'bn'
        ? 'আপনার ফোনের পপ-আপে আয়াত, হাদিস ও ইস্তিগফার রিমাইন্ডার পাঠানো হয়েছে!'
        : "Today's essential Ayah, short Hadith and Astaghfirullah popups sent!"
      : language === 'bn'
      ? 'নোটিফিকেশন পাঠানো সম্ভব হয়নি।'
      : 'Could not deliver popup notifications.',
  };
}

/**
 * Check if Daily Ayah, Daily Short Hadith, or Daily Astaghfirullah is due now and trigger notification
 */
export function checkAndTriggerDailyInspirationNotifications(language: AppLanguage = 'bn'): void {
  if (typeof window === 'undefined') return;
  if (!isNotificationSupported() || getNotificationPermission() !== 'granted') return;

  const settings = getDailyReminderSettings();
  if (!settings.enabled) return;

  const now = new Date();
  const todayStr = getTodayDateString(now);

  let sentLog: { ayah?: string; hadith?: string; istighfar?: string } = {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DAILY_REMINDER_SENT_LOG);
    if (raw) sentLog = JSON.parse(raw);
  } catch {
    // ignore
  }

  const isTimeDue = (timeHHMM: string): boolean => {
    const [hStr, mStr] = (timeHHMM || '08:00').split(':');
    const targetH = parseInt(hStr, 10);
    const targetM = parseInt(mStr, 10);
    if (Number.isNaN(targetH) || Number.isNaN(targetM)) return false;
    const scheduledMs = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      targetH,
      targetM,
      0
    ).getTime();
    return now.getTime() >= scheduledMs;
  };

  if (settings.dailyAyahEnabled && sentLog.ayah !== todayStr && isTimeDue(settings.ayahTime)) {
    sentLog.ayah = todayStr;
    try {
      localStorage.setItem(STORAGE_KEY_DAILY_REMINDER_SENT_LOG, JSON.stringify(sentLog));
    } catch {
      // ignore
    }
    void sendDailyAyahNotification(language, false);
  }

  if (settings.dailyHadithEnabled && sentLog.hadith !== todayStr && isTimeDue(settings.hadithTime)) {
    sentLog.hadith = todayStr;
    try {
      localStorage.setItem(STORAGE_KEY_DAILY_REMINDER_SENT_LOG, JSON.stringify(sentLog));
    } catch {
      // ignore
    }
    setTimeout(() => {
      void sendDailyHadithNotification(language, false);
    }, 700);
  }

  if (
    settings.dailyIstighfarEnabled !== false &&
    sentLog.istighfar !== todayStr &&
    isTimeDue(settings.istighfarTime || '16:30')
  ) {
    sentLog.istighfar = todayStr;
    try {
      localStorage.setItem(STORAGE_KEY_DAILY_REMINDER_SENT_LOG, JSON.stringify(sentLog));
    } catch {
      // ignore
    }
    setTimeout(() => {
      void sendDailyAstaghfirullahNotification(language, false);
    }, 1400);
  }
}
