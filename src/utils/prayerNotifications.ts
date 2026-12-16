import { PrayerTimesData, AppLanguage } from '../types';
import { AdhanPresetId, playAdhanTone, triggerHaptic } from './audioPlayer';
import { formatPrayerTime12h, toBn } from './prayerTimes';

export interface PrayerNotificationSettings {
  enabled: boolean;
  adhanToneEnabled: boolean;
  adhanPreset: AdhanPresetId;
  vibrateEnabled: boolean;
  reminderOffsetMinutes: number; // 0, 5, 10, 15
  closingWarningMinutes: 0 | 15 | 20; // Warn before prayer time expires
  prayers: {
    fajr: boolean;
    sunrise: boolean;
    dhuhr: boolean;
    asr: boolean;
    maghrib: boolean;
    isha: boolean;
    tahajjud: boolean;
  };
}

export const STORAGE_KEY_NOTIFICATION_SETTINGS = 'noor_prayer_notifications_settings_v1';
export const STORAGE_KEY_LAST_NOTIFIED = 'noor_prayer_notifications_last_notified_v1';

export const DEFAULT_NOTIFICATION_SETTINGS: PrayerNotificationSettings = {
  enabled: true,
  adhanToneEnabled: true,
  adhanPreset: 'makkah',
  vibrateEnabled: true,
  reminderOffsetMinutes: 15,
  closingWarningMinutes: 0,
  prayers: {
    fajr: true,
    sunrise: false,
    dhuhr: true,
    asr: true,
    maghrib: true,
    isha: true,
    tahajjud: false,
  },
};

export interface AndroidNotificationBridge {
  isNotificationGranted?: () => boolean;
  hasNotificationPermission?: () => boolean;
  requestNotificationPermission?: () => boolean | Promise<boolean> | void;
  requestPostNotifications?: () => void;
  showNotification?: (title: string, body: string, tag?: string) => boolean | void;
  openNotificationSettings?: () => void;
}

function getAndroidBridge(): AndroidNotificationBridge | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AndroidNotificationBridge?: AndroidNotificationBridge;
    NoorAndroidBridge?: AndroidNotificationBridge;
    Android?: AndroidNotificationBridge;
  };
  return w.AndroidNotificationBridge || w.NoorAndroidBridge || w.Android || null;
}

export function hasNativeAndroidNotificationBridge(): boolean {
  const bridge = getAndroidBridge();
  return Boolean(
    bridge &&
      (typeof bridge.showNotification === 'function' ||
        typeof bridge.requestNotificationPermission === 'function' ||
        typeof bridge.requestPostNotifications === 'function')
  );
}

/**
 * Check browser and mobile support for Web Notifications or Native Android WebView Bridge
 */
export function isNotificationSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return 'Notification' in window || hasNativeAndroidNotificationBridge();
}

/**
 * Get current Notification permission status
 */
export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  const bridge = getAndroidBridge();
  if (bridge) {
    try {
      if (typeof bridge.isNotificationGranted === 'function') {
        return bridge.isNotificationGranted() ? 'granted' : 'default';
      }
      if (typeof bridge.hasNotificationPermission === 'function') {
        return bridge.hasNotificationPermission() ? 'granted' : 'default';
      }
    } catch {
      // fall through to Web Notification API
    }
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return hasNativeAndroidNotificationBridge() ? 'default' : 'unsupported';
  }
  return Notification.permission;
}

export function isInEmbeddedFrame(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

/**
 * Observe live permission changes from Chrome / Android site settings
 */
export function subscribeToNotificationPermissionChanges(
  onChange: (perm: NotificationPermission | 'unsupported') => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  let permStatusObj: PermissionStatus | null = null;
  const handleStatusChange = () => {
    onChange(getNotificationPermission());
  };

  if ('permissions' in navigator && typeof navigator.permissions.query === 'function') {
    navigator.permissions
      .query({ name: 'notifications' as PermissionName })
      .then((status) => {
        permStatusObj = status;
        status.addEventListener('change', handleStatusChange);
      })
      .catch(() => {});
  }

  return () => {
    if (permStatusObj) {
      permStatusObj.removeEventListener('change', handleStatusChange);
    }
  };
}

/**
 * Request notification permission from the user (supports WebView bridge, Promise, legacy callback, and mobile timeout guard)
 */
export async function requestNotificationPermission(): Promise<{
  granted: boolean;
  permission: NotificationPermission | 'unsupported';
  blockedByFrame?: boolean;
}> {
  if (!isNotificationSupported()) {
    return { granted: false, permission: 'unsupported' };
  }

  // 1. Native Android WebView bridge path (e.g., MainActivity POST_NOTIFICATIONS)
  const bridge = getAndroidBridge();
  if (bridge && (typeof bridge.requestNotificationPermission === 'function' || typeof bridge.requestPostNotifications === 'function')) {
    try {
      if (typeof bridge.requestNotificationPermission === 'function') {
        const res = await Promise.resolve(bridge.requestNotificationPermission());
        if (res === true) {
          window.dispatchEvent(new CustomEvent('prayer_notification_permission_changed', { detail: 'granted' }));
          return { granted: true, permission: 'granted' };
        }
      } else if (typeof bridge.requestPostNotifications === 'function') {
        bridge.requestPostNotifications();
      }
      await new Promise((r) => setTimeout(r, 600));
      const permAfter = getNotificationPermission();
      if (permAfter === 'granted') {
        window.dispatchEvent(new CustomEvent('prayer_notification_permission_changed', { detail: 'granted' }));
        return { granted: true, permission: 'granted' };
      }
    } catch {
      // fall through to Web Notification API
    }
  }

  if (!('Notification' in window)) {
    const perm = getNotificationPermission();
    return { granted: perm === 'granted', permission: perm };
  }

  try {
    const permission = await new Promise<NotificationPermission>((resolve) => {
      let settled = false;
      const finish = (perm: NotificationPermission) => {
        if (settled) return;
        settled = true;
        resolve(perm);
      };

      // Guard against WebViews or mobile browsers that hang indefinitely without settling
      const timeoutId = setTimeout(() => {
        finish(Notification.permission || 'default');
      }, 4500);

      try {
        const maybePromise = Notification.requestPermission((cbPerm) => {
          clearTimeout(timeoutId);
          finish(cbPerm);
        });
        if (maybePromise && typeof maybePromise.then === 'function') {
          maybePromise
            .then((p) => {
              clearTimeout(timeoutId);
              finish(p);
            })
            .catch(() => {
              clearTimeout(timeoutId);
              finish(Notification.permission || 'denied');
            });
        }
      } catch {
        clearTimeout(timeoutId);
        finish(Notification.permission || 'denied');
      }
    });

    if (permission === 'granted' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('prayer_notification_permission_changed', { detail: permission }));
    }

    return {
      granted: permission === 'granted',
      permission,
      blockedByFrame: permission !== 'granted' && isInEmbeddedFrame(),
    };
  } catch (err) {
    console.warn('Error requesting notification permission:', err);
    const curPerm = Notification.permission || 'denied';
    return {
      granted: curPerm === 'granted',
      permission: curPerm,
      blockedByFrame: curPerm !== 'granted' && isInEmbeddedFrame(),
    };
  }
}

/**
 * Load saved prayer notification settings
 */
export function getPrayerNotificationSettings(): PrayerNotificationSettings {
  if (typeof window === 'undefined') return DEFAULT_NOTIFICATION_SETTINGS;
  try {
    const saved = localStorage.getItem(STORAGE_KEY_NOTIFICATION_SETTINGS);
    if (saved) {
      const parsed = JSON.parse(saved);
      const merged: PrayerNotificationSettings = {
        ...DEFAULT_NOTIFICATION_SETTINGS,
        ...parsed,
        prayers: {
          ...DEFAULT_NOTIFICATION_SETTINGS.prayers,
          ...(parsed.prayers || {}),
        },
      };
      // One-time upgrade so users receive the requested 15-minute pre-prayer notification by default
      const migratedFlag = 'noor_prayer_offset_15m_migrated_v1';
      if (!localStorage.getItem(migratedFlag)) {
        localStorage.setItem(migratedFlag, 'true');
        if (merged.reminderOffsetMinutes === 0) {
          merged.reminderOffsetMinutes = 15;
          localStorage.setItem(STORAGE_KEY_NOTIFICATION_SETTINGS, JSON.stringify(merged));
        }
      }
      return merged;
    }
  } catch {
    // fallback
  }
  return DEFAULT_NOTIFICATION_SETTINGS;
}

/**
 * Save notification settings
 */
export function savePrayerNotificationSettings(settings: PrayerNotificationSettings): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY_NOTIFICATION_SETTINGS, JSON.stringify(settings));
    window.dispatchEvent(new CustomEvent('prayer_notification_settings_updated', { detail: settings }));
  } catch {
    // ignore
  }
}

/**
 * Update partial notification settings
 */
export function updatePrayerNotificationSettings(
  partial: Partial<PrayerNotificationSettings> | { prayers?: Partial<PrayerNotificationSettings['prayers']> }
): PrayerNotificationSettings {
  const current = getPrayerNotificationSettings();
  const updated: PrayerNotificationSettings = {
    ...current,
    ...partial,
    prayers: {
      ...current.prayers,
      ...(partial.prayers || {}),
    },
  };
  savePrayerNotificationSettings(updated);
  return updated;
}

export function triggerInAppNotificationBanner(title: string, body: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('noor_in_app_notification', {
      detail: { title, body },
    })
  );
}

/**
 * Display a system notification using Native Android Bridge, ServiceWorker, or standard Notification API
 */
export async function showSystemNotification(
  title: string,
  options: NotificationOptions & {
    playTone?: boolean;
    adhanPreset?: AdhanPresetId;
    vibratePattern?: number[];
    allowInAppFallback?: boolean;
  }
): Promise<boolean> {
  const perm = getNotificationPermission();
  const bridge = getAndroidBridge();

  // Trigger optional adhan audio when delivering an alert
  const playToneAndVibrate = () => {
    if (options.playTone) {
      try {
        const preset = options.adhanPreset || getPrayerNotificationSettings().adhanPreset || 'makkah';
        playAdhanTone(preset);
      } catch {
        // ignore
      }
    }
    if (options.vibratePattern && options.vibratePattern.length > 0) {
      try {
        triggerHaptic(options.vibratePattern[0]);
      } catch {
        // ignore
      }
    }
  };

  // 0. Native Android WebView bridge (e.g. MyFirebaseMessagingService.showNotification)
  if (bridge && typeof bridge.showNotification === 'function') {
    try {
      const res = bridge.showNotification(title, options.body || '', options.tag || 'deen-day');
      if (res !== false) {
        playToneAndVibrate();
        return true;
      }
    } catch {
      // fall through
    }
  }

  if (perm !== 'granted') {
    if (options.allowInAppFallback) {
      playToneAndVibrate();
      triggerInAppNotificationBanner(title, options.body || '');
      return true;
    }
    return false;
  }

  playToneAndVibrate();

  const defaultOptions: NotificationOptions & { renotify?: boolean; vibrate?: number[] } = {
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    dir: 'auto',
    lang: 'bn',
    renotify: true,
    tag: options.tag || 'prayer-notification',
    vibrate: options.vibratePattern || [200, 100, 200, 100, 400],
    data: {
      url: '/',
      timestamp: Date.now(),
    },
  };

  const finalOptions = {
    ...defaultOptions,
    ...options,
  };

  // 1. Try Service Worker showNotification with on-demand registration (required by Android Chrome & PWAs)
  if ('serviceWorker' in navigator) {
    try {
      let reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        reg = await navigator.serviceWorker.register('/sw.js').catch(() => undefined);
      }

      if (!reg || !reg.active) {
        const readyPromise = navigator.serviceWorker.ready;
        const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500));
        const readyReg = await Promise.race([readyPromise, timeoutPromise]);
        if (readyReg) reg = readyReg;
      }

      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, finalOptions);
        return true;
      }

      if (navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({
          type: 'SHOW_NOTIFICATION',
          title,
          options: finalOptions,
        });
        return true;
      }
    } catch (swErr) {
      console.warn('Service Worker notification attempt:', swErr);
    }
  }

  // 2. Standard Web Notification fallback (strip SW-only options so constructors don't throw)
  try {
    const basicOptions: NotificationOptions = {
      body: finalOptions.body,
      icon: finalOptions.icon,
      tag: finalOptions.tag,
      dir: finalOptions.dir,
      lang: finalOptions.lang,
      data: finalOptions.data,
    };
    new Notification(title, basicOptions);
    return true;
  } catch (err) {
    console.warn('Standard Web Notification failed:', err);
    triggerInAppNotificationBanner(title, finalOptions.body || '');
    return Boolean(options.allowInAppFallback);
  }
}

/**
 * Send an immediate test notification to verify mobile permissions and alert rendering
 */
export async function sendTestPrayerNotification(language: AppLanguage = 'bn'): Promise<{
  success: boolean;
  inAppOnly?: boolean;
  blockedByFrame?: boolean;
  message: string;
}> {
  const settings = getPrayerNotificationSettings();
  const title =
    language === 'bn'
      ? '🕌 Deen Day: নোটিফিকেশন সফল হয়েছে'
      : '🕌 Deen Day: Notifications Active';

  const body =
    language === 'bn'
      ? 'আলহামদুলিল্লাহ! আপনার ফোনে নামাজের ওয়াক্ত ও আযান রিমাইন্ডার সফলভাবে সক্রিয় হয়েছে।'
      : 'Alhamdulillah! Prayer time reminders and adhan alerts are active on your device.';

  let perm = getNotificationPermission();
  let blockedByFrame = false;

  if (perm !== 'granted' && perm !== 'unsupported') {
    const req = await requestNotificationPermission();
    perm = req.permission;
    blockedByFrame = Boolean(req.blockedByFrame);
  }

  if (perm === 'granted') {
    const delivered = await showSystemNotification(title, {
      body,
      tag: `test-prayer-${Date.now()}`,
      playTone: settings.adhanToneEnabled,
      adhanPreset: settings.adhanPreset,
      vibratePattern: settings.vibrateEnabled ? [200, 100, 200, 100, 300] : undefined,
      allowInAppFallback: true,
    });

    return {
      success: delivered,
      message: delivered
        ? language === 'bn'
          ? 'আপনার ফোনে টেস্ট নোটিফিকেশন পাঠানো হয়েছে!'
          : 'Test notification sent to your device!'
        : language === 'bn'
        ? 'নোটিফিকেশন পাঠানো সম্ভব হয়নি।'
        : 'Could not send test notification.',
    };
  }

  // Always show an in-app preview toast so user can still verify alert sound & UI even if OS permission is blocked/iframe
  await showSystemNotification(title, {
    body,
    tag: `test-prayer-inapp-${Date.now()}`,
    playTone: settings.adhanToneEnabled,
    adhanPreset: settings.adhanPreset,
    vibratePattern: settings.vibrateEnabled ? [200, 100, 200] : undefined,
    allowInAppFallback: true,
  });

  if (blockedByFrame || isInEmbeddedFrame()) {
    return {
      success: false,
      inAppOnly: true,
      blockedByFrame: true,
      message:
        language === 'bn'
          ? 'ইন-অ্যাপ সতর্কতা দেখানো হয়েছে। ফোনের সিস্টেম নোটিফিকেশন পেতে নিচের "সরাসরি ব্রাউজারে খুলুন" বাটনে ট্যাপ করুন।'
          : 'In-app preview shown. Open directly in browser tab to allow system phone notifications.',
    };
  }

  return {
    success: false,
    inAppOnly: true,
    message:
      perm === 'unsupported'
        ? language === 'bn'
          ? 'অ্যাপের ভেতরে নোটিফিকেশন দেখানো হয়েছে। ফোনের স্ট্যাটাস বারে পেতে Chrome দিয়ে "Add to Home Screen" ইনস্টল করুন।'
          : 'In-app alert shown. Install as Home Screen PWA in Chrome/Safari for OS notifications.'
        : language === 'bn'
        ? 'অ্যাপের ভেতরে সতর্কতা দেখানো হয়েছে। ফোনের পপ-আপ পেতে ব্রাউজার সেটিংস থেকে Notifications “Allow” করুন।'
        : 'In-app alert shown. Please allow Notifications in browser site settings for system popups.',
  };
}

/**
 * Build prayer notification content in Bengali / English
 */
function getPrayerNotificationContent(
  prayerKey: keyof PrayerNotificationSettings['prayers'],
  timeStr: string,
  offsetMinutes: number,
  language: AppLanguage
): { title: string; body: string } {
  const formattedTime = formatPrayerTime12h(timeStr, language);
  const isFriday = new Date().getDay() === 5;

  if (language === 'bn') {
    const isAdvance = offsetMinutes > 0;
    const timeNotice = isAdvance ? `${toBn(offsetMinutes)} মিনিট পর ` : '';

    switch (prayerKey) {
      case 'fajr':
        return {
          title: `🕌 ${timeNotice}ফজরের ওয়াক্ত শুরু`,
          body: `ফজর: ${formattedTime} · "আস-সালাতু খাইরুম মিনান নাওম" (ঘুমের চেয়ে সালাত উত্তম)।`,
        };
      case 'sunrise':
        return {
          title: `☀️ সূর্যোদয় হয়েছে`,
          body: `সূর্যোদয়: ${formattedTime} · নিষিদ্ধ ১৫ মিনিট পর সালাতুল ইশরাক আদায় করতে পারেন।`,
        };
      case 'dhuhr':
        return {
          title: isFriday
            ? `🕌 ${timeNotice}পবিত্র জুমু'আর সময়`
            : `🕌 ${timeNotice}যোহরের ওয়াক্ত শুরু`,
          body: isFriday
            ? `জুমু'আ: ${formattedTime} · গোসল করে পরিষ্কার পোশাকে মসজিদে যাওয়ার প্রস্তুতি নিন।`
            : `যোহর: ${formattedTime} · মসজিদে জামাতের সাথে সালাত আদায়ের প্রস্তুতি নিন।`,
        };
      case 'asr':
        return {
          title: `🕌 ${timeNotice}আসরের ওয়াক্ত শুরু`,
          body: `আসর: ${formattedTime} · মধ্যবর্তী সালাত (আসরের সালাত) যথাযথভাবে সংরক্ষণ করুন।`,
        };
      case 'maghrib':
        return {
          title: `🕌 ${timeNotice}মাগরিবের ওয়াক্ত ও ইফতারের সময়`,
          body: `মাগরিব: ${formattedTime} · ইফতারের দোয়া পড়ে ইফতার করুন এবং মাগরিবের সালাত আদায় করুন।`,
        };
      case 'isha':
        return {
          title: `🕌 ${timeNotice}ইশার ওয়াক্ত শুরু`,
          body: `ইশা: ${formattedTime} · ইশার ফরজ ও বিতরের সালাত সম্পন্ন করে কুরআন তিলাওয়াত করুন।`,
        };
      case 'tahajjud':
        return {
          title: `🌙 তাহাজ্জুদের ওয়াক্ত ও শেষ প্রহর`,
          body: `তাহাজ্জুদ: ${formattedTime} · মহান রাব্বুল আলামিনের সান্নিধ্যে কিয়ামুল লাইল ও দোয়া করুন।`,
        };
      default:
        return {
          title: `🕌 নামাজের ওয়াক্ত`,
          body: `সময়: ${formattedTime}`,
        };
    }
  }

  // English fallback
  const isAdvance = offsetMinutes > 0;
  const timeNotice = isAdvance ? `In ${offsetMinutes} mins: ` : '';

  switch (prayerKey) {
    case 'fajr':
      return {
        title: `🕌 ${timeNotice}Fajr Prayer Time`,
        body: `Fajr: ${formattedTime} · Prayer is better than sleep.`,
      };
    case 'sunrise':
      return {
        title: `☀️ Sunrise`,
        body: `Sunrise: ${formattedTime} · Prepare for Ishraq prayer after sunrise.`,
      };
    case 'dhuhr':
      return {
        title: isFriday ? `🕌 ${timeNotice}Jumu'ah Prayer Time` : `🕌 ${timeNotice}Dhuhr Prayer Time`,
        body: isFriday
          ? `Jumu'ah: ${formattedTime} · Prepare for Friday congregational prayer.`
          : `Dhuhr: ${formattedTime} · Time for Dhuhr prayer.`,
      };
    case 'asr':
      return {
        title: `🕌 ${timeNotice}Asr Prayer Time`,
        body: `Asr: ${formattedTime} · Guard strictly your habit of prayers, especially Asr.`,
      };
    case 'maghrib':
      return {
        title: `🕌 ${timeNotice}Maghrib & Iftar Time`,
        body: `Maghrib: ${formattedTime} · Time for Iftar and Maghrib prayer.`,
      };
    case 'isha':
      return {
        title: `🕌 ${timeNotice}Isha Prayer Time`,
        body: `Isha: ${formattedTime} · Time for Isha and Witr prayers.`,
      };
    case 'tahajjud':
      return {
        title: `🌙 Tahajjud Time`,
        body: `Tahajjud: ${formattedTime} · Night vigil prayer and supplication.`,
      };
    default:
      return {
        title: `🕌 Prayer Time`,
        body: `Time: ${formattedTime}`,
      };
  }
}

/**
 * Check if any prayer is currently due to notify right now
 */
export function checkAndTriggerPrayerNotifications(
  prayerTimes: PrayerTimesData | null | undefined,
  language: AppLanguage = 'bn'
): void {
  if (!prayerTimes) return;
  if (!isNotificationSupported() || getNotificationPermission() !== 'granted') return;

  const settings = getPrayerNotificationSettings();
  if (!settings.enabled) return;

  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const todayDateStr = `${y}-${m}-${d}`;

  // Retrieve today's sent log
  let lastNotifiedMap: Record<string, string> = {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LAST_NOTIFIED);
    if (raw) {
      lastNotifiedMap = JSON.parse(raw);
    }
  } catch {
    // ignore
  }

  const prayerKeyMap: Array<{
    key: keyof PrayerNotificationSettings['prayers'];
    timeStr: string;
  }> = [
    { key: 'fajr', timeStr: prayerTimes.fajr },
    { key: 'sunrise', timeStr: prayerTimes.sunrise },
    { key: 'dhuhr', timeStr: prayerTimes.dhuhr },
    { key: 'asr', timeStr: prayerTimes.asr },
    { key: 'maghrib', timeStr: prayerTimes.maghrib },
    { key: 'isha', timeStr: prayerTimes.isha },
    { key: 'tahajjud', timeStr: prayerTimes.tahajjudStart },
  ];

  for (const item of prayerKeyMap) {
    if (!settings.prayers[item.key]) continue;
    if (!item.timeStr || !item.timeStr.includes(':')) continue;

    // Check if already notified today
    const sentKey = `${item.key}_${settings.reminderOffsetMinutes}`;
    if (lastNotifiedMap[sentKey] === todayDateStr) {
      continue;
    }

    const [hStr, minStr] = item.timeStr.split(':');
    const targetHours = parseInt(hStr, 10);
    const targetMinutes = parseInt(minStr, 10);

    const prayerDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), targetHours, targetMinutes, 0);

    // Apply offset minutes before
    const scheduledTimeMs = prayerDate.getTime() - settings.reminderOffsetMinutes * 60 * 1000;
    const diffMs = now.getTime() - scheduledTimeMs;

    // Trigger window: between 0 and 600 seconds (10 minutes) after scheduled time (reliable for mobile wakeups)
    if (diffMs >= 0 && diffMs <= 600000) {
      // Mark as notified today first to avoid racing triggers
      lastNotifiedMap[sentKey] = todayDateStr;
      try {
        localStorage.setItem(STORAGE_KEY_LAST_NOTIFIED, JSON.stringify(lastNotifiedMap));
      } catch {
        // ignore
      }

      const content = getPrayerNotificationContent(item.key, item.timeStr, settings.reminderOffsetMinutes, language);

      showSystemNotification(content.title, {
        body: content.body,
        tag: `prayer-${item.key}-${todayDateStr}`,
        playTone: settings.adhanToneEnabled,
        adhanPreset: settings.adhanPreset,
        vibratePattern: settings.vibrateEnabled ? [200, 100, 200, 100, 400] : undefined,
      });
      break;
    }
  }

  // Pre-Waqt Closing Warnings (e.g., 15 or 20 minutes before current Waqt ends)
  if (settings.closingWarningMinutes > 0) {
    const closingWindows: Array<{
      key: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
      endStr: string;
      nameBn: string;
      nameEn: string;
    }> = [
      { key: 'fajr', endStr: prayerTimes.sunrise, nameBn: 'ফজরের', nameEn: 'Fajr' },
      { key: 'dhuhr', endStr: prayerTimes.asr, nameBn: 'যোহরের', nameEn: 'Dhuhr' },
      { key: 'asr', endStr: prayerTimes.maghrib, nameBn: 'আসরের', nameEn: 'Asr' },
      { key: 'maghrib', endStr: prayerTimes.isha, nameBn: 'মাগরিবের', nameEn: 'Maghrib' },
      { key: 'isha', endStr: prayerTimes.tahajjudEnd, nameBn: 'ইশার', nameEn: 'Isha' },
    ];

    for (const cw of closingWindows) {
      if (!settings.prayers[cw.key]) continue;
      if (!cw.endStr || !cw.endStr.includes(':')) continue;

      const sentClosingKey = `${cw.key}_closing_${settings.closingWarningMinutes}`;
      if (lastNotifiedMap[sentClosingKey] === todayDateStr) continue;

      const [ehStr, emStr] = cw.endStr.split(':');
      const endHours = parseInt(ehStr, 10);
      const endMinutes = parseInt(emStr, 10);
      const endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), endHours, endMinutes, 0);

      // For Isha ending at tahajjudEnd/Subh Sadiq before dawn: only match during predawn hours
      if (cw.key === 'isha' && now.getHours() >= 12) continue;

      const warnMs = endDate.getTime() - settings.closingWarningMinutes * 60 * 1000;
      const diffMs = now.getTime() - warnMs;

      if (diffMs >= 0 && diffMs <= 300000) {
        lastNotifiedMap[sentClosingKey] = todayDateStr;
        try {
          localStorage.setItem(STORAGE_KEY_LAST_NOTIFIED, JSON.stringify(lastNotifiedMap));
        } catch {
          // ignore
        }

        const formattedEnd = formatPrayerTime12h(cw.endStr, language);
        const minsText = language === 'bn' ? toBn(settings.closingWarningMinutes) : String(settings.closingWarningMinutes);
        const title =
          language === 'bn'
            ? `⏳ আর ${minsText} মিনিট বাকি: ${cw.nameBn} ওয়াক্ত শেষ হচ্ছে`
            : `⏳ ${cw.nameEn} Waqt closes in ${minsText} mins`;
        const body =
          language === 'bn'
            ? `${cw.nameBn} ওয়াক্ত ${formattedEnd}-এ শেষ হবে। নামাজ বাকি থাকলে দ্রুত আদায় করে নিন।`
            : `${cw.nameEn} time ends at ${formattedEnd}. Please pray before the time expires.`;

        showSystemNotification(title, {
          body,
          tag: `prayer-closing-${cw.key}-${todayDateStr}`,
          playTone: false,
          vibratePattern: settings.vibrateEnabled ? [180, 90, 180] : undefined,
        });
        break;
      }
    }
  }
}

// ============================================================================
// W3C WEB PUSH (VAPID) CLIENT SUBSCRIPTION & BACKGROUND SYNC
// ============================================================================

export const STORAGE_KEY_WEB_PUSH_ENDPOINT = 'noor_web_push_endpoint_v1';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

export function getStoredWebPushEndpoint(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(STORAGE_KEY_WEB_PUSH_ENDPOINT);
  } catch {
    return null;
  }
}

export interface WebPushSyncMeta {
  language?: AppLanguage;
  location?: {
    name?: string;
    nameBn?: string;
    lat: number;
    lng: number;
    timezone?: string;
    utcOffsetMinutes?: number;
  };
  calculationMethod?: string;
  asrMethod?: 'standard' | 'hanafi';
  prayerOffsets?: Record<string, number>;
  prayerSettings?: PrayerNotificationSettings;
  dailySettings?: Record<string, unknown>;
}

export async function subscribeToWebPush(meta?: WebPushSyncMeta): Promise<{
  ok: boolean;
  endpoint?: string;
  reason?: string;
}> {
  if (!isWebPushSupported()) {
    return { ok: false, reason: 'unsupported' };
  }
  if (getNotificationPermission() !== 'granted') {
    return { ok: false, reason: 'permission_needed' };
  }

  try {
    let reg = await navigator.serviceWorker.getRegistration();
    if (!reg) {
      reg = await navigator.serviceWorker.register('/sw.js');
    }
    const readyReg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<ServiceWorkerRegistration>((resolve) => setTimeout(() => resolve(reg!), 2500)),
    ]);

    let subscription = await readyReg.pushManager.getSubscription();
    if (!subscription) {
      const keyRes = await fetch('/api/push/vapid-public-key');
      if (!keyRes.ok) {
        return { ok: false, reason: 'vapid_key_unavailable' };
      }
      const { publicKey } = (await keyRes.json()) as { publicKey?: string };
      if (!publicKey) {
        return { ok: false, reason: 'vapid_key_empty' };
      }
      subscription = await readyReg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource,
      });
    }

    const subJson = subscription.toJSON();
    if (!subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) {
      return { ok: false, reason: 'invalid_subscription' };
    }

    const resp = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: {
          endpoint: subJson.endpoint,
          keys: subJson.keys,
        },
        ...(meta || {}),
      }),
    });

    if (!resp.ok) {
      return { ok: false, reason: 'server_sync_failed' };
    }

    try {
      localStorage.setItem(STORAGE_KEY_WEB_PUSH_ENDPOINT, subJson.endpoint);
    } catch {
      // ignore
    }
    window.dispatchEvent(new CustomEvent('noor_web_push_updated', { detail: subJson.endpoint }));
    return { ok: true, endpoint: subJson.endpoint };
  } catch (err) {
    console.warn('Web Push subscribe skipped:', err);
    return { ok: false, reason: (err as Error)?.message || 'subscribe_failed' };
  }
}

export async function sendTestWebPushNotification(
  language: AppLanguage = 'bn',
  meta?: WebPushSyncMeta
): Promise<{
  success: boolean;
  message: string;
}> {
  if (getNotificationPermission() !== 'granted') {
    const req = await requestNotificationPermission();
    if (!req.granted) {
      return {
        success: false,
        message:
          req.blockedByFrame || isInEmbeddedFrame()
            ? language === 'bn'
              ? 'প্রিভিউ ফ্রেমে ব্যাকগ্রাউন্ড পুশ ব্লক থাকে। "সরাসরি ব্রাউজারে খুলুন" বাটনে ট্যাপ করে খুলুন।'
              : 'Embedded preview blocks push permission. Open directly in a browser tab.'
            : language === 'bn'
            ? 'আগে ফোনের নোটিফিকেশন অনুমতি (Allow) দিন।'
            : 'Please allow notification permission first.',
      };
    }
  }

  const subRes = await subscribeToWebPush(meta);
  if (!subRes.ok || !subRes.endpoint) {
    // Fallback to local test notification so the user gets immediate feedback
    const localRes = await sendTestPrayerNotification(language);
    return {
      success: localRes.success,
      message: localRes.success
        ? language === 'bn'
          ? 'লোকাল নোটিফিকেশন পাঠানো হয়েছে (এই ব্রাউজার/পরিবেশে ব্যাকগ্রাউন্ড পুশ সার্ভার সাপোর্ট অনুপলব্ধ)।'
          : 'Local notification sent (background push manager unavailable in this browser context).'
        : localRes.message,
    };
  }

  try {
    const reg = await navigator.serviceWorker.ready;
    const subscription = await reg.pushManager.getSubscription();
    const subJson = subscription?.toJSON();
    if (!subJson?.endpoint) {
      return sendTestPrayerNotification(language);
    }

    const resp = await fetch('/api/push/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: { endpoint: subJson.endpoint, keys: subJson.keys },
        language,
      }),
    });
    const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (resp.ok && data.ok) {
      return {
        success: true,
        message:
          language === 'bn'
            ? 'সার্ভার থেকে ব্যাকগ্রাউন্ড পুশ পাঠানো হয়েছে! ফোনের নোটিফিকেশন বার দেখুন।'
            : 'Background Web Push dispatched from server! Check your device notifications.',
      };
    }
    // If upstream push server rejects in headless/restricted network, still send local SW notification
    const localFallback = await sendTestPrayerNotification(language);
    return {
      success: localFallback.success,
      message: localFallback.success
        ? language === 'bn'
          ? 'পুশ টোকেন সংযুক্ত হয়েছে ও টেস্ট নোটিফিকেশন পাঠানো হয়েছে!'
          : 'Push subscription synced and test notification delivered!'
        : data.error || localFallback.message,
    };
  } catch {
    return sendTestPrayerNotification(language);
  }
}

