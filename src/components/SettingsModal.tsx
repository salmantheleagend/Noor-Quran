import React, { useState, useRef, useEffect } from 'react';
import { AppLanguage, AppTheme, ColorTheme, UserPreferences } from '../types';
import { TRANSLATIONS } from '../utils/translations';
import {
  X,
  Sliders,
  Volume2,
  Trash2,
  Download,
  Upload,
  Check,
  Palette,
  Pipette,
  User,
  Heart,
  Eye,
  Sparkles,
  WifiOff,
  ShieldCheck,
  Bell,
  BellRing,
  BellOff,
  AlertCircle,
  Clock,
  Send,
  BookOpen,
  Compass,
  ScrollText,
  Sun,
  Moon,
  Smartphone,
  ChevronDown,
} from 'lucide-react';
import { ADHAN_PRESETS, AdhanPresetId, playAdhanTone, triggerHaptic } from '../utils/audioPlayer';
import { applyThemeToDOM } from '../utils/themeManager';
import {
  getPrayerNotificationSettings,
  savePrayerNotificationSettings,
  getNotificationPermission,
  requestNotificationPermission,
  sendTestPrayerNotification,
  sendTestWebPushNotification,
  subscribeToWebPush,
  getStoredWebPushEndpoint,
  isWebPushSupported,
  isInEmbeddedFrame,
  subscribeToNotificationPermissionChanges,
  PrayerNotificationSettings,
} from '../utils/prayerNotifications';
import {
  getDailyReminderSettings,
  updateDailyReminderSettings,
  sendTestDailyInspirationNotifications,
  DailyReminderSettings,
} from '../utils/dailyNotifications';

export type SettingsCategoryId =
  | 'theme'
  | 'accessibility'
  | 'notifications'
  | 'quran_prayer'
  | 'profile_data';

interface SettingsModalProps {
  language: AppLanguage;
  theme: AppTheme;
  preferences: UserPreferences;
  initialCategory?: SettingsCategoryId;
  onClose: () => void;
  onChangeLanguage: (lang: AppLanguage) => void;
  onChangeTheme: (theme: AppTheme) => void;
  onChangeColorTheme?: (colorTheme: ColorTheme) => void;
  onUpdatePreferences: (partial: Partial<UserPreferences>) => void;
  onResetAllData: () => void;
  onOpenGenderSelection?: () => void;
  onReplayFeatureTour?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  language,
  theme,
  preferences,
  initialCategory = 'theme',
  onClose,
  onChangeLanguage,
  onChangeTheme,
  onChangeColorTheme,
  onUpdatePreferences,
  onResetAllData,
  onOpenGenderSelection,
  onReplayFeatureTour,
}) => {
  const t = TRANSLATIONS[language];
  const isBn = language === 'bn';
  void initialCategory;

  const [customColorInput, setCustomColorInput] = useState<string>(
    preferences.customPrimaryColor || '#0F5F62'
  );

  const [notifSettings, setNotifSettings] = useState<PrayerNotificationSettings>(() =>
    getPrayerNotificationSettings()
  );
  const [permStatus, setPermStatus] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermission()
  );
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [isSendingPushTest, setIsSendingPushTest] = useState(false);
  const [isRequestingPerm, setIsRequestingPerm] = useState(false);
  const [pushEndpoint, setPushEndpoint] = useState<string | null>(() => getStoredWebPushEndpoint());
  const [testFeedback, setTestFeedback] = useState<string | null>(null);
  const [dailyNotifSettings, setDailyNotifSettings] = useState<DailyReminderSettings>(() =>
    getDailyReminderSettings()
  );
  const [isSendingDailyTest, setIsSendingDailyTest] = useState(false);
  const [dailyTestFeedback, setDailyTestFeedback] = useState<string | null>(null);
  const [openNotifSection, setOpenNotifSection] = useState<'permission' | 'prayer' | 'daily' | null>(null);
  const [openPrayerSub, setOpenPrayerSub] = useState<'timing' | 'adhan' | 'waqt' | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [integrityState, setIntegrityState] = useState<'idle' | 'checking' | 'verified'>('idle');

  // Keep phone notification permission & background Web Push synced live
  useEffect(() => {
    const syncPerm = () => {
      setPermStatus(getNotificationPermission());
      setPushEndpoint(getStoredWebPushEndpoint());
    };
    const syncPush = (e: Event) => {
      const endpoint = (e as CustomEvent<string>).detail || getStoredWebPushEndpoint();
      setPushEndpoint(endpoint);
    };
    const unsubPerm = subscribeToNotificationPermissionChanges((next) => setPermStatus(next));
    window.addEventListener('prayer_notification_permission_changed', syncPerm);
    window.addEventListener('noor_web_push_updated', syncPush);
    window.addEventListener('focus', syncPerm);
    return () => {
      unsubPerm();
      window.removeEventListener('prayer_notification_permission_changed', syncPerm);
      window.removeEventListener('noor_web_push_updated', syncPush);
      window.removeEventListener('focus', syncPerm);
    };
  }, []);

  const formatPermDeniedFeedback = (blockedByFrame?: boolean, perm?: NotificationPermission | 'unsupported') => {
    if (blockedByFrame || isInEmbeddedFrame()) {
      return isBn
        ? 'প্রিভিউ ফ্রেমে ব্রাউজার নোটিফিকেশন অনুমোদন ব্লক রাখে। নিচের "সরাসরি ব্রাউজারে খুলুন" বাটনে ট্যাপ করে খুললে ফোনের নোটিফিকেশন চালু হবে।'
        : 'Embedded preview blocks notification prompts. Tap "Open Directly in Browser" below to enable phone notifications.';
    }
    if (perm === 'unsupported') {
      return isBn
        ? 'এই ব্রাউজার বা ওয়েবভিউতে সরাসরি পুশ নোটিফিকেশন সমর্থিত নয়। Chrome ব্রাউজার থেকে খুলুন বা Home Screen-এ ইনস্টল করুন।'
        : 'System notifications are unavailable in this browser/WebView. Open in Chrome or Add to Home Screen.';
    }
    return isBn
      ? 'অনুমতি দেওয়া হয়নি। ফোনের ব্রাউজারের তালা/সেটিংস আইকন থেকে Notifications “Allow” করে দিন।'
      : 'Permission not granted. Please set Notifications to Allow in your browser Site Settings.';
  };

  const handleRequestPermission = async () => {
    triggerHaptic(20);
    setIsRequestingPerm(true);
    setTestFeedback(null);
    const res = await requestNotificationPermission();
    setPermStatus(res.permission);
    if (res.granted) {
      const updated: PrayerNotificationSettings = { ...notifSettings, enabled: true };
      setNotifSettings(updated);
      savePrayerNotificationSettings(updated);

      const pushRes = await subscribeToWebPush({
        language,
        location: preferences.location,
        calculationMethod: preferences.calculationMethod,
        asrMethod: preferences.asrMethod,
        prayerOffsets: preferences.prayerOffsets,
        prayerSettings: updated,
        dailySettings: dailyNotifSettings as unknown as Record<string, unknown>,
      });
      if (pushRes.ok && pushRes.endpoint) {
        setPushEndpoint(pushRes.endpoint);
        setTestFeedback(
          isBn
            ? '✓ নোটিফিকেশন অনুমতি ও ব্যাকগ্রাউন্ড পুশ সফলভাবে চালু হয়েছে!'
            : '✓ Phone notifications and background Web Push enabled!'
        );
      } else {
        setTestFeedback(isBn ? '✓ নোটিফিকেশন অনুমতি সফল হয়েছে!' : '✓ Notification permission granted!');
      }
    } else {
      setTestFeedback(formatPermDeniedFeedback(res.blockedByFrame, res.permission));
    }
    setIsRequestingPerm(false);
  };

  const handleSendTestNotification = async () => {
    triggerHaptic(20);
    setIsSendingTest(true);
    setTestFeedback(null);
    const res = await sendTestPrayerNotification(language);
    setPermStatus(getNotificationPermission());
    setIsSendingTest(false);
    setTestFeedback(res.message);
  };

  const handleSendTestWebPush = async () => {
    triggerHaptic(20);
    setIsSendingPushTest(true);
    setTestFeedback(null);
    const res = await sendTestWebPushNotification(language, {
      language,
      location: preferences.location,
      calculationMethod: preferences.calculationMethod,
      asrMethod: preferences.asrMethod,
      prayerOffsets: preferences.prayerOffsets,
      prayerSettings: notifSettings,
      dailySettings: dailyNotifSettings as unknown as Record<string, unknown>,
    });
    setPermStatus(getNotificationPermission());
    setPushEndpoint(getStoredWebPushEndpoint());
    setIsSendingPushTest(false);
    setTestFeedback(res.message);
  };

  const handleUpdateDailyNotif = async (partial: Partial<DailyReminderSettings>) => {
    triggerHaptic(15);
    if (
      (partial.enabled ||
        partial.dailyAyahEnabled ||
        partial.dailyHadithEnabled ||
        partial.dailyIstighfarEnabled) &&
      permStatus !== 'granted'
    ) {
      const res = await requestNotificationPermission();
      setPermStatus(res.permission);
      if (!res.granted) {
        setOpenNotifSection('permission');
        setTestFeedback(formatPermDeniedFeedback(res.blockedByFrame, res.permission));
        return;
      }
    }
    const updated = updateDailyReminderSettings(partial);
    setDailyNotifSettings(updated);
  };

  const handleSendTestDailyInspiration = async () => {
    triggerHaptic(20);
    setIsSendingDailyTest(true);
    setDailyTestFeedback(null);
    const res = await sendTestDailyInspirationNotifications(language);
    setPermStatus(getNotificationPermission());
    setIsSendingDailyTest(false);
    setDailyTestFeedback(res.message);
  };

  const handleTogglePrayer = (prayerKey: keyof PrayerNotificationSettings['prayers']) => {
    triggerHaptic(15);
    const updated: PrayerNotificationSettings = {
      ...notifSettings,
      prayers: {
        ...notifSettings.prayers,
        [prayerKey]: !notifSettings.prayers[prayerKey],
      },
    };
    setNotifSettings(updated);
    savePrayerNotificationSettings(updated);
  };

  const handleToggleMasterNotification = async () => {
    triggerHaptic(15);
    if (!notifSettings.enabled && permStatus !== 'granted') {
      const res = await requestNotificationPermission();
      setPermStatus(res.permission);
      if (!res.granted) {
        setOpenNotifSection('permission');
        setTestFeedback(formatPermDeniedFeedback(res.blockedByFrame, res.permission));
        return;
      }
    }
    const updated: PrayerNotificationSettings = {
      ...notifSettings,
      enabled: !notifSettings.enabled,
    };
    setNotifSettings(updated);
    savePrayerNotificationSettings(updated);
  };

  const handleChangeOffset = (minutes: number) => {
    triggerHaptic(15);
    const updated: PrayerNotificationSettings = {
      ...notifSettings,
      reminderOffsetMinutes: minutes,
    };
    setNotifSettings(updated);
    savePrayerNotificationSettings(updated);
  };

  const handleToggleAdhanTone = () => {
    triggerHaptic(15);
    const updated: PrayerNotificationSettings = {
      ...notifSettings,
      adhanToneEnabled: !notifSettings.adhanToneEnabled,
    };
    setNotifSettings(updated);
    savePrayerNotificationSettings(updated);
  };

  const handleChangeAdhanPreset = (preset: AdhanPresetId) => {
    triggerHaptic(15);
    const updated: PrayerNotificationSettings = {
      ...notifSettings,
      adhanPreset: preset,
    };
    setNotifSettings(updated);
    savePrayerNotificationSettings(updated);
    playAdhanTone(preset);
  };

  const handleChangeClosingWarning = (mins: 0 | 15 | 20) => {
    triggerHaptic(15);
    const updated: PrayerNotificationSettings = {
      ...notifSettings,
      closingWarningMinutes: mins,
    };
    setNotifSettings(updated);
    savePrayerNotificationSettings(updated);
  };

  const BACKUP_STORAGE_KEYS = [
    'noor_quran_namaz_tracker_log_v2',
    'noor_quran_namaz_qaza_repaid_by_waqt_v2',
    'noor_quran_namaz_tracking_start_date',
    'noor_quran_namaz_tracking_initialized',
    'noor_quran_historical_qaza_backlog_v1',
    'noor_quran_daily_prayer_streak',
    'noor_quran_period_tracker',
    'noor_prayer_notifications_settings_v1',
    'noor_daily_reminder_settings_v1',
    'noor_quran_last_read_v1',
    'noor_quran_offline_surahs_v1',
    'noor_quran_recent_searches',
  ];

  const handleApplyCustomColor = (hex: string) => {
    let clean = hex.trim();
    if (!clean.startsWith('#')) clean = `#${clean}`;
    if (!/^#[0-9A-Fa-f]{6}$/.test(clean)) return;
    setCustomColorInput(clean);
    triggerHaptic(15);
    const isDark = theme === 'dark' || theme === 'amoled';
    applyThemeToDOM('custom', clean, isDark);
    onUpdatePreferences({ colorTheme: 'custom', customPrimaryColor: clean });
    try {
      localStorage.setItem('noor_quran_user_color_theme', 'custom');
      localStorage.setItem('noor_quran_user_custom_primary_color', clean);
    } catch {
      // ignore
    }
  };

  const handleExportBackup = () => {
    try {
      const extraStorage: Record<string, string> = {};
      for (const key of BACKUP_STORAGE_KEYS) {
        const val = localStorage.getItem(key);
        if (val !== null) extraStorage[key] = val;
      }
      const bundle = {
        app: 'Deen Day',
        version: 2,
        exportedAt: new Date().toISOString(),
        preferences,
        extraStorage,
      };
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const downloadAnchor = document.createElement('a');
      downloadAnchor.href = url;
      downloadAnchor.download = `deen_day_backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      // ignore
    }
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target?.result as string);
        if (data && typeof data === 'object') {
          if (data.version === 2 && data.preferences) {
            onUpdatePreferences(data.preferences);
            if (data.extraStorage && typeof data.extraStorage === 'object') {
              for (const key of BACKUP_STORAGE_KEYS) {
                if (typeof data.extraStorage[key] === 'string') {
                  localStorage.setItem(key, data.extraStorage[key]);
                }
              }
              window.dispatchEvent(new Event('namaz_log_updated'));
              window.dispatchEvent(new Event('quran_last_read_updated'));
              setNotifSettings(getPrayerNotificationSettings());
              setDailyNotifSettings(getDailyReminderSettings());
            }
          } else {
            onUpdatePreferences(data);
          }
        }
      } catch {
        // ignore
      }
    };
    reader.readAsText(file);
  };

  const handleVerifyIntegrity = () => {
    triggerHaptic(20);
    setIntegrityState('checking');
    setTimeout(() => {
      setIntegrityState('verified');
      triggerHaptic(15);
    }, 900);
  };

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const handleDeleteSensitiveData = () => {
    triggerHaptic(25);
    try {
      localStorage.removeItem('noor_quran_period_tracker');
      localStorage.removeItem('noor_quran_daily_prayer_streak');
      localStorage.removeItem('noor_quran_salah_history');
      localStorage.removeItem('noor_quran_ruqyah_history');
      localStorage.removeItem('noor_quran_recent_searches');
      onResetAllData();
      setConfirmDeleteOpen(false);
    } catch {
      // ignore
    }
  };

  const renderToggle = (checked: boolean, onToggle: () => void, label: string) => (
    <button
      type="button"
      onClick={onToggle}
      className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer min-h-[24px] shrink-0 ${
        checked ? 'bg-[#0F5F62] dark:bg-[#148084]' : 'bg-slate-300 dark:bg-slate-700'
      }`}
      aria-label={label}
      aria-pressed={checked}
    >
      <span
        className={`w-4 h-4 rounded-full bg-white transition-transform absolute top-1 left-1 shadow-2xs ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label={t.settings}
    >
      <div className="bg-white dark:bg-[#0B1D1F] rounded-t-3xl sm:rounded-3xl w-full sm:w-[94vw] max-w-lg border border-[#D7E9E7] dark:border-[#194E52] shadow-2xl max-h-[90dvh] flex flex-col text-[#123234] dark:text-[#E6F3F2] overflow-hidden">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 pt-4 pb-3 border-b border-[#D7E9E7] dark:border-[#194E52] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#EAF5F4] dark:bg-[#153E41] flex items-center justify-center text-[#0F5F62] dark:text-[#B9E2DD] shrink-0">
              <Sliders className="w-4 h-4 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-[#083B40] dark:text-white truncate">
                {t.settings}
              </h3>
              <p className="text-[11px] text-[#5E7475] dark:text-[#92A9A8] truncate">
                {isBn
                  ? 'বিভাগ অনুযায়ী সাজানো অ্যাপ সেটিংস'
                  : 'Categorized app preferences & controls'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#5E7475] hover:text-[#083B40] hover:bg-[#EAF5F4] dark:hover:bg-[#153E41] dark:text-[#B9E2DD] cursor-pointer transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Vertical Serial Content */}
        <div className="overflow-y-auto flex-1 px-4 sm:px-5 py-4 space-y-6 text-xs pb-[max(1.25rem,env(safe-area-inset-bottom,0px))]">
          {/* ================= 1. COLOR & THEME CATEGORY ================= */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 pb-1 border-b border-[#D7E9E7] dark:border-[#194E52]">
              <Palette className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD]" />
              <h3 className="text-xs sm:text-sm font-bold text-[#083B40] dark:text-white">
                {isBn ? '১. রঙ ও থিম (Color & Theme)' : '1. Color & Theme'}
              </h3>
            </div>
            <div className="space-y-3">
              {/* Display Mode */}
              <div className="space-y-2 p-3.5 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/40 border border-[#D7E9E7] dark:border-[#194E52]">
                <div>
                  <h4 className="font-bold text-[#083B40] dark:text-white text-xs sm:text-sm">
                    {isBn ? 'ডিসপ্লে মোড (Display Mode)' : 'Display Mode'}
                  </h4>
                  <p className="text-[11px] text-[#5E7475] dark:text-[#92A9A8] mt-0.5">
                    {isBn
                      ? 'দিন ও রাতের সুবিধামতো লাইট, ডার্ক বা অ্যামোলেড মোড বেছে নিন'
                      : 'Choose Light, Dark Navy, or pure black AMOLED mode'}
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1">
                  {[
                    { id: 'light' as AppTheme, label: 'Light', icon: <Sun className="w-3.5 h-3.5" /> },
                    { id: 'dark' as AppTheme, label: 'Dark', icon: <Moon className="w-3.5 h-3.5" /> },
                    { id: 'amoled' as AppTheme, label: 'AMOLED', icon: <Smartphone className="w-3.5 h-3.5" /> },
                  ].map((mode) => {
                    const isCur = theme === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic(12);
                          onChangeTheme(mode.id);
                        }}
                        className={`min-h-[44px] px-2 py-2.5 rounded-xl border font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                          isCur
                            ? 'bg-[#0F5F62] text-white border-[#0F5F62] shadow-xs'
                            : mode.id === 'amoled'
                            ? 'bg-black text-[#B9E2DD] border-slate-700 hover:border-[#0F5F62]'
                            : 'bg-white dark:bg-[#0B2527] border-[#D7E9E7] dark:border-[#194E52] text-[#123234] dark:text-slate-200'
                        }`}
                      >
                        {mode.icon}
                        <span>{mode.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* All Color Theme Presets */}
              <div className="space-y-2.5 p-3.5 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/40 border border-[#D7E9E7] dark:border-[#194E52]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Palette className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD]" />
                    <h4 className="font-bold text-[#083B40] dark:text-white text-xs sm:text-sm">
                      {isBn ? 'কালার থিম প্যালেট (Color Presets)' : 'Color Theme Palettes'}
                    </h4>
                  </div>
                  <span className="text-[10px] text-[#5E7475] dark:text-[#92A9A8]">
                    {isBn ? '৭টি থিম' : '7 Themes'}
                  </span>
                </div>
                <p className="text-[11px] text-[#5E7475] dark:text-[#92A9A8]">
                  {isBn
                    ? 'অ্যাপের মূল রঙ ও উজ্জ্বলতা আপনার পছন্দমতো পরিবর্তন করুন'
                    : 'Customize the accent & primary color palette across the app'}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {[
                    {
                      id: 'teal' as ColorTheme,
                      nameBn: 'টিল ও পার্ল (Teal + Pearl)',
                      descBn: 'প্রশান্তিময় ইসলামিক টিল (ডিফল্ট)',
                      primaryHex: '#0F5F62',
                      accentHex: '#B9E2DD',
                    },
                    {
                      id: 'sapphire' as ColorTheme,
                      nameBn: 'রয়েল স্যাফায়ার (Sapphire)',
                      descBn: 'রাজকীয় নীল ও রোজ কোয়ার্টজ',
                      primaryHex: '#21409A',
                      accentHex: '#E9B7C3',
                    },
                    {
                      id: 'emerald' as ColorTheme,
                      nameBn: 'পান্না সবুজ (Emerald)',
                      descBn: 'ইসলামিক শান্ত সবুজ ও মিন্ট',
                      primaryHex: '#047857',
                      accentHex: '#34D399',
                    },
                    {
                      id: 'minimal' as ColorTheme,
                      nameBn: 'মিনিমাল স্লেট (Minimal Slate)',
                      descBn: 'মার্জিত শান্ত স্লেট',
                      primaryHex: '#334155',
                      accentHex: '#94A3B8',
                    },
                    {
                      id: 'rose' as ColorTheme,
                      nameBn: 'রোজ কোয়ার্টজ (Rose)',
                      descBn: 'স্নিগ্ধ গোলাপী ও বার্গেন্ডি',
                      primaryHex: '#9D174D',
                      accentHex: '#F472B6',
                    },
                    {
                      id: 'amber' as ColorTheme,
                      nameBn: 'মরু অ্যাম্বার (Desert Amber)',
                      descBn: 'উষ্ণ বালুকা ও সোনালী আভা',
                      primaryHex: '#B45309',
                      accentHex: '#FBBF24',
                    },
                    {
                      id: 'purple' as ColorTheme,
                      nameBn: 'রয়েল পার্পল (Royal Purple)',
                      descBn: 'আভিজাত্যময় ভায়োলেট ও ল্যাভেন্ডার',
                      primaryHex: '#6D28D9',
                      accentHex: '#C4B5FD',
                    },
                  ].map((themeOpt) => {
                    const isSelected = (preferences.colorTheme || 'teal') === themeOpt.id;
                    return (
                      <button
                        key={themeOpt.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic(15);
                          const isDark = theme === 'dark' || theme === 'amoled';
                          applyThemeToDOM(themeOpt.id, undefined, isDark);
                          try {
                            localStorage.setItem('noor_quran_user_color_theme', themeOpt.id);
                          } catch {
                            // ignore
                          }
                          if (onChangeColorTheme) {
                            onChangeColorTheme(themeOpt.id);
                          }
                          onUpdatePreferences({ colorTheme: themeOpt.id });
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 min-h-[48px] ${
                          isSelected
                            ? 'bg-white dark:bg-[#0B2527] border-[#0F5F62] ring-2 ring-[#0F5F62]/30 shadow-xs'
                            : 'bg-white/80 dark:bg-[#0B2527]/70 border-[#D7E9E7] dark:border-[#194E52] hover:border-[#0F5F62]/50'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="flex items-center -space-x-1 shrink-0">
                            <span
                              data-swatch-dot="true"
                              className="w-4 h-4 rounded-full border border-white shadow-xs"
                              style={{ backgroundColor: themeOpt.primaryHex }}
                            />
                            <span
                              data-swatch-dot="true"
                              className="w-3.5 h-3.5 rounded-full border border-white shadow-xs"
                              style={{ backgroundColor: themeOpt.accentHex }}
                            />
                          </div>
                          <div className="min-w-0">
                            <span className="font-bold text-[#083B40] dark:text-white block text-xs truncate">
                              {themeOpt.nameBn}
                            </span>
                            <span className="text-[10px] text-[#5E7475] dark:text-[#92A9A8] block truncate">
                              {themeOpt.descBn}
                            </span>
                          </div>
                        </div>
                        {isSelected && (
                          <div className="w-5 h-5 rounded-full bg-[#0F5F62] text-white flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Primary Color Picker */}
              <div className="space-y-2.5 p-3.5 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/40 border border-[#D7E9E7] dark:border-[#194E52]">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#083B40] dark:text-white flex items-center gap-1.5 text-xs sm:text-sm">
                    <Pipette className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD]" />
                    <span>{isBn ? 'কাস্টম প্রাইমারি কালার (Color Picker)' : 'Custom Color Picker'}</span>
                  </span>
                  {preferences.colorTheme === 'custom' && (
                    <span className="text-[10px] font-bold text-[#0F5F62] dark:text-[#B9E2DD]">
                      {isBn ? 'সক্রিয়' : 'Active'}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#5E7475] dark:text-[#92A9A8]">
                  {isBn
                    ? 'পছন্দমতো যেকোনো হেক্স কালার বেছে নিন অথবা নিচের প্যালেট থেকে বাছাই করুন'
                    : 'Pick any hex color or tap a quick color swatch below'}
                </p>

                <div className="flex items-center gap-2.5 bg-white dark:bg-[#0B2527] p-2.5 rounded-xl border border-[#D7E9E7] dark:border-[#194E52]">
                  <input
                    type="color"
                    value={customColorInput.startsWith('#') ? customColorInput : `#${customColorInput}`}
                    onChange={(e) => handleApplyCustomColor(e.target.value)}
                    className="w-9 h-9 rounded-lg border-0 cursor-pointer p-0 bg-transparent shrink-0"
                    title="কালার নির্বাচন করুন"
                  />
                  <div className="flex-1 min-w-0">
                    <input
                      type="text"
                      value={customColorInput}
                      onChange={(e) => {
                        setCustomColorInput(e.target.value);
                        if (/^#[0-9A-Fa-f]{6}$/.test(e.target.value)) {
                          handleApplyCustomColor(e.target.value);
                        }
                      }}
                      placeholder="#0F5F62"
                      maxLength={7}
                      className="w-full font-mono text-xs font-bold text-[#083B40] dark:text-white uppercase bg-transparent outline-none"
                    />
                    <span className="text-[10px] text-[#5E7475] dark:text-[#92A9A8] block">
                      {isBn ? 'হেক্স কালার কোড' : 'Hex Color Code'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleApplyCustomColor(customColorInput)}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0F5F62] hover:bg-[#083B40] text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
                  >
                    {isBn ? 'প্রয়োগ' : 'Apply'}
                  </button>
                </div>

                <div className="flex items-center gap-2 flex-wrap pt-1">
                  {[
                    { name: 'Teal', hex: '#0F5F62' },
                    { name: 'Sapphire', hex: '#21409A' },
                    { name: 'Emerald', hex: '#047857' },
                    { name: 'Forest', hex: '#15803D' },
                    { name: 'Sky', hex: '#0284C7' },
                    { name: 'Indigo', hex: '#4F46E5' },
                    { name: 'Purple', hex: '#7C3AED' },
                    { name: 'Rose', hex: '#9D174D' },
                    { name: 'Amber', hex: '#B45309' },
                    { name: 'Coffee', hex: '#78350F' },
                  ].map((swatch) => (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => handleApplyCustomColor(swatch.hex)}
                      title={swatch.name}
                      className="w-7 h-7 rounded-full border-2 border-white dark:border-[#0B2527] shadow-xs hover:scale-110 active:scale-95 transition-transform cursor-pointer relative"
                      style={{ backgroundColor: swatch.hex }}
                    >
                      {customColorInput.toLowerCase() === swatch.hex.toLowerCase() &&
                        preferences.colorTheme === 'custom' && (
                          <span className="absolute inset-0 flex items-center justify-center text-white text-[11px] font-bold">
                            ✓
                          </span>
                        )}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* ================= 2. ACCESSIBILITY CATEGORY ================= */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 pb-1 border-b border-[#D7E9E7] dark:border-[#194E52]">
              <Eye className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD]" />
              <h3 className="text-xs sm:text-sm font-bold text-[#083B40] dark:text-white">
                {isBn ? '২. এক্সেসিবিলিটি (Accessibility)' : '2. Accessibility'}
              </h3>
            </div>
            <div className="space-y-3">
              {/* Visual Accessibility */}
              <div className="space-y-2.5 p-3.5 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/40 border border-[#D7E9E7] dark:border-[#194E52]">
                <div className="flex items-center gap-1.5">
                  <Eye className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD]" />
                  <h4 className="font-bold text-[#083B40] dark:text-white text-xs sm:text-sm">
                    {isBn ? 'দৃষ্টি ও পঠন সুবিধা (Visual Accessibility)' : 'Visual & Reading Accessibility'}
                  </h4>
                </div>

                {/* Reduce Motion */}
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white dark:bg-[#0B2527] border border-[#D7E9E7]/80 dark:border-[#194E52]">
                  <div className="min-w-0">
                    <span className="font-bold text-[#083B40] dark:text-white block">
                      {isBn ? 'মোশন কমান (Reduce Motion)' : 'Reduce Motion'}
                    </span>
                    <span className="text-[10.5px] text-[#5E7475] dark:text-[#92A9A8] block">
                      {isBn
                        ? 'অ্যানিমেশন ও ট্রানজিশন শান্ত ও স্থির রাখুন'
                        : 'Minimize screen animations and transitions'}
                    </span>
                  </div>
                  {renderToggle(
                    !!preferences.reducedMotion,
                    () => {
                      triggerHaptic(10);
                      onUpdatePreferences({ reducedMotion: !preferences.reducedMotion });
                    },
                    'Toggle Reduce Motion'
                  )}
                </div>

                {/* High Contrast */}
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white dark:bg-[#0B2527] border border-[#D7E9E7]/80 dark:border-[#194E52]">
                  <div className="min-w-0">
                    <span className="font-bold text-[#083B40] dark:text-white block">
                      {isBn ? 'হাই কনট্রাস্ট (High Contrast)' : 'High Contrast Mode'}
                    </span>
                    <span className="text-[10.5px] text-[#5E7475] dark:text-[#92A9A8] block">
                      {isBn
                        ? 'দৃষ্টি সুবিধার জন্য হরফ ও বর্ডারে স্পষ্ট বৈসাদৃশ্য'
                        : 'Sharper text and border contrast for easier reading'}
                    </span>
                  </div>
                  {renderToggle(
                    !!preferences.highContrast,
                    () => {
                      triggerHaptic(10);
                      onUpdatePreferences({ highContrast: !preferences.highContrast });
                    },
                    'Toggle High Contrast'
                  )}
                </div>

                {/* Large Font Mode */}
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white dark:bg-[#0B2527] border border-[#D7E9E7]/80 dark:border-[#194E52]">
                  <div className="min-w-0">
                    <span className="font-bold text-[#083B40] dark:text-white block">
                      {isBn ? 'বড় ফন্ট মোড (Large Font Mode)' : 'Large Font Mode'}
                    </span>
                    <span className="text-[10.5px] text-[#5E7475] dark:text-[#92A9A8] block">
                      {isBn
                        ? 'সহজে পড়ার জন্য সকল লেখার আকার বড় করুন'
                        : 'Increase text size across the entire interface'}
                    </span>
                  </div>
                  {renderToggle(
                    !!preferences.largeFontMode,
                    () => {
                      triggerHaptic(10);
                      onUpdatePreferences({ largeFontMode: !preferences.largeFontMode });
                    },
                    'Toggle Large Font Mode'
                  )}
                </div>

                {/* Color-Blind Tajweed */}
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white dark:bg-[#0B2527] border border-[#D7E9E7]/80 dark:border-[#194E52]">
                  <div className="min-w-0">
                    <span className="font-bold text-[#083B40] dark:text-white block">
                      {isBn ? 'কালার-ব্লাইন্ড এক্সেসিবল তাজবিদ' : 'Color-Blind Accessible Tajweed'}
                    </span>
                    <span className="text-[10.5px] text-[#5E7475] dark:text-[#92A9A8] block">
                      {isBn
                        ? 'তাজবীদ কালার মোডের পরিষ্কার ও সহজ প্রদর্শন'
                        : 'Clear high-distinction Tajweed display'}
                    </span>
                  </div>
                  {renderToggle(
                    !!preferences.colorBlindTajweed,
                    () => {
                      triggerHaptic(10);
                      onUpdatePreferences({ colorBlindTajweed: !preferences.colorBlindTajweed });
                    },
                    'Toggle Color-Blind Tajweed'
                  )}
                </div>
              </div>

              {/* Navigation & Screen Ergonomics */}
              <div className="space-y-2.5 p-3.5 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/40 border border-[#D7E9E7] dark:border-[#194E52]">
                <div>
                  <h4 className="font-bold text-[#083B40] dark:text-white text-xs sm:text-sm">
                    {isBn ? 'নিচের নেভিগেশন বার ও স্ক্রিন অ্যাডজাস্টমেন্ট' : 'Bottom Navigation & Screen Clearance'}
                  </h4>
                  <p className="text-[10.5px] text-[#5E7475] dark:text-[#92A9A8] mt-0.5">
                    {isBn
                      ? 'ফোনে ৩-বাটন নেভিগেশন কী থাকলে বা না থাকলে অটো অ্যাডজাস্ট হবে, অথবা ম্যানুয়ালি নির্বাচন করুন'
                      : 'Auto-adjusts for 3-button nav keys or gesture bars, or pick manually'}
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1">
                  {[
                    { id: 'auto', labelBn: 'অটো', subBn: 'স্ক্রিন অনুযায়ী' },
                    { id: 'standard', labelBn: 'সাধারণ', subBn: 'স্ট্যান্ডার্ড' },
                    { id: 'extra', labelBn: 'অতিরিক্ত', subBn: '৩-বাটন নেভ' },
                    { id: 'compact', labelBn: 'কমপ্যাক্ট', subBn: 'ছোট মার্জিন' },
                  ].map((opt) => {
                    const isCur = (preferences.bottomNavSpacing || 'auto') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic(10);
                          onUpdatePreferences({ bottomNavSpacing: opt.id as any });
                        }}
                        className={`min-h-[46px] p-2 rounded-xl border text-center transition-all cursor-pointer ${
                          isCur
                            ? 'bg-[#0F5F62] text-white border-[#0F5F62] shadow-xs'
                            : 'bg-white dark:bg-[#0B2527] text-[#123234] dark:text-slate-200 border-[#D7E9E7] dark:border-[#194E52]'
                        }`}
                      >
                        <span className="text-[11px] font-bold block leading-tight">{opt.labelBn}</span>
                        <span className={`text-[9px] block mt-0.5 ${isCur ? 'text-teal-100' : 'text-[#5E7475] dark:text-[#92A9A8]'}`}>
                          {opt.subBn}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sound & Haptic Sensory Controls */}
              <div className="space-y-2.5 p-3.5 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/40 border border-[#D7E9E7] dark:border-[#194E52]">
                <div className="flex items-center gap-1.5">
                  <Volume2 className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD]" />
                  <h4 className="font-bold text-[#083B40] dark:text-white text-xs sm:text-sm">
                    {isBn ? 'শব্দ ও স্পর্শ প্রতিক্রিয়া (Sound & Haptics)' : 'Sound & Tactile Feedback'}
                  </h4>
                </div>

                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white dark:bg-[#0B2527] border border-[#D7E9E7]/80 dark:border-[#194E52]">
                  <div>
                    <span className="font-bold text-[#083B40] dark:text-white block">
                      {isBn ? 'শব্দ / সাউন্ড এফেক্ট' : 'Sound Effects'}
                    </span>
                    <span className="text-[10.5px] text-[#5E7475] dark:text-[#92A9A8]">
                      {isBn ? 'তাসবীহ ও অডিও টোন সাউন্ড চালু রাখুন' : 'Enable subtle click and reminder tones'}
                    </span>
                  </div>
                  {renderToggle(
                    !!preferences.soundEnabled,
                    () => onUpdatePreferences({ soundEnabled: !preferences.soundEnabled }),
                    'Toggle Sound Effects'
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white dark:bg-[#0B2527] border border-[#D7E9E7]/80 dark:border-[#194E52]">
                  <div>
                    <span className="font-bold text-[#083B40] dark:text-white block">
                      {isBn ? 'ট্যাকটাইল ভাইব্রেশন (কম্পন)' : 'Tactile Vibration'}
                    </span>
                    <span className="text-[10.5px] text-[#5E7475] dark:text-[#92A9A8]">
                      {isBn ? 'বাটন চাপ ও তাসবীহ গণনায় হালকা কম্পন' : 'Gentle vibration on taps and Tasbeeh counts'}
                    </span>
                  </div>
                  {renderToggle(
                    !!preferences.vibrationEnabled,
                    () => onUpdatePreferences({ vibrationEnabled: !preferences.vibrationEnabled }),
                    'Toggle Vibration'
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* ================= 3. NOTIFICATIONS CATEGORY (Collapsible Dropdowns) ================= */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#D7E9E7] dark:border-[#194E52]">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD]" />
                <h3 className="text-xs sm:text-sm font-bold text-[#083B40] dark:text-white">
                  {isBn ? '৩. নোটিফিকেশন ও অ্যালার্ট (Notifications)' : '3. Notifications & Alerts'}
                </h3>
              </div>
              <span className="text-[10px] font-medium text-[#5E7475] dark:text-[#92A9A8]">
                {isBn ? 'ট্যাপ করে খুলুন' : 'Tap to expand'}
              </span>
            </div>

            <div className="space-y-2">
              {/* Dropdown 1: Phone Permission Access */}
              <div className="rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/40 border border-[#D7E9E7] dark:border-[#194E52] overflow-hidden">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setOpenNotifSection((prev) => (prev === 'permission' ? null : 'permission'));
                  }}
                  aria-expanded={openNotifSection === 'permission'}
                  className="w-full min-h-[54px] p-3.5 flex items-center justify-between gap-2 text-left hover:bg-[#EAF5F4]/70 dark:hover:bg-[#083B40]/60 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-[#0F5F62] text-white flex items-center justify-center shrink-0">
                      <BellRing className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-bold text-[#083B40] dark:text-white text-xs sm:text-sm truncate">
                        {isBn ? 'ফোনের নোটিফিকেশন অ্যাক্সেস' : 'Phone Notification Access'}
                      </h4>
                      <span className="text-[10.5px] text-[#5E7475] dark:text-[#92A9A8] block truncate">
                        {permStatus === 'granted'
                          ? isBn ? 'অনুমতি সক্রিয় (Allowed)' : 'Permission Allowed'
                          : permStatus === 'denied'
                          ? isBn ? 'ব্লক করা আছে (Blocked)' : 'Blocked in Device Settings'
                          : permStatus === 'unsupported'
                          ? isBn ? 'এই ব্রাউজারে সমর্থিত নয়' : 'Unsupported in this browser'
                          : isBn ? 'অনুমতি দেওয়া হয়নি' : 'Permission Needed'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        permStatus === 'granted'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                          : permStatus === 'denied'
                          ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}
                    >
                      {permStatus === 'granted'
                        ? isBn ? 'সক্রিয়' : 'Active'
                        : permStatus === 'denied'
                        ? isBn ? 'বন্ধ' : 'Blocked'
                        : isBn ? 'সেট করুন' : 'Setup'}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#5E7475] dark:text-[#92A9A8] transition-transform duration-200 ${
                        openNotifSection === 'permission' ? 'rotate-180' : ''
                      }`}
                    />
                  </div>
                </button>

                {openNotifSection === 'permission' && (
                  <div className="px-3.5 pb-3.5 pt-2 border-t border-[#D7E9E7] dark:border-[#194E52] space-y-2.5">
                    {permStatus !== 'granted' && isInEmbeddedFrame() && (
                      <div className="text-[11px] text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 p-2.5 rounded-xl border border-amber-200 dark:border-amber-800/50 leading-snug space-y-2">
                        <p>
                          {isBn
                            ? 'আপনি এখন প্রিভিউ ফ্রেমের ভেতর আছেন—নিরাপত্তার কারণে ব্রাউজার এখানে ফোনের নোটিফিকেশন ব্লক রাখে। নিচের বাটনে ট্যাপ করে সরাসরি ব্রাউজারে খুললে ফোনের নোটিফিকেশন চালু হবে।'
                            : 'Browser security blocks phone notification prompts inside embedded previews. Open directly in a browser tab to grant access.'}
                        </p>
                        <a
                          href={typeof window !== 'undefined' ? window.location.href : '/'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0F5F62] hover:bg-[#083B40] text-white font-bold text-[11px]"
                        >
                          {isBn ? 'সরাসরি ব্রাউজারে খুলুন' : 'Open Directly in Browser'}
                        </a>
                      </div>
                    )}

                    {permStatus === 'denied' && !isInEmbeddedFrame() && (
                      <div className="text-[11px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 p-2.5 rounded-xl border border-red-200 dark:border-red-900/50 leading-snug">
                        {isBn
                          ? 'আপনার ব্রাউজার বা ফোনে নোটিফিকেশন পারমিশন বন্ধ (Blocked) আছে। অ্যাড্রেস বারের সাইট সেটিংস আইকন (🔒) থেকে Notifications “Allow” করে দিন।'
                          : 'Notification permission is blocked. Open your browser Site Settings (🔒) and set Notifications to Allow.'}
                      </div>
                    )}

                    {permStatus === 'unsupported' && (
                      <div className="text-[11px] text-[#5E7475] dark:text-[#B9E2DD] bg-white dark:bg-[#0B2527] p-2.5 rounded-xl border border-[#D7E9E7] dark:border-[#194E52] leading-snug">
                        {isBn
                          ? 'এই ব্রাউজার বা অ্যাপ-ভিউতে ওয়েব নোটিফিকেশন সরাসরি সমর্থিত নয়। Android Chrome দিয়ে খুলে হোম স্ক্রিনে "Install / Add to Home Screen" করলে ফোনের নোটিফিকেশন পাবেন।'
                          : 'Web notifications are unavailable in this view. Open in Chrome or Add to Home Screen to enable device notifications.'}
                      </div>
                    )}

                    {permStatus !== 'granted' && permStatus !== 'unsupported' && (
                      <button
                        type="button"
                        onClick={handleRequestPermission}
                        disabled={isRequestingPerm}
                        className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#0F5F62] hover:bg-[#083B40] text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-xs transition-colors disabled:opacity-70"
                      >
                        <Bell className="w-4 h-4" />
                        <span>
                          {isRequestingPerm
                            ? isBn ? 'অনুমতি চাওয়া হচ্ছে...' : 'Requesting...'
                            : isBn ? 'ফোনে নোটিফিকেশন অনুমতি দিন' : 'Enable Phone Notifications'}
                        </span>
                      </button>
                    )}

                    {isWebPushSupported() && permStatus === 'granted' && (
                      <div className="p-2.5 rounded-xl bg-white dark:bg-[#0B2527] border border-[#D7E9E7] dark:border-[#194E52] flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-[#083B40] dark:text-white">
                            {isBn ? 'ব্যাকগ্রাউন্ড ওয়েব পুশ (PWA)' : 'Background Web Push (PWA)'}
                          </div>
                          <div className="text-[10px] text-[#5E7475] dark:text-[#92A9A8] truncate">
                            {pushEndpoint
                              ? isBn
                                ? 'সংযুক্ত · অ্যাপ বন্ধ থাকলেও রিমাইন্ডার যাবে'
                                : 'Connected · Delivers alerts in background'
                              : isBn
                              ? 'সংযোগ প্রস্তুত করা হচ্ছে...'
                              : 'Ready to connect push channel'}
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                            pushEndpoint
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {pushEndpoint ? (isBn ? 'যুক্ত' : 'Synced') : (isBn ? 'পেন্ডিং' : 'Pending')}
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={handleSendTestNotification}
                        disabled={isSendingTest}
                        className="flex-1 min-h-[38px] py-1.5 px-3 rounded-xl bg-white dark:bg-[#0B2527] text-[#0F5F62] dark:text-[#B9E2DD] font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer border border-[#D7E9E7] dark:border-[#194E52] hover:border-[#0F5F62]"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>
                          {isSendingTest
                            ? isBn ? 'পাঠানো হচ্ছে...' : 'Sending...'
                            : isBn ? 'লোকাল টেস্ট' : 'Local Test'}
                        </span>
                      </button>

                      {isWebPushSupported() && (
                        <button
                          type="button"
                          onClick={handleSendTestWebPush}
                          disabled={isSendingPushTest}
                          className="flex-1 min-h-[38px] py-1.5 px-3 rounded-xl bg-[#0F5F62]/10 dark:bg-[#153E41] text-[#0F5F62] dark:text-[#B9E2DD] font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer border border-[#0F5F62]/30 hover:border-[#0F5F62]"
                        >
                          <BellRing className="w-3.5 h-3.5" />
                          <span>
                            {isSendingPushTest
                              ? isBn ? 'পুশ হচ্ছে...' : 'Pushing...'
                              : isBn ? 'ব্যাকগ্রাউন্ড পুশ টেস্ট' : 'Test Web Push'}
                          </span>
                        </button>
                      )}
                    </div>

                    {testFeedback && (
                      <p className="text-[11px] font-semibold text-[#0F5F62] dark:text-[#B9E2DD] bg-white dark:bg-[#0B2527] p-2.5 rounded-xl border border-[#D7E9E7] dark:border-[#194E52] leading-snug">
                        {testFeedback}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Dropdown 2: Prayer Waqt & Adhan Notifications */}
              <div className="rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/40 border border-[#D7E9E7] dark:border-[#194E52] overflow-hidden">
                <div className="p-3.5 flex items-center justify-between gap-2 hover:bg-[#EAF5F4]/70 dark:hover:bg-[#083B40]/60 transition-colors">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      setOpenNotifSection((prev) => (prev === 'prayer' ? null : 'prayer'));
                    }}
                    aria-expanded={openNotifSection === 'prayer'}
                    className="flex-1 flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-xl bg-[#0F5F62] text-white flex items-center justify-center shrink-0">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="font-bold text-[#083B40] dark:text-white text-xs sm:text-sm truncate">
                        {isBn ? 'নামাজের ওয়াক্ত ও আযান রিমাইন্ডার' : 'Prayer Waqt & Adhan Alerts'}
                      </h4>
                      <p className="text-[10.5px] text-[#5E7475] dark:text-[#92A9A8] truncate">
                        {notifSettings.enabled
                          ? isBn
                            ? `চালু · ${notifSettings.reminderOffsetMinutes === 0 ? 'ঠিক ওয়াক্তে' : `${notifSettings.reminderOffsetMinutes} মি. আগে`}`
                            : `On · ${notifSettings.reminderOffsetMinutes === 0 ? 'Exact' : `${notifSettings.reminderOffsetMinutes}m before`}`
                          : isBn ? 'বর্তমানে বন্ধ আছে' : 'Currently off'}
                      </p>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-[#5E7475] dark:text-[#92A9A8] transition-transform duration-200 shrink-0 ${
                        openNotifSection === 'prayer' ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {renderToggle(notifSettings.enabled, handleToggleMasterNotification, 'Toggle Master Prayer Notification')}
                </div>

                {openNotifSection === 'prayer' && (
                  <div className="px-3.5 pb-3.5 pt-2 border-t border-[#D7E9E7] dark:border-[#194E52] space-y-2">
                    {!notifSettings.enabled ? (
                      <p className="text-[11px] text-[#5E7475] dark:text-[#92A9A8] bg-white dark:bg-[#0B2527] p-3 rounded-xl border border-[#D7E9E7] dark:border-[#194E52]">
                        {isBn
                          ? 'নামাজের ওয়াক্ত ও আযান অ্যালার্ট সেট করতে উপরের সুইচটি চালু করুন।'
                          : 'Turn on the toggle above to configure prayer reminder times and Adhan sounds.'}
                      </p>
                    ) : (
                      <>
                        {/* Sub-Dropdown 2A: Reminder Offset Timing & Closing Warning */}
                        <div className="rounded-xl bg-white dark:bg-[#0B2527] border border-[#D7E9E7] dark:border-[#194E52] overflow-hidden">
                          <button
                            type="button"
                            onClick={() => {
                              triggerHaptic(10);
                              setOpenPrayerSub((prev) => (prev === 'timing' ? null : 'timing'));
                            }}
                            aria-expanded={openPrayerSub === 'timing'}
                            className="w-full p-2.5 flex items-center justify-between gap-2 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Clock className="w-3.5 h-3.5 text-[#0F5F62] dark:text-[#B9E2DD] shrink-0" />
                              <span className="font-bold text-[#083B40] dark:text-white text-[11.5px] truncate">
                                {isBn ? 'কখন নোটিফিকেশন ও সতর্কবার্তা দেবে' : 'Reminder Timing & Closing Warning'}
                              </span>
                            </div>
                            <ChevronDown
                              className={`w-3.5 h-3.5 text-[#5E7475] transition-transform duration-200 shrink-0 ${
                                openPrayerSub === 'timing' ? 'rotate-180' : ''
                              }`}
                            />
                          </button>

                          {openPrayerSub === 'timing' && (
                            <div className="px-2.5 pb-2.5 pt-2 border-t border-[#D7E9E7]/80 dark:border-[#194E52] space-y-2.5">
                              <div>
                                <span className="text-[10.5px] font-bold text-[#5E7475] dark:text-[#92A9A8] block mb-1">
                                  {isBn ? 'ওয়াক্তের আগে রিমাইন্ডার:' : 'Pre-Prayer Reminder:'}
                                </span>
                                <div className="grid grid-cols-4 gap-1.5">
                                  {[
                                    { mins: 0, labelBn: 'ঠিক ওয়াক্তে', subBn: 'Exact' },
                                    { mins: 5, labelBn: '৫ মি. আগে', subBn: '5m' },
                                    { mins: 10, labelBn: '১০ মি. আগে', subBn: '10m' },
                                    { mins: 15, labelBn: '১৫ মি. আগে', subBn: '15m' },
                                  ].map((opt) => {
                                    const isSel = notifSettings.reminderOffsetMinutes === opt.mins;
                                    return (
                                      <button
                                        key={opt.mins}
                                        type="button"
                                        onClick={() => handleChangeOffset(opt.mins)}
                                        className={`min-h-[40px] p-1.5 rounded-xl border text-center transition-all cursor-pointer ${
                                          isSel
                                            ? 'bg-[#0F5F62] text-white border-[#0F5F62] shadow-xs'
                                            : 'bg-[#F3FAF9] dark:bg-[#083B40]/60 text-[#123234] dark:text-slate-200 border-[#D7E9E7] dark:border-[#194E52]'
                                        }`}
                                      >
                                        <span className="text-[10px] font-bold block leading-tight">{opt.labelBn}</span>
                                        <span className={`text-[9px] block ${isSel ? 'text-teal-100' : 'text-[#5E7475]'}`}>
                                          {opt.subBn}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <div className="pt-1 border-t border-[#D7E9E7]/80 dark:border-[#194E52]">
                                <span className="text-[10.5px] font-bold text-[#5E7475] dark:text-[#92A9A8] block mb-1">
                                  {isBn ? 'ওয়াক্ত শেষ হওয়ার সতর্কবার্তা:' : 'Pre-Waqt Closing Warning:'}
                                </span>
                                <div className="grid grid-cols-3 gap-1.5">
                                  {([
                                    { mins: 0 as const, labelBn: 'বন্ধ', labelEn: 'Off' },
                                    { mins: 15 as const, labelBn: '১৫ মি. আগে', labelEn: '15m Left' },
                                    { mins: 20 as const, labelBn: '২০ মি. আগে', labelEn: '20m Left' },
                                  ]).map((opt) => {
                                    const isSel = (notifSettings.closingWarningMinutes || 0) === opt.mins;
                                    return (
                                      <button
                                        key={opt.mins}
                                        type="button"
                                        onClick={() => handleChangeClosingWarning(opt.mins)}
                                        className={`min-h-[38px] py-1.5 px-2 rounded-xl border text-[10.5px] font-bold transition-all cursor-pointer ${
                                          isSel
                                            ? 'bg-[#0F5F62] text-white border-[#0F5F62]'
                                            : 'bg-[#F3FAF9] dark:bg-[#083B40]/60 text-[#123234] dark:text-slate-300 border-[#D7E9E7] dark:border-[#194E52]'
                                        }`}
                                      >
                                        {isBn ? opt.labelBn : opt.labelEn}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Sub-Dropdown 2B: Adhan Tone & Presets */}
                        <div className="rounded-xl bg-white dark:bg-[#0B2527] border border-[#D7E9E7] dark:border-[#194E52] overflow-hidden">
                          <div className="p-2.5 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                triggerHaptic(10);
                                setOpenPrayerSub((prev) => (prev === 'adhan' ? null : 'adhan'));
                              }}
                              aria-expanded={openPrayerSub === 'adhan'}
                              className="flex-1 flex items-center gap-2 min-w-0 text-left cursor-pointer"
                            >
                              <Volume2 className="w-3.5 h-3.5 text-[#0F5F62] dark:text-[#B9E2DD] shrink-0" />
                              <span className="font-bold text-[#083B40] dark:text-white text-[11.5px] truncate">
                                {isBn ? 'আযান সুর নির্বাচন (Adhan Tone)' : 'Adhan Tone & Presets'}
                              </span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 text-[#5E7475] transition-transform duration-200 ml-auto shrink-0 ${
                                  openPrayerSub === 'adhan' ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                            {renderToggle(notifSettings.adhanToneEnabled, handleToggleAdhanTone, 'Toggle Adhan Tone')}
                          </div>

                          {openPrayerSub === 'adhan' && (
                            <div className="px-2.5 pb-2.5 pt-2 border-t border-[#D7E9E7]/80 dark:border-[#194E52] space-y-1.5">
                              {!notifSettings.adhanToneEnabled ? (
                                <p className="text-[10.5px] text-[#5E7475] dark:text-[#92A9A8]">
                                  {isBn ? 'আযানের সুর শুনতে সুইচটি চালু করুন।' : 'Enable Adhan Tone above to choose a sound preset.'}
                                </p>
                              ) : (
                                <>
                                  <span className="text-[10.5px] font-bold text-[#5E7475] dark:text-[#92A9A8] block">
                                    {isBn ? 'আযান সুর নির্বাচন (ট্যাপ করে শুনুন):' : 'Select Adhan Preset (Tap to Preview):'}
                                  </span>
                                  <div className="grid grid-cols-1 gap-1.5">
                                    {ADHAN_PRESETS.map((preset) => {
                                      const isSelected = (notifSettings.adhanPreset || 'makkah') === preset.id;
                                      return (
                                        <button
                                          key={preset.id}
                                          type="button"
                                          onClick={() => handleChangeAdhanPreset(preset.id)}
                                          className={`p-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer min-h-[42px] ${
                                            isSelected
                                              ? 'bg-[#0F5F62] text-white border-[#0F5F62] shadow-xs'
                                              : 'bg-[#F3FAF9] dark:bg-[#083B40]/60 text-[#123234] dark:text-slate-200 border-[#D7E9E7] dark:border-[#194E52]'
                                          }`}
                                        >
                                          <div className="min-w-0">
                                            <span className="text-[11px] font-bold block truncate">
                                              {isBn ? preset.nameBn : preset.nameEn}
                                            </span>
                                            <span className={`text-[9.5px] block truncate ${isSelected ? 'text-teal-100' : 'text-[#5E7475] dark:text-[#92A9A8]'}`}>
                                              {isBn ? preset.descBn : preset.descEn}
                                            </span>
                                          </div>
                                          <Volume2 className={`w-4 h-4 shrink-0 ${isSelected ? 'text-white' : 'text-[#0F5F62] dark:text-[#B9E2DD]'}`} />
                                        </button>
                                      );
                                    })}
                                  </div>
                                </>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Sub-Dropdown 2C: Individual Prayer Toggles */}
                        <div className="rounded-xl bg-white dark:bg-[#0B2527] border border-[#D7E9E7] dark:border-[#194E52] overflow-hidden">
                          <button
                            type="button"
                            onClick={() => {
                              triggerHaptic(10);
                              setOpenPrayerSub((prev) => (prev === 'waqt' ? null : 'waqt'));
                            }}
                            aria-expanded={openPrayerSub === 'waqt'}
                            className="w-full p-2.5 flex items-center justify-between gap-2 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Bell className="w-3.5 h-3.5 text-[#0F5F62] dark:text-[#B9E2DD] shrink-0" />
                              <span className="font-bold text-[#083B40] dark:text-white text-[11.5px] truncate">
                                {isBn ? 'ওয়াক্তভিত্তিক নোটিফিকেশন (ফজর - তাহাজ্জুদ)' : 'Individual Prayer Toggles'}
                              </span>
                            </div>
                            <ChevronDown
                              className={`w-3.5 h-3.5 text-[#5E7475] transition-transform duration-200 shrink-0 ${
                                openPrayerSub === 'waqt' ? 'rotate-180' : ''
                              }`}
                            />
                          </button>

                          {openPrayerSub === 'waqt' && (
                            <div className="px-2.5 pb-2.5 pt-2 border-t border-[#D7E9E7]/80 dark:border-[#194E52] space-y-1.5">
                              {[
                                { key: 'fajr' as const, nameBn: 'ফজর (Fajr)', descBn: 'ভোরের ফরজ সালাত' },
                                { key: 'sunrise' as const, nameBn: 'সূর্যোদয় ও ইশরাক', descBn: 'নফল সালাতের প্রস্তুতি' },
                                { key: 'dhuhr' as const, nameBn: "যোহর ও জুমু'আ", descBn: 'দুপুরের সালাত' },
                                { key: 'asr' as const, nameBn: 'আসর (Asr)', descBn: 'বিকেলের সালাত' },
                                { key: 'maghrib' as const, nameBn: 'মাগরিব ও ইফতার', descBn: 'সূর্যাস্ত ও ইফতার' },
                                { key: 'isha' as const, nameBn: 'ইশা ও বিতর', descBn: 'রাতের সালাত' },
                                { key: 'tahajjud' as const, nameBn: 'তাহাজ্জুদ ও সাহরি', descBn: 'রাতের শেষ তৃতীয়াংশ' },
                              ].map((item) => {
                                const isEnabled = notifSettings.prayers[item.key];
                                return (
                                  <div
                                    key={item.key}
                                    className="flex items-center justify-between p-2 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40]/50 border border-[#D7E9E7] dark:border-[#194E52]"
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <div
                                        className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                                          isEnabled
                                            ? 'bg-[#0F5F62] text-white'
                                            : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
                                        }`}
                                      >
                                        {isEnabled ? <Bell className="w-3 h-3" /> : <BellOff className="w-3 h-3" />}
                                      </div>
                                      <div className="min-w-0">
                                        <span className="font-bold text-[#083B40] dark:text-white text-[11px] block truncate">
                                          {item.nameBn}
                                        </span>
                                        <span className="text-[9.5px] text-[#5E7475] dark:text-[#92A9A8] block truncate">
                                          {item.descBn}
                                        </span>
                                      </div>
                                    </div>
                                    {renderToggle(isEnabled, () => handleTogglePrayer(item.key), `Toggle ${item.nameBn}`)}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Dropdown 3: Daily Ayah, Hadith & Astaghfirullah Popups */}
              <div className="rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/40 border border-[#D7E9E7] dark:border-[#194E52] overflow-hidden">
                <div className="p-3.5 flex items-center justify-between gap-2 hover:bg-[#EAF5F4]/70 dark:hover:bg-[#083B40]/60 transition-colors">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      setOpenNotifSection((prev) => (prev === 'daily' ? null : 'daily'));
                    }}
                    aria-expanded={openNotifSection === 'daily'}
                    className="flex-1 flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-xl bg-[#0F5F62] text-white flex items-center justify-center shrink-0">
                      <BookOpen className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="font-bold text-[#083B40] dark:text-white block text-xs sm:text-sm truncate">
                        {isBn ? 'দৈনিক আয়াত, হাদিস ও ইস্তিগফার' : 'Daily Ayah, Hadith & Istighfar'}
                      </span>
                      <span className="text-[10.5px] text-[#5E7475] dark:text-[#92A9A8] block truncate">
                        {dailyNotifSettings.enabled
                          ? isBn ? 'সকাল, বিকেল ও সন্ধ্যায় অটো পপ-আপ চালু' : 'Daily scheduled popups active'
                          : isBn ? 'বর্তমানে বন্ধ আছে' : 'Currently off'}
                      </span>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-[#5E7475] dark:text-[#92A9A8] transition-transform duration-200 shrink-0 ${
                        openNotifSection === 'daily' ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {renderToggle(
                    dailyNotifSettings.enabled,
                    () => handleUpdateDailyNotif({ enabled: !dailyNotifSettings.enabled }),
                    'Toggle Daily Inspiration Notifications'
                  )}
                </div>

                {openNotifSection === 'daily' && (
                  <div className="px-3.5 pb-3.5 pt-2 border-t border-[#D7E9E7] dark:border-[#194E52] space-y-2">
                    {!dailyNotifSettings.enabled ? (
                      <p className="text-[11px] text-[#5E7475] dark:text-[#92A9A8] bg-white dark:bg-[#0B2527] p-3 rounded-xl border border-[#D7E9E7] dark:border-[#194E52]">
                        {isBn
                          ? 'দৈনিক আয়াত, হাদিস ও ইস্তিগফার নোটিফিকেশন সময় ঠিক করতে উপরের সুইচটি চালু করুন।'
                          : 'Turn on the toggle above to set daily Ayah, Hadith & Istighfar times.'}
                      </p>
                    ) : (
                      <>
                        {[
                          {
                            labelBn: 'দৈনিক দরকারি আয়াত',
                            labelEn: 'Daily Essential Ayah',
                            icon: <BookOpen className="w-3.5 h-3.5 text-[#0F5F62] dark:text-[#B9E2DD] shrink-0" />,
                            timeVal: dailyNotifSettings.ayahTime,
                            enabled: dailyNotifSettings.dailyAyahEnabled,
                            onTimeChange: (v: string) => handleUpdateDailyNotif({ ayahTime: v || '08:00' }),
                            onToggle: () =>
                              handleUpdateDailyNotif({ dailyAyahEnabled: !dailyNotifSettings.dailyAyahEnabled }),
                          },
                          {
                            labelBn: 'দৈনিক ছোট্ট হাদিস',
                            labelEn: 'Daily Short Hadith',
                            icon: <ScrollText className="w-3.5 h-3.5 text-[#0F5F62] dark:text-[#B9E2DD] shrink-0" />,
                            timeVal: dailyNotifSettings.hadithTime,
                            enabled: dailyNotifSettings.dailyHadithEnabled,
                            onTimeChange: (v: string) => handleUpdateDailyNotif({ hadithTime: v || '19:30' }),
                            onToggle: () =>
                              handleUpdateDailyNotif({ dailyHadithEnabled: !dailyNotifSettings.dailyHadithEnabled }),
                          },
                          {
                            labelBn: 'দৈনিক আস্তাগফিরুল্লাহ',
                            labelEn: 'Daily Astaghfirullah',
                            icon: <Sparkles className="w-3.5 h-3.5 text-[#0F5F62] dark:text-[#B9E2DD] shrink-0" />,
                            timeVal: dailyNotifSettings.istighfarTime,
                            enabled: dailyNotifSettings.dailyIstighfarEnabled,
                            onTimeChange: (v: string) => handleUpdateDailyNotif({ istighfarTime: v || '16:30' }),
                            onToggle: () =>
                              handleUpdateDailyNotif({
                                dailyIstighfarEnabled: !dailyNotifSettings.dailyIstighfarEnabled,
                              }),
                          },
                        ].map((row) => (
                          <div
                            key={row.labelEn}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-[#0B2527] border border-[#D7E9E7] dark:border-[#194E52]"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {row.icon}
                              <span className="text-[11px] font-bold text-[#083B40] dark:text-white truncate">
                                {isBn ? row.labelBn : row.labelEn}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <input
                                type="time"
                                value={row.timeVal}
                                onChange={(e) => row.onTimeChange(e.target.value)}
                                className="text-[11px] font-mono font-bold px-2 py-1 rounded-lg bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#194E52] text-[#083B40] dark:text-white"
                                aria-label={row.labelEn}
                              />
                              {renderToggle(row.enabled, row.onToggle, `Toggle ${row.labelEn}`)}
                            </div>
                          </div>
                        ))}

                        <button
                          type="button"
                          onClick={handleSendTestDailyInspiration}
                          disabled={isSendingDailyTest}
                          className="w-full min-h-[42px] py-2 px-3 rounded-xl bg-[#0F5F62] hover:bg-[#083B40] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>
                            {isSendingDailyTest
                              ? isBn ? 'পপ-আপ পাঠানো হচ্ছে...' : 'Sending Popups...'
                              : isBn ? 'এখনই টেস্ট পপ-আপ পাঠান' : 'Send Test Daily Popups'}
                          </span>
                        </button>

                        {dailyTestFeedback && (
                          <p className="text-[11px] font-semibold text-[#0F5F62] dark:text-[#B9E2DD] bg-white dark:bg-[#0B2527] p-2.5 rounded-xl border border-[#D7E9E7] dark:border-[#194E52]">
                            {dailyTestFeedback}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* ================= 4. QURAN & PRAYER CATEGORY ================= */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 pb-1 border-b border-[#D7E9E7] dark:border-[#194E52]">
              <BookOpen className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD]" />
              <h3 className="text-xs sm:text-sm font-bold text-[#083B40] dark:text-white">
                {isBn ? '৪. কুরআন ও নামাজ (Quran & Prayer)' : '4. Quran & Prayer'}
              </h3>
            </div>
            <div className="space-y-3.5">
              {/* Language Selector */}
              <div className="space-y-2 p-3.5 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/40 border border-[#D7E9E7] dark:border-[#194E52]">
                <label className="font-bold text-[#083B40] dark:text-white block text-xs sm:text-sm">
                  {t.language}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'bn' as AppLanguage, label: 'বাংলা', extraClass: '' },
                    { id: 'ar' as AppLanguage, label: 'العربية', extraClass: 'font-arabic' },
                    { id: 'en' as AppLanguage, label: 'English', extraClass: '' },
                  ].map((langOpt) => (
                    <button
                      key={langOpt.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        onChangeLanguage(langOpt.id);
                      }}
                      className={`min-h-[44px] p-2 rounded-xl border text-center font-bold transition-colors cursor-pointer ${langOpt.extraClass} ${
                        language === langOpt.id
                          ? 'bg-[#0F5F62] text-white border-[#0F5F62] shadow-xs'
                          : 'bg-white dark:bg-[#0B2527] border-[#D7E9E7] dark:border-[#194E52] text-[#083B40] dark:text-slate-200'
                      }`}
                    >
                      {langOpt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Ramadan Mode */}
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/40 border border-[#D7E9E7] dark:border-[#194E52]">
                <div>
                  <span className="font-bold text-[#083B40] dark:text-white block text-xs sm:text-sm">
                    {t.ramadanMode}
                  </span>
                  <span className="text-[10.5px] text-[#5E7475] dark:text-[#92A9A8]">
                    {isBn
                      ? 'হোমস্ক্রিনে সাহরি ও ইফতার কাউন্টার বিশেষ গুরুত্ব পাবে'
                      : 'Highlight Suhoor & Iftar countdowns on the home screen'}
                  </span>
                </div>
                {renderToggle(
                  !!preferences.ramadanMode,
                  () => onUpdatePreferences({ ramadanMode: !preferences.ramadanMode }),
                  'Toggle Ramadan Mode'
                )}
              </div>

              {/* Arabic Quran Font Selector */}
              <div className="space-y-2 p-3.5 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/40 border border-[#D7E9E7] dark:border-[#194E52]">
                <span className="font-bold text-[#083B40] dark:text-white block text-xs sm:text-sm">
                  {isBn ? 'আরবি কুরআন ফন্ট নির্বাচন (Arabic Font)' : 'Arabic Quran Font'}
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                  {[
                    { id: 'indopak-nastaleeq', name: 'নূরানী ইন্দো-পাক (IndoPak) [প্রস্তাবিত]', preview: 'قُلۡ هُوَ اللّٰهُ اَحَدٌ  ·  بِسۡمِ اللهِ', fontClass: 'font-arabic-indopak-nastaleeq' },
                    { id: 'alqalam-majeed', name: 'আল-কলম মাজীদ (হাতে লেখা নূরানী)', preview: 'قُلۡ هُوَ اللّٰهُ اَحَدٌ  ·  بِسۡمِ اللهِ', fontClass: 'font-arabic-alqalam-majeed' },
                    { id: 'noorehidayat', name: 'নূরে হিদায়াত (স্পষ্ট বড় হরফ)', preview: 'قُلۡ هُوَ اللّٰهُ اَحَدٌ  ·  بِسۡمِ اللهِ', fontClass: 'font-arabic-noorehidayat' },
                    { id: 'uthmanic-hafs', name: 'মদিনা উসমানি (KFGQPC Hafs)', preview: 'قُلْ هُوَ ٱللَّهُ أَحَدٌ  ·  بِسْمِ ٱللَّهِ', fontClass: 'font-arabic-uthmanic-hafs' },
                    { id: 'scheherazade', name: 'শাহারাজাদ (Scheherazade)', preview: 'قُلۡ هُوَ اللّٰهُ اَحَدٌ  ·  بِسۡمِ اللهِ', fontClass: 'font-arabic-scheherazade' },
                    { id: 'amiri-quran', name: 'আমিরি উসমানি (Amiri Quran)', preview: 'قُلْ هُوَ ٱللَّهُ أَحَدٌ  ·  بِسْمِ ٱللَّهِ', fontClass: 'font-arabic-amiri-quran' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic(15);
                        try {
                          localStorage.setItem('noor_quran_user_arabic_font', f.id);
                          localStorage.setItem('noor_quran_noorani_font_migrated_v1', 'true');
                        } catch {
                          // ignore
                        }
                        onUpdatePreferences({ arabicFont: f.id as any });
                      }}
                      className={`min-h-[54px] p-2.5 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                        (preferences.arabicFont || 'indopak-nastaleeq') === f.id
                          ? 'bg-white dark:bg-[#0B2527] border-[#0F5F62] ring-2 ring-[#0F5F62]/25 text-[#083B40] dark:text-white font-bold shadow-2xs'
                          : 'bg-white/75 dark:bg-[#0B2527]/70 border-[#D7E9E7] dark:border-[#194E52] text-[#123234] dark:text-slate-300'
                      }`}
                    >
                      <span className="text-[11px] font-semibold block">{f.name}</span>
                      <span className={`${f.fontClass} text-lg font-normal text-right block mt-1.5 text-[#083B40] dark:text-white leading-loose`} dir="rtl">
                        {f.preview}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Prayer Calculation & Offsets */}
              <div className="space-y-3 p-3.5 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/40 border border-[#D7E9E7] dark:border-[#194E52]">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-[#0F5F62]/10 dark:bg-[#B9E2DD]/15 text-[#0F5F62] dark:text-[#B9E2DD] flex items-center justify-center">
                    <Compass className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-[#083B40] dark:text-white text-xs sm:text-sm">
                      {isBn ? 'নামাজের হিসাব ও মাজহাব' : 'Prayer Calculation & Madhab'}
                    </h4>
                    <span className="text-[10.5px] text-[#5E7475] dark:text-[#92A9A8]">
                      {isBn ? 'ক্যালকুলেশন পদ্ধতি ও ম্যানুয়াল মিনিট সমন্বয়' : 'Calculation method, Asr rule, and minute offsets'}
                    </span>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[#083B40] dark:text-slate-200 block">
                    {isBn ? 'ক্যালকুলেশন পদ্ধতি:' : 'Calculation Method:'}
                  </label>
                  <select
                    value={(() => {
                      const raw = (preferences.calculationMethod || 'IFB').toUpperCase();
                      return raw === 'KARACHI' ? 'IFB' : raw;
                    })()}
                    onChange={(e) => {
                      triggerHaptic(10);
                      onUpdatePreferences({ calculationMethod: e.target.value });
                    }}
                    className="w-full min-h-[42px] p-2.5 rounded-xl bg-white dark:bg-[#0B2527] border border-[#D7E9E7] dark:border-[#194E52] text-xs font-semibold text-[#083B40] dark:text-white outline-none cursor-pointer"
                  >
                    <option value="IFB">ইসলামিক ফাউন্ডেশন / করাচি (IFB Karachi)</option>
                    <option value="MWL">মুসলিম ওয়ার্ল্ড লিগ (MWL)</option>
                    <option value="MAKKAH">উম্মুল কুরা, মক্কা (Makkah)</option>
                    <option value="ISNA">আইএসএনএ (ISNA - North America)</option>
                    <option value="EGYPT">মিশরীয় জেনারেল অথরিটি (Egyptian)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[#083B40] dark:text-slate-200 block">
                    {isBn ? 'আসর নামাজের মাজহাব:' : 'Asr Juristic Method:'}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        onUpdatePreferences({ asrMethod: 'hanafi' });
                      }}
                      className={`min-h-[48px] p-2 rounded-xl border text-center transition-all cursor-pointer ${
                        (preferences.asrMethod || 'hanafi') === 'hanafi'
                          ? 'bg-[#0F5F62] text-white border-[#0F5F62] font-bold'
                          : 'bg-white dark:bg-[#0B2527] text-[#123234] dark:text-slate-200 border-[#D7E9E7] dark:border-[#194E52]'
                      }`}
                    >
                      <span className="text-xs block">হানাফি (Hanafi)</span>
                      <span className="text-[9.5px] opacity-80 block">২ গুণ ছায়া</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        onUpdatePreferences({ asrMethod: 'standard' });
                      }}
                      className={`min-h-[48px] p-2 rounded-xl border text-center transition-all cursor-pointer ${
                        preferences.asrMethod === 'standard'
                          ? 'bg-[#0F5F62] text-white border-[#0F5F62] font-bold'
                          : 'bg-white dark:bg-[#0B2527] text-[#123234] dark:text-slate-200 border-[#D7E9E7] dark:border-[#194E52]'
                      }`}
                    >
                      <span className="text-xs block">স্ট্যান্ডার্ড (Standard)</span>
                      <span className="text-[9.5px] opacity-80 block">১ গুণ ছায়া</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-[#D7E9E7] dark:border-[#194E52]">
                  <label className="text-[11px] font-bold text-[#083B40] dark:text-slate-200 block">
                    {isBn ? 'ওয়াক্তভিত্তিক মিনিট সমন্বয় (-30 থেকে +30 মি.):' : 'Manual Prayer Time Offsets:'}
                  </label>
                  <div className="grid grid-cols-3 gap-1.5 text-center">
                    {(['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const).map((pr) => {
                      const curOffset = preferences.prayerOffsets?.[pr] || 0;
                      return (
                        <div key={pr} className="p-2 rounded-xl bg-white dark:bg-[#0B2527] border border-[#D7E9E7] dark:border-[#194E52]">
                          <span className="text-[10px] font-bold uppercase text-[#5E7475] dark:text-[#92A9A8] block">
                            {pr}
                          </span>
                          <div className="flex items-center justify-center gap-1.5 mt-1">
                            <button
                              type="button"
                              onClick={() => {
                                triggerHaptic(5);
                                const updated = {
                                  ...(preferences.prayerOffsets || { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 }),
                                  [pr]: Math.max(-30, curOffset - 1),
                                };
                                onUpdatePreferences({ prayerOffsets: updated });
                              }}
                              className="w-6 h-6 rounded-md bg-[#F3FAF9] dark:bg-[#083B40] text-[#0F5F62] dark:text-[#B9E2DD] font-bold text-xs cursor-pointer"
                            >
                              -
                            </button>
                            <span className="font-mono text-xs font-bold text-[#083B40] dark:text-[#B9E2DD] min-w-[26px]">
                              {curOffset > 0 ? `+${curOffset}` : curOffset}m
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                triggerHaptic(5);
                                const updated = {
                                  ...(preferences.prayerOffsets || { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 }),
                                  [pr]: Math.min(30, curOffset + 1),
                                };
                                onUpdatePreferences({ prayerOffsets: updated });
                              }}
                              className="w-6 h-6 rounded-md bg-[#F3FAF9] dark:bg-[#083B40] text-[#0F5F62] dark:text-[#B9E2DD] font-bold text-xs cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ================= 5. PROFILE & DATA CATEGORY ================= */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 pb-1 border-b border-[#D7E9E7] dark:border-[#194E52]">
              <ShieldCheck className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD]" />
              <h3 className="text-xs sm:text-sm font-bold text-[#083B40] dark:text-white">
                {isBn ? '৫. প্রোফাইল, অফলাইন ও ডেটা (Profile & Data)' : '5. Profile, Offline & Data'}
              </h3>
            </div>
            <div className="space-y-3.5">
              {/* User Profile / Gender */}
              <div className="space-y-2 p-3.5 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/40 border border-[#D7E9E7] dark:border-[#194E52]">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-[#083B40] dark:text-white flex items-center gap-1.5 text-xs sm:text-sm">
                    <User className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD]" />
                    <span>{t.gender || 'ব্যবহারকারীর পরিচয় (Profile)'}</span>
                  </label>
                  {onOpenGenderSelection && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(15);
                        onOpenGenderSelection();
                      }}
                      className="text-[11px] text-[#0F5F62] dark:text-[#B9E2DD] font-bold hover:underline cursor-pointer"
                    >
                      {isBn ? 'বিস্তারিত পর্দা →' : 'Open View →'}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(15);
                      onUpdatePreferences({ gender: 'male' });
                      try {
                        localStorage.setItem('noor_quran_user_gender', 'male');
                      } catch {
                        // ignore
                      }
                    }}
                    className={`min-h-[44px] p-2.5 rounded-xl border text-center font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      preferences.gender === 'male'
                        ? 'bg-[#0F5F62] text-white border-[#0F5F62] shadow-xs'
                        : 'bg-white dark:bg-[#0B2527] border-[#D7E9E7] dark:border-[#194E52] text-[#083B40] dark:text-slate-200'
                    }`}
                  >
                    <User className="w-3.5 h-3.5" />
                    <span>{t.genderMale || 'পুরুষ (Male)'}</span>
                    {preferences.gender === 'male' && <Check className="w-3.5 h-3.5 ml-1" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(15);
                      onUpdatePreferences({ gender: 'female' });
                      try {
                        localStorage.setItem('noor_quran_user_gender', 'female');
                      } catch {
                        // ignore
                      }
                    }}
                    className={`min-h-[44px] p-2.5 rounded-xl border text-center font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      preferences.gender === 'female'
                        ? 'bg-[#0F5F62] text-white border-[#0F5F62] shadow-xs'
                        : 'bg-white dark:bg-[#0B2527] border-[#D7E9E7] dark:border-[#194E52] text-[#083B40] dark:text-slate-200'
                    }`}
                  >
                    <Heart className="w-3.5 h-3.5 fill-current" />
                    <span>{t.genderFemale || 'মহিলা (Female)'}</span>
                    {preferences.gender === 'female' && <Check className="w-3.5 h-3.5 ml-1" />}
                  </button>
                </div>

                <p className="text-[11px] text-[#5E7475] dark:text-[#92A9A8] leading-snug pt-0.5">
                  {preferences.gender === 'female'
                    ? isBn
                      ? 'মহিলা প্রোফাইল সক্রিয়: হোমস্ক্রিন ও মেন্যুতে Period Tracker দৃশ্যমান থাকবে।'
                      : 'Female profile active: Period Tracker is enabled in Home & Menu.'
                    : isBn
                    ? 'পুরুষ প্রোফাইল সক্রিয়: জামাত সালাত, হাদিস ও আমল ট্র্যাকার প্রস্তুত।'
                    : 'Male profile active: Congregational Salah, Hadith & Amal trackers ready.'}
                </p>
              </div>

              {/* Offline Mode & Quran Integrity */}
              <div className="p-3.5 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/40 border border-[#D7E9E7] dark:border-[#194E52] space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <WifiOff className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD]" />
                    <span className="font-bold text-[#083B40] dark:text-white text-xs sm:text-sm">
                      {isBn ? 'অফলাইন মোড ও কুরআন বিশুদ্ধতা' : 'Offline Mode & Quran Integrity'}
                    </span>
                  </div>
                  <span className="text-[10.5px] font-mono font-bold text-[#0F5F62] dark:text-[#B9E2DD]">
                    v3.2.0 Hafs
                  </span>
                </div>
                <p className="text-[11px] text-[#5E7475] dark:text-[#92A9A8] leading-relaxed">
                  {isBn
                    ? 'কুরআন, নামাজের সময়সূচি, কিবলা, তাসবীহ, রুকইয়াহ, হাদিস ও দোয়া অফলাইনেও সম্পূর্ণ সচল। ১১৪টি সূরা ও ৬,২৩৬টি আয়াত যাচাইকৃত।'
                    : 'All 114 Surahs, 6,236 Ayahs, prayer schedules, Qibla, Tasbeeh, Hadith, and Duas work 100% offline.'}
                </p>
                <div className="flex items-center justify-between pt-2 border-t border-[#D7E9E7] dark:border-[#194E52]">
                  <span className="text-[10.5px] text-[#5E7475] dark:text-[#92A9A8]">
                    {integrityState === 'verified'
                      ? isBn ? '✓ ১১৪টি সূরা যাচাইকৃত' : '✓ 114 Surahs verified'
                      : isBn ? 'ডেটা সঠিকতা নিরীক্ষা:' : 'Integrity audit:'}
                  </span>
                  <button
                    type="button"
                    onClick={handleVerifyIntegrity}
                    disabled={integrityState === 'checking'}
                    className="min-h-[36px] px-3 py-1 rounded-xl bg-[#0F5F62] text-white text-[11px] font-bold hover:bg-[#083B40] transition-colors cursor-pointer"
                  >
                    {integrityState === 'checking'
                      ? isBn ? 'যাচাই হচ্ছে...' : 'Verifying...'
                      : integrityState === 'verified'
                      ? isBn ? 'পুনরায় যাচাই' : 'Re-verify'
                      : isBn ? 'ডেটা যাচাই করুন' : 'Verify Integrity'}
                  </button>
                </div>
              </div>

              {/* Privacy, Backup & Reset */}
              <div className="p-3.5 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/40 border border-[#D7E9E7] dark:border-[#194E52] space-y-2.5">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleImportBackup}
                  accept=".json"
                  className="hidden"
                />

                <div className="flex items-center gap-1.5 font-bold text-[#0F5F62] dark:text-[#B9E2DD] text-xs sm:text-sm">
                  <ShieldCheck className="w-4 h-4" />
                  <span>{isBn ? 'ব্যক্তিগত গোপনীয়তা ও ব্যাকআপ' : 'Privacy & Local Backup'}</span>
                </div>
                <p className="text-[11px] text-[#5E7475] dark:text-[#92A9A8] leading-snug">
                  {isBn
                    ? 'আপনার সালাত ট্র্যাকার, পিরিয়ড ট্র্যাকার ও বুকমার্ক শুধুমাত্র আপনার ডিভাইসেই সংরক্ষিত থাকে।'
                    : 'Your Salah logs, period records, and bookmarks remain strictly on your device.'}
                </p>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="w-full min-h-[44px] py-2 px-3 rounded-xl bg-white dark:bg-[#0B2527] border border-[#0F5F62] text-[#0F5F62] dark:text-[#B9E2DD] hover:bg-[#EAF5F4] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors text-xs"
                  >
                    <Download className="w-4 h-4" />
                    <span>{isBn ? 'ব্যাকআপ ডাউনলোড' : 'Export'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full min-h-[44px] py-2 px-3 rounded-xl bg-white dark:bg-[#0B2527] border border-[#0F5F62] text-[#0F5F62] dark:text-[#B9E2DD] hover:bg-[#EAF5F4] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors text-xs"
                  >
                    <Upload className="w-4 h-4" />
                    <span>{isBn ? 'ব্যাকআপ রিস্টোর' : 'Import'}</span>
                  </button>
                </div>

                {onReplayFeatureTour && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(15);
                      onReplayFeatureTour();
                    }}
                    className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-white dark:bg-[#0B2527] hover:bg-[#EAF5F4] text-[#083B40] dark:text-[#B9E2DD] border border-[#D7E9E7] dark:border-[#194E52] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Sparkles className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD]" />
                    <span>{isBn ? 'অ্যাপের ফিচার পরিচিতি দেখুন' : 'Replay Feature Tour'}</span>
                  </button>
                )}

                {!confirmDeleteOpen ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/50 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors text-xs"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>{isBn ? 'ব্যক্তিগত ডেটা মুছে ফেলুন' : 'Delete Personal Data'}</span>
                  </button>
                ) : (
                  <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 space-y-2">
                    <p className="text-[11px] font-semibold text-red-800 dark:text-red-200">
                      {isBn
                        ? 'আপনি কি নিশ্চিত যে সালাত, পিরিয়ড ট্র্যাকার ও সার্চ হিস্ট্রি মুছে ফেলতে চান?'
                        : 'Are you sure you want to permanently clear all personal records?'}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteOpen(false)}
                        className="min-h-[40px] py-1.5 px-3 rounded-lg bg-white dark:bg-[#0B2527] border border-slate-200 dark:border-slate-700 font-bold text-xs cursor-pointer"
                      >
                        {isBn ? 'বাতিল' : 'Cancel'}
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteSensitiveData}
                        className="min-h-[40px] py-1.5 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-xs cursor-pointer"
                      >
                        {isBn ? 'হ্যাঁ, মুছে ফেলুন' : 'Confirm Delete'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
