import React, { useState, useEffect, useMemo, useRef } from 'react';
import { AppLanguage } from '../types';
import {
  CheckCircle2,
  XCircle,
  Calendar,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Check,
  History,
  Edit2,
  RotateCcw,
  Info,
} from 'lucide-react';
import { triggerHaptic } from '../utils/audioPlayer';
import { toBn } from '../utils/prayerTimes';

export interface NamazTrackerProps {
  language: AppLanguage;
}

export type WaqtKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type WaqtStatus = 'prayed' | 'missed' | 'none';

export interface DayNamazRecord {
  dateStr: string; // YYYY-MM-DD
  fajr?: WaqtStatus;
  dhuhr?: WaqtStatus;
  asr?: WaqtStatus;
  maghrib?: WaqtStatus;
  isha?: WaqtStatus;
  tahajjud?: boolean;
}

export const STORAGE_KEY_NAMAZ_LOG = 'noor_quran_namaz_tracker_log_v2';
export const STORAGE_KEY_QAZA_COUNT = 'noor_quran_namaz_qaza_repaid_v2';
export const STORAGE_KEY_QAZA_REPAID_BY_WAQT = 'noor_quran_namaz_qaza_repaid_by_waqt_v2';
export const STORAGE_KEY_TRACKING_START_DATE = 'noor_quran_namaz_tracking_start_date';
export const STORAGE_KEY_TRACKING_INITIALIZED = 'noor_quran_namaz_tracking_initialized';
export const STORAGE_KEY_HISTORICAL_QAZA = 'noor_quran_historical_qaza_backlog_v1';

export type HistoricalQazaMap = Record<WaqtKey | 'witr', number>;

const DEFAULT_HISTORICAL_QAZA: HistoricalQazaMap = {
  fajr: 0,
  dhuhr: 0,
  asr: 0,
  maghrib: 0,
  isha: 0,
  witr: 0,
};

export const hasRecordedPrayer = (dayRecord?: DayNamazRecord): boolean => {
  if (!dayRecord) return false;
  return (
    dayRecord.fajr === 'prayed' ||
    dayRecord.fajr === 'missed' ||
    dayRecord.dhuhr === 'prayed' ||
    dayRecord.dhuhr === 'missed' ||
    dayRecord.asr === 'prayed' ||
    dayRecord.asr === 'missed' ||
    dayRecord.maghrib === 'prayed' ||
    dayRecord.maghrib === 'missed' ||
    dayRecord.isha === 'prayed' ||
    dayRecord.isha === 'missed' ||
    !!dayRecord.tahajjud
  );
};

export const getEarliestRecordedDate = (allLogs: Record<string, DayNamazRecord>): string | null => {
  const dates = Object.keys(allLogs)
    .filter((dStr) => hasRecordedPrayer(allLogs[dStr]))
    .sort();
  return dates.length > 0 ? dates[0] : null;
};

const WAQT_LIST: { id: WaqtKey; nameBn: string; nameEn: string; nameAr: string; rakatsBn: string; rakatsEn: string }[] = [
  { id: 'fajr', nameBn: 'ফজর', nameEn: 'Fajr', nameAr: 'الفجر', rakatsBn: '২ রাকাত ফরজ', rakatsEn: '2 Rakats Fard' },
  { id: 'dhuhr', nameBn: 'যোহর', nameEn: 'Dhuhr', nameAr: 'الظهر', rakatsBn: '৪ রাকাত ফরজ', rakatsEn: '4 Rakats Fard' },
  { id: 'asr', nameBn: 'আসর', nameEn: 'Asr', nameAr: 'العصر', rakatsBn: '৪ রাকাত ফরজ', rakatsEn: '4 Rakats Fard' },
  { id: 'maghrib', nameBn: 'মাগরিব', nameEn: 'Maghrib', nameAr: 'المغرب', rakatsBn: '৩ রাকাত ফরজ', rakatsEn: '3 Rakats Fard' },
  { id: 'isha', nameBn: 'ইশা', nameEn: 'Isha', nameAr: 'العشاء', rakatsBn: '৪ রাকাত ফরজ', rakatsEn: '4 Rakats Fard' },
];

export const NamazTracker: React.FC<NamazTrackerProps> = ({ language }) => {
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());

  // Namaz Log: Record<dateStr, DayNamazRecord>
  const [logs, setLogs] = useState<Record<string, DayNamazRecord>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_NAMAZ_LOG);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return {};
  });

  // Repaid Qaza counts waqt-by-waqt (Fajr, Dhuhr, Asr, Maghrib, Isha)
  const [repaidByWaqt, setRepaidByWaqt] = useState<Record<WaqtKey, number>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_QAZA_REPAID_BY_WAQT);
      if (saved) return JSON.parse(saved);
      const oldVal = Number(localStorage.getItem(STORAGE_KEY_QAZA_COUNT)) || 0;
      if (oldVal > 0) {
        return { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 };
      }
    } catch {
      // ignore
    }
    return { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 };
  });

  const [showWaqtRepaySelector, setShowWaqtRepaySelector] = useState(false);
  const [repayFeedback, setRepayFeedback] = useState<string | null>(null);

  // Historical / Lifetime Qaza Backlog (past years/months before tracking started)
  const [historicalQaza, setHistoricalQaza] = useState<HistoricalQazaMap>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_HISTORICAL_QAZA);
      if (saved) return { ...DEFAULT_HISTORICAL_QAZA, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_HISTORICAL_QAZA;
  });
  const [showHistoricalCalc, setShowHistoricalCalc] = useState(false);
  const [calcYears, setCalcYears] = useState<number>(0);
  const [calcMonths, setCalcMonths] = useState<number>(1);
  const [calcMode, setCalcMode] = useState<'add' | 'set'>('add');

  const totalHistoricalRemaining = useMemo(() => {
    return Object.values(historicalQaza).reduce((a, b) => a + Math.max(0, b || 0), 0);
  }, [historicalQaza]);

  const totalRepaidCount = useMemo(() => {
    return Object.values(repaidByWaqt).reduce((a, b) => a + (b || 0), 0);
  }, [repaidByWaqt]);

  const handleRepayWaqt = (waqtId: WaqtKey) => {
    triggerHaptic(25);
    setRepaidByWaqt((prev) => ({
      ...prev,
      [waqtId]: (prev[waqtId] || 0) + 1,
    }));
    const wItem = WAQT_LIST.find((w) => w.id === waqtId);
    const name = wItem ? (language === 'bn' ? wItem.nameBn : wItem.nameEn) : waqtId;
    setRepayFeedback(
      language === 'bn'
        ? `✓ ${name}-এর ১ ওয়াক্ত কাজা আদায় সম্পন্ন হয়েছে`
        : `✓ 1 ${name} missed prayer marked as repaid`
    );
    setTimeout(() => setRepayFeedback(null), 3000);
  };

  const handleUndoRepayWaqt = (waqtId: WaqtKey) => {
    triggerHaptic(15);
    setRepaidByWaqt((prev) => ({
      ...prev,
      [waqtId]: Math.max(0, (prev[waqtId] || 0) - 1),
    }));
  };

  // Date formatting helper
  const getDateStr = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const todayStr = useMemo(() => getDateStr(new Date()), []);

  // Track whether the user has actually started prayer calculation/tracking
  const [isTrackingActive, setIsTrackingActive] = useState<boolean>(() => {
    try {
      if (localStorage.getItem(STORAGE_KEY_TRACKING_INITIALIZED) === 'true') {
        return true;
      }
      const savedLogs = localStorage.getItem(STORAGE_KEY_NAMAZ_LOG);
      if (savedLogs) {
        const parsed: Record<string, DayNamazRecord> = JSON.parse(savedLogs);
        if (getEarliestRecordedDate(parsed) !== null) {
          return true;
        }
      }
    } catch {
      // ignore
    }
    return false;
  });

  // Tracking start date: ONLY starts from the day user begins tracking, not from app installation date
  const [trackingStartDate, setTrackingStartDate] = useState<string>(() => {
    try {
      const isInit = localStorage.getItem(STORAGE_KEY_TRACKING_INITIALIZED) === 'true';
      const savedDate = localStorage.getItem(STORAGE_KEY_TRACKING_START_DATE);
      const savedLogs = localStorage.getItem(STORAGE_KEY_NAMAZ_LOG);
      const allLogs: Record<string, DayNamazRecord> = savedLogs ? JSON.parse(savedLogs) : {};
      const earliestRecorded = getEarliestRecordedDate(allLogs);

      // If user has explicitly confirmed/set a start date
      if (isInit && savedDate) {
        return savedDate;
      }

      // If user has recorded prayers, start strictly from earliest recorded prayer
      // (This automatically heals/prevents false Qaza from app install date when no prayers were logged)
      if (earliestRecorded) {
        try {
          localStorage.setItem(STORAGE_KEY_TRACKING_START_DATE, earliestRecorded);
          localStorage.setItem(STORAGE_KEY_TRACKING_INITIALIZED, 'true');
        } catch {
          // ignore
        }
        return earliestRecorded;
      }

      // If no prayers recorded yet, default placeholder is today
      return getDateStr(new Date());
    } catch {
      return getDateStr(new Date());
    }
  });

  const [isEditingStartDate, setIsEditingStartDate] = useState(false);
  const [customStartDateInput, setCustomStartDateInput] = useState(trackingStartDate);

  const isInitialMount = useRef(true);
  const isExternalSync = useRef(false);

  // Listen for external sync (e.g. from PrayerSchedule card)
  useEffect(() => {
    const handleSync = () => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY_NAMAZ_LOG);
        if (saved) {
          const parsed = JSON.parse(saved);
          setLogs((prev) => {
            // Guard: If identical stringified content, preserve reference to avoid re-render loop
            if (JSON.stringify(prev) === saved) {
              return prev;
            }
            isExternalSync.current = true;
            return parsed;
          });

          // Sync tracking state if updated
          const earliest = getEarliestRecordedDate(parsed);
          if (earliest) {
            setIsTrackingActive(true);
          }
        }

        const isInit = localStorage.getItem(STORAGE_KEY_TRACKING_INITIALIZED) === 'true';
        if (isInit) {
          setIsTrackingActive(true);
          const savedStart = localStorage.getItem(STORAGE_KEY_TRACKING_START_DATE);
          if (savedStart) {
            setTrackingStartDate(savedStart);
          }
        }

        const savedHist = localStorage.getItem(STORAGE_KEY_HISTORICAL_QAZA);
        if (savedHist) {
          const parsedHist = { ...DEFAULT_HISTORICAL_QAZA, ...JSON.parse(savedHist) };
          setHistoricalQaza((prev) =>
            JSON.stringify(prev) === JSON.stringify(parsedHist) ? prev : parsedHist
          );
        }
      } catch {
        // ignore
      }
    };
    window.addEventListener('namaz_log_updated', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('namaz_log_updated', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  const persistHistoricalQaza = (next: HistoricalQazaMap) => {
    setHistoricalQaza(next);
    try {
      localStorage.setItem(STORAGE_KEY_HISTORICAL_QAZA, JSON.stringify(next));
      window.dispatchEvent(new Event('namaz_log_updated'));
    } catch {
      // ignore
    }
  };

  const handleApplyHistoricalCalc = () => {
    const totalDays = Math.max(0, calcYears * 365 + calcMonths * 30);
    if (totalDays === 0) return;
    triggerHaptic(25);
    const next: HistoricalQazaMap = { ...historicalQaza };
    (['fajr', 'dhuhr', 'asr', 'maghrib', 'isha', 'witr'] as const).forEach((k) => {
      next[k] = calcMode === 'add' ? (next[k] || 0) + totalDays : totalDays;
    });
    persistHistoricalQaza(next);
    setShowHistoricalCalc(false);
    setRepayFeedback(
      language === 'bn'
        ? `✓ ${toBn(totalDays)} দিনের (${toBn(totalDays * 6)} ওয়াক্ত) কাজা হিসাব সংযুক্ত হয়েছে`
        : `✓ ${totalDays} days (${totalDays * 6} prayers) added to lifetime Qaza backlog`
    );
    setTimeout(() => setRepayFeedback(null), 3500);
  };

  const handleAdjustHistorical = (waqtKey: keyof HistoricalQazaMap, delta: number) => {
    triggerHaptic(18);
    const current = historicalQaza[waqtKey] || 0;
    const nextVal = Math.max(0, current + delta);
    const next = { ...historicalQaza, [waqtKey]: nextVal };
    persistHistoricalQaza(next);

    if (delta < 0 && current > 0 && waqtKey !== 'witr') {
      setRepaidByWaqt((prev) => ({
        ...prev,
        [waqtKey]: (prev[waqtKey] || 0) + 1,
      }));
    }
  };

  // Save to localStorage when modified locally
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    if (isExternalSync.current) {
      isExternalSync.current = false;
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY_NAMAZ_LOG, JSON.stringify(logs));
      window.dispatchEvent(new Event('namaz_log_updated'));
    } catch (e) {
      console.warn('Failed to save namaz log', e);
    }
  }, [logs]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_QAZA_REPAID_BY_WAQT, JSON.stringify(repaidByWaqt));
      const total = Object.values(repaidByWaqt).reduce((a, b) => a + (b || 0), 0);
      localStorage.setItem(STORAGE_KEY_QAZA_COUNT, total.toString());
      window.dispatchEvent(new Event('namaz_log_updated'));
    } catch (e) {
      console.warn('Failed to save qaza repaid by waqt', e);
    }
  }, [repaidByWaqt]);

  const currentSelectedDateStr = useMemo(() => getDateStr(selectedDate), [selectedDate]);
  const isSelectedDateToday = currentSelectedDateStr === todayStr;

  const currentDayRecord: DayNamazRecord = logs[currentSelectedDateStr] || {
    dateStr: currentSelectedDateStr,
  };

  // Explicit action to set or start tracking from a given date
  const handleStartTrackingFromDate = (dateToStart: string) => {
    triggerHaptic(20);
    setTrackingStartDate(dateToStart);
    setIsTrackingActive(true);
    setIsEditingStartDate(false);
    try {
      localStorage.setItem(STORAGE_KEY_TRACKING_START_DATE, dateToStart);
      localStorage.setItem(STORAGE_KEY_TRACKING_INITIALIZED, 'true');
      window.dispatchEvent(new Event('namaz_log_updated'));
    } catch {
      // ignore
    }
  };

  // Quick reset to start counting missed prayers only from today
  const handleResetTrackingToToday = () => {
    triggerHaptic(25);
    handleStartTrackingFromDate(todayStr);
  };

  // Toggle or set waqt status for the selected date
  const handleSetWaqtStatus = (waqt: WaqtKey, newStatus: WaqtStatus) => {
    triggerHaptic(20);
    const existingStatus = currentDayRecord[waqt] || 'none';
    const finalStatus = existingStatus === newStatus ? 'none' : newStatus;

    // If tracking not active yet, activate it starting from the date user begins recording
    if (!isTrackingActive) {
      setIsTrackingActive(true);
      setTrackingStartDate(currentSelectedDateStr);
      try {
        localStorage.setItem(STORAGE_KEY_TRACKING_START_DATE, currentSelectedDateStr);
        localStorage.setItem(STORAGE_KEY_TRACKING_INITIALIZED, 'true');
      } catch {
        // ignore
      }
    }

    setLogs((prev) => ({
      ...prev,
      [currentSelectedDateStr]: {
        ...(prev[currentSelectedDateStr] || { dateStr: currentSelectedDateStr }),
        [waqt]: finalStatus,
      },
    }));
  };

  const handleToggleTahajjud = () => {
    triggerHaptic(15);
    if (!isTrackingActive) {
      setIsTrackingActive(true);
      setTrackingStartDate(currentSelectedDateStr);
      try {
        localStorage.setItem(STORAGE_KEY_TRACKING_START_DATE, currentSelectedDateStr);
        localStorage.setItem(STORAGE_KEY_TRACKING_INITIALIZED, 'true');
      } catch {
        // ignore
      }
    }
    setLogs((prev) => ({
      ...prev,
      [currentSelectedDateStr]: {
        ...(prev[currentSelectedDateStr] || { dateStr: currentSelectedDateStr }),
        tahajjud: !currentDayRecord.tahajjud,
      },
    }));
  };

  // Quick repay helper if needed
  const handleRepayGeneralFirstMissed = () => {
    triggerHaptic(30);
    // Find the waqt with highest net remaining missed, or default to fajr
    const waqtKeys: WaqtKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
    const target = waqtKeys.find((k) => (monthlyStats.waqtNetRemainingBreakdown[k] || 0) > 0) || 'fajr';
    handleRepayWaqt(target);
  };

  // Monthly Calculations: strictly respect tracking start date so past unrecorded days aren't falsely marked missed!
  const daysInCurrentMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 0).getDate();

  const isCurrentViewingMonthThisMonth =
    selectedDate.getFullYear() === new Date().getFullYear() &&
    selectedDate.getMonth() === new Date().getMonth();

  const daysElapsedInMonth = isCurrentViewingMonthThisMonth
    ? new Date().getDate()
    : daysInCurrentMonth;

  const monthlyStats = useMemo(() => {
    // If the user has not started tracking their prayers yet, do NOT calculate retroactive missed prayers!
    if (!isTrackingActive) {
      return {
        activeTrackedDaysCount: 0,
        totalEligibleWaqts: 0,
        totalPrayed: 0,
        totalExplicitMissed: 0,
        totalUnrecordedWaqts: 0,
        totalMissedCombined: 0,
        netMissedRemaining: 0,
        successRate: 0,
        waqtMissedBreakdown: {
          fajr: 0,
          dhuhr: 0,
          asr: 0,
          maghrib: 0,
          isha: 0,
        },
        waqtPrayedBreakdown: {
          fajr: 0,
          dhuhr: 0,
          asr: 0,
          maghrib: 0,
          isha: 0,
        },
        waqtNetRemainingBreakdown: {
          fajr: 0,
          dhuhr: 0,
          asr: 0,
          maghrib: 0,
          isha: 0,
        },
      };
    }

    let totalPrayed = 0;
    let totalExplicitMissed = 0;
    let totalUnrecordedWaqts = 0;
    let activeTrackedDaysCount = 0;

    const waqtMissedBreakdown: Record<WaqtKey, number> = {
      fajr: 0,
      dhuhr: 0,
      asr: 0,
      maghrib: 0,
      isha: 0,
    };

    const waqtPrayedBreakdown: Record<WaqtKey, number> = {
      fajr: 0,
      dhuhr: 0,
      asr: 0,
      maghrib: 0,
      isha: 0,
    };

    for (let day = 1; day <= daysElapsedInMonth; day++) {
      const dStr = `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const rec = logs[dStr];
      const isBeforeTrackingStarted = dStr < trackingStartDate;

      let hasExplicitUserAction = false;
      if (rec) {
        hasExplicitUserAction = WAQT_LIST.some(({ id }) => rec[id] === 'prayed' || rec[id] === 'missed');
      }

      // If the day is on/after tracking start, OR the user explicitly recorded entries for this day
      const isEligibleDay = !isBeforeTrackingStarted || hasExplicitUserAction;

      if (isEligibleDay) {
        activeTrackedDaysCount++;

        WAQT_LIST.forEach(({ id }) => {
          const st = rec ? rec[id] : undefined;
          if (st === 'prayed') {
            totalPrayed++;
            waqtPrayedBreakdown[id]++;
          } else if (st === 'missed') {
            totalExplicitMissed++;
            waqtMissedBreakdown[id]++;
          } else {
            // Only count unrecorded waqts as missed if the day is ON or AFTER tracking start and is strictly in the past
            if (!isBeforeTrackingStarted && dStr < todayStr) {
              totalUnrecordedWaqts++;
              waqtMissedBreakdown[id]++;
            }
          }
        });
      }
    }

    const totalEligibleWaqts = activeTrackedDaysCount * 5;
    const totalMissedCombined = totalExplicitMissed + totalUnrecordedWaqts;
    const netMissedRemaining = Math.max(0, totalMissedCombined - totalRepaidCount);
    const successRate = totalEligibleWaqts > 0 ? Math.round((totalPrayed / totalEligibleWaqts) * 100) : 0;

    const waqtNetRemainingBreakdown: Record<WaqtKey, number> = {
      fajr: Math.max(0, waqtMissedBreakdown.fajr - (repaidByWaqt.fajr || 0)),
      dhuhr: Math.max(0, waqtMissedBreakdown.dhuhr - (repaidByWaqt.dhuhr || 0)),
      asr: Math.max(0, waqtMissedBreakdown.asr - (repaidByWaqt.asr || 0)),
      maghrib: Math.max(0, waqtMissedBreakdown.maghrib - (repaidByWaqt.maghrib || 0)),
      isha: Math.max(0, waqtMissedBreakdown.isha - (repaidByWaqt.isha || 0)),
    };

    return {
      activeTrackedDaysCount,
      totalEligibleWaqts,
      totalPrayed,
      totalExplicitMissed,
      totalUnrecordedWaqts,
      totalMissedCombined,
      netMissedRemaining,
      successRate,
      waqtMissedBreakdown,
      waqtPrayedBreakdown,
      waqtNetRemainingBreakdown,
    };
  }, [logs, selectedDate, daysElapsedInMonth, todayStr, trackingStartDate, totalRepaidCount, repaidByWaqt, isTrackingActive]);

  // Navigate dates
  const handlePrevDay = () => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() - 1);
    setSelectedDate(d);
  };

  const handleNextDay = () => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + 1);
    if (d > new Date()) return;
    setSelectedDate(d);
  };

  // Helper for formatting tracking date string
  const formattedStartDate = useMemo(() => {
    try {
      const [y, m, d] = trackingStartDate.split('-').map(Number);
      const dateObj = new Date(y, m - 1, d);
      return dateObj.toLocaleDateString(language === 'bn' ? 'bn-BD' : 'en-US', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    } catch {
      return trackingStartDate;
    }
  }, [trackingStartDate, language]);

  return (
    <div className="space-y-4">
      {/* 1. DAILY NAMAZ CHECKLIST */}
      <div className="p-3.5 sm:p-5 rounded-3xl bg-white dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] shadow-xs space-y-4">
        {/* Day Selector Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D7E9E7] dark:border-[#13545A] pb-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD] shrink-0" />
              <h3 className="text-sm font-bold text-[#123234] dark:text-white truncate">
                {language === 'bn' ? 'দৈনিক ৫ ওয়াক্ত সালাত চেকলিস্ট' : 'Daily 5 Prayers Checklist'}
              </h3>
            </div>
            <p className="text-[11px] text-[#5E7475] dark:text-[#B9E2DD]/80 mt-0.5">
              {language === 'bn' ? 'প্রতিটি ওয়াক্ত আদায় বা মিস চিহ্নিত করে নিয়মিত হিসাব রাখুন' : 'Quietly record each prayer prayed or missed to stay mindful'}
            </p>
          </div>

          {/* Date Navigator */}
          <div className="flex items-center gap-1 bg-[#F3FAF9] dark:bg-[#083B40] p-1 rounded-2xl border border-[#D7E9E7] dark:border-[#13545A] shrink-0">
            <button
              onClick={handlePrevDay}
              className="p-1.5 rounded-xl hover:bg-[#B9E2DD]/30 text-[#0F5F62] dark:text-[#B9E2DD] transition-colors cursor-pointer"
              title={language === 'bn' ? 'আগের দিন' : 'Previous Day'}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold text-[#123234] dark:text-[#F3FAF9] px-1.5 min-w-[66px] text-center">
              {isSelectedDateToday
                ? (language === 'bn' ? 'আজকে' : 'Today')
                : selectedDate.toLocaleDateString(language === 'bn' ? 'bn-BD' : 'en-US', {
                    day: 'numeric',
                    month: 'short',
                  })}
            </span>
            <button
              onClick={handleNextDay}
              disabled={isSelectedDateToday}
              className={`p-1.5 rounded-xl transition-colors ${
                isSelectedDateToday
                  ? 'opacity-30 cursor-not-allowed'
                  : 'hover:bg-[#B9E2DD]/30 text-[#0F5F62] dark:text-[#B9E2DD] cursor-pointer'
              }`}
              title={language === 'bn' ? 'পরের দিন' : 'Next Day'}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 5 Waqt Check Buttons Grid - Strictly aligned equal-width button columns */}
        <div className="space-y-2">
          {WAQT_LIST.map((waqt) => {
            const status = currentDayRecord[waqt.id] || 'none';
            const isPrayed = status === 'prayed';
            const isMissed = status === 'missed';
            const isFriday = selectedDate.getDay() === 5;
            const waqtLabel = waqt.id === 'dhuhr' && isFriday
              ? (language === 'bn' ? "জুমু'আ" : "Jumu'ah")
              : (language === 'bn' ? waqt.nameBn : waqt.nameEn);
            const rakatsLabel = waqt.id === 'dhuhr' && isFriday
              ? (language === 'bn' ? "২ রাকাত ফরজ" : "2 Rakats Fard")
              : (language === 'bn' ? waqt.rakatsBn : waqt.rakatsEn);

            return (
              <div
                key={waqt.id}
                className={`p-2.5 sm:p-3 rounded-2xl border transition-colors flex items-center justify-between gap-2 ${
                  isPrayed
                    ? 'bg-[#F3FAF9] dark:bg-[#083B40] border-[#0F5F62]/40 dark:border-[#B9E2DD]/40'
                    : isMissed
                    ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800'
                    : 'bg-[#F3FAF9]/50 dark:bg-[#083B40]/40 border-[#D7E9E7] dark:border-[#13545A]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div
                    className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center font-bold text-xs sm:text-sm shrink-0 ${
                      isPrayed
                        ? 'bg-[#0F5F62] text-white shadow-2xs'
                        : isMissed
                        ? 'bg-rose-600 text-white shadow-2xs'
                        : 'bg-[#E6F3F2] dark:bg-[#13545A] text-[#083B40] dark:text-[#B9E2DD]'
                    }`}
                  >
                    {isPrayed ? '✓' : isMissed ? '✕' : (language === 'bn' ? waqt.nameBn[0] : waqt.nameEn[0])}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-xs sm:text-sm font-bold text-[#123234] dark:text-white block truncate">
                      {waqtLabel}
                    </span>
                    <span className="text-[10.5px] sm:text-[11px] text-[#5E7475] dark:text-[#B9E2DD]/75 block truncate">
                      {rakatsLabel}
                    </span>
                  </div>
                </div>

                {/* Fixed-width 2-Column Status Buttons: identical vertical alignment across every prayer */}
                <div className="grid grid-cols-2 gap-1.5 w-[154px] sm:w-[196px] shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSetWaqtStatus(waqt.id, 'prayed')}
                    className={`w-full min-h-[38px] px-1.5 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                      isPrayed
                        ? 'bg-[#0F5F62] text-white shadow-2xs'
                        : 'bg-white dark:bg-[#083B40] text-[#0F5F62] dark:text-[#B9E2DD] border border-[#0F5F62]/30 dark:border-[#13545A] hover:bg-[#F3FAF9]'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{isPrayed ? (language === 'bn' ? 'আদায়কৃত' : 'Prayed') : (language === 'bn' ? 'পড়েছি' : 'Mark')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSetWaqtStatus(waqt.id, 'missed')}
                    className={`w-full min-h-[38px] px-1.5 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                      isMissed
                        ? 'bg-rose-600 text-white shadow-2xs'
                        : 'bg-white dark:bg-[#083B40] text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/70 hover:bg-rose-50'
                    }`}
                  >
                    <XCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{language === 'bn' ? 'মিস' : 'Missed'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Tahajjud Tracker */}
        <div className="pt-1 flex items-center justify-between p-2.5 rounded-2xl bg-[#F8E8ED]/70 dark:bg-[#10235A]/50 border border-[#E7D9DE] dark:border-[#24386E]">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#21409A] dark:text-[#E9B7C3]" />
            <div>
              <span className="text-xs font-bold text-[#10235A] dark:text-[#F8E8ED] block">
                {language === 'bn' ? 'তাহাজ্জুদ সালাত (নফল)' : 'Tahajjud Prayer (Voluntary)'}
              </span>
              <span className="text-[10px] text-[#6B7280] dark:text-slate-400 block">
                {language === 'bn' ? 'রাতের বিশেষ ইবাদত ও নৈকট্য' : 'Special night prayer of devotion'}
              </span>
            </div>
          </div>

          <button
            onClick={handleToggleTahajjud}
            className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              currentDayRecord.tahajjud
                ? 'bg-[#21409A] text-white shadow-xs'
                : 'bg-white dark:bg-[#10235A] text-[#21409A] dark:text-[#E9B7C3] border border-[#21409A]/30 dark:border-[#24386E]'
            }`}
          >
            {currentDayRecord.tahajjud
              ? (language === 'bn' ? '✓ আদায় করেছি' : '✓ Prayed')
              : (language === 'bn' ? '+ যোগ করুন' : '+ Add')}
          </button>
        </div>
      </div>

      {/* 3. MONTHLY MISSED PRAYER ANALYTICS & TRANSPARENT TRACKING RECORD */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#142042] border border-[#E7D9DE] dark:border-[#1C2D5A] shadow-sm space-y-4">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E7D9DE] dark:border-[#1C2D5A] pb-3">
          <div>
            <h3 className="text-sm font-bold text-[#10235A] dark:text-white flex items-center gap-2">
              <History className="w-4 h-4 text-[#21409A] dark:text-[#E9B7C3]" />
              <span>{language === 'bn' ? 'এই মাসের সালাত ধারাবাহিকতা ও হিসাব' : 'Monthly Prayer Consistency & Record'}</span>
            </h3>
            <p className="text-[11px] text-[#6B7280] dark:text-slate-400 mt-0.5">
              {language === 'bn' ? 'হিসাবভুক্ত দিন, আদায়কৃত ওয়াক্ত এবং কাজার সঠিক খতিয়ান' : 'Included days, completed prayers, and accurate missed record'}
            </p>
          </div>

          <span className="text-xs font-mono font-bold text-[#10235A] dark:text-slate-300 bg-[#F8E8ED] dark:bg-[#10235A] px-2.5 py-1 rounded-xl self-start sm:self-auto border border-[#E7D9DE] dark:border-[#24386E]">
            {selectedDate.toLocaleDateString(language === 'bn' ? 'bn-BD' : 'en-US', {
              month: 'long',
              year: 'numeric',
            })}
          </span>
        </div>

        {/* Tracking Period Info Banner / Setup Banner */}
        {!isTrackingActive ? (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-[#F8E8ED] to-[#E9B7C3]/20 dark:from-[#10235A] dark:to-[#142042] border border-[#21409A]/30 space-y-3">
            <div className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#21409A] text-white shadow-xs">
                <Calendar className="h-4 w-4" />
              </span>
              <div className="space-y-1">
                <h4 className="text-xs sm:text-sm font-bold text-[#10235A] dark:text-white">
                  {language === 'bn' ? 'নামাজের হিসাব ও কাজা ট্র্যাকিং শুরু করুন' : 'Start Prayer & Qaza Tracking'}
                </h4>
                <p className="text-[11px] text-[#6B7280] dark:text-slate-300 leading-relaxed">
                  {language === 'bn'
                    ? 'আপনি যেদিন থেকে নামাজ হিসাব রাখা শুরু করবেন, শুধুমাত্র সেদিন থেকেই মিস হওয়া ওয়াক্ত কাজা হিসেবে গণনা করা হবে। অ্যাপ ইনস্টল করার দিন থেকে কোনো কাজা ধরা হবে না।'
                    : 'Missed prayers (Qaza) will only be calculated starting from the day you begin tracking, NOT from when the app was installed.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                onClick={() => handleStartTrackingFromDate(todayStr)}
                className="px-3.5 py-2 rounded-xl bg-[#21409A] hover:bg-[#10235A] active:scale-95 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                <span>{language === 'bn' ? 'আজ থেকেই হিসাব শুরু করুন' : 'Start Tracking from Today'}</span>
              </button>

              <button
                onClick={() => {
                  triggerHaptic(10);
                  setIsEditingStartDate((prev) => !prev);
                  setCustomStartDateInput(todayStr);
                }}
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#142042] hover:bg-[#F8E8ED] text-[#10235A] dark:text-slate-200 border border-[#E7D9DE] dark:border-[#24386E] font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5 text-[#21409A] dark:text-[#E9B7C3]" />
                <span>{language === 'bn' ? 'অন্য তারিখ থেকে শুরু' : 'Choose Custom Start Date'}</span>
              </button>
            </div>

            {isEditingStartDate && (
              <div className="p-3 rounded-xl bg-white dark:bg-[#0E172E] border border-[#21409A]/40 flex flex-wrap items-center gap-2 mt-2">
                <label className="text-xs font-bold text-[#10235A] dark:text-white">
                  {language === 'bn' ? 'হিসাব শুরুর তারিখ:' : 'Tracking Start Date:'}
                </label>
                <input
                  type="date"
                  max={todayStr}
                  value={customStartDateInput}
                  onChange={(e) => setCustomStartDateInput(e.target.value)}
                  className="px-2.5 py-1 text-xs rounded-lg border border-[#E7D9DE] dark:border-[#24386E] bg-[#FCFAF8] dark:bg-[#10235A] text-[#10235A] dark:text-white font-mono"
                />
                <button
                  onClick={() => handleStartTrackingFromDate(customStartDateInput)}
                  className="px-3 py-1 bg-[#21409A] text-white text-xs font-bold rounded-lg hover:bg-[#10235A] cursor-pointer"
                >
                  {language === 'bn' ? 'শুরু করুন' : 'Set & Start'}
                </button>
                <button
                  onClick={() => setIsEditingStartDate(false)}
                  className="px-2 py-1 text-xs text-[#6B7280] dark:text-slate-400 hover:text-black cursor-pointer"
                >
                  {language === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="p-3 rounded-2xl bg-[#F8E8ED]/70 dark:bg-[#10235A]/50 border border-[#E7D9DE] dark:border-[#24386E] text-xs text-[#10235A] dark:text-slate-200 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                <span>
                  <strong>{language === 'bn' ? 'হিসাব শুরুর তারিখ: ' : 'Tracking Started: '}</strong>
                  <span className="font-semibold text-[#21409A] dark:text-emerald-300">{formattedStartDate}</span>
                </span>
              </div>

              {/* Action buttons to edit start date or reset to today */}
              <div className="flex items-center gap-1.5 self-start sm:self-auto">
                <button
                  onClick={() => {
                    triggerHaptic(10);
                    setCustomStartDateInput(trackingStartDate);
                    setIsEditingStartDate((prev) => !prev);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#142042] border border-[#E7D9DE] dark:border-[#24386E] text-[11px] font-bold text-[#10235A] dark:text-slate-200 hover:bg-[#F8E8ED] flex items-center gap-1 cursor-pointer transition-colors"
                  title={language === 'bn' ? 'হিসাব শুরুর তারিখ পরিবর্তন করুন' : 'Change tracking start date'}
                >
                  <Edit2 className="w-3 h-3 text-[#21409A] dark:text-[#E9B7C3]" />
                  <span>{language === 'bn' ? 'তারিখ বদলান' : 'Change Date'}</span>
                </button>

                <button
                  onClick={handleResetTrackingToToday}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#142042] border border-[#E7D9DE] dark:border-[#24386E] text-[11px] font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-1 cursor-pointer transition-colors"
                  title={language === 'bn' ? 'আজকের দিন থেকে নতুন করে হিসাব শুরু করুন' : 'Reset start date to today'}
                >
                  <RotateCcw className="w-3 h-3 text-rose-600" />
                  <span>{language === 'bn' ? 'আজকে রিসেট' : 'Reset to Today'}</span>
                </button>
              </div>
            </div>

            {isEditingStartDate && (
              <div className="p-3 rounded-xl bg-white dark:bg-[#0E172E] border border-[#21409A]/40 flex flex-wrap items-center gap-2">
                <label className="text-xs font-bold text-[#10235A] dark:text-white">
                  {language === 'bn' ? 'নতুন শুরুর তারিখ:' : 'New Start Date:'}
                </label>
                <input
                  type="date"
                  max={todayStr}
                  value={customStartDateInput}
                  onChange={(e) => setCustomStartDateInput(e.target.value)}
                  className="px-2.5 py-1 text-xs rounded-lg border border-[#E7D9DE] dark:border-[#24386E] bg-[#FCFAF8] dark:bg-[#10235A] text-[#10235A] dark:text-white font-mono"
                />
                <button
                  onClick={() => handleStartTrackingFromDate(customStartDateInput)}
                  className="px-3 py-1 bg-[#21409A] text-white text-xs font-bold rounded-lg hover:bg-[#10235A] cursor-pointer"
                >
                  {language === 'bn' ? 'সংরক্ষণ' : 'Save'}
                </button>
                <button
                  onClick={() => setIsEditingStartDate(false)}
                  className="px-2 py-1 text-xs text-[#6B7280] dark:text-slate-400 hover:text-black cursor-pointer"
                >
                  {language === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
              </div>
            )}

            <div className="flex items-center gap-1.5 text-[11px] text-[#6B7280] dark:text-slate-400 border-t border-[#E7D9DE]/60 dark:border-[#24386E]/50 pt-1.5">
              <Info className="w-3.5 h-3.5 shrink-0 text-[#21409A] dark:text-[#E9B7C3]" />
              <span>
                {language === 'bn'
                  ? `হিসাবভুক্ত সময়: ${toBn(monthlyStats.activeTrackedDaysCount)} দিন (${toBn(monthlyStats.totalEligibleWaqts)} ওয়াক্ত) • এই শুরুর তারিখের পূর্ববর্তী কোনো দিনের ওয়াক্ত কাজা হিসেবে গণনা করা হয়নি।`
                  : `Included: ${monthlyStats.activeTrackedDaysCount} days (${monthlyStats.totalEligibleWaqts} waqts) • Prayers prior to this date are not counted as Qaza.`}
              </span>
            </div>
          </div>
        )}

        {/* Big Highlights Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {/* Total Waqt this month */}
          <div className="p-3 rounded-2xl bg-[#FCFAF8] dark:bg-[#10235A]/40 border border-[#E7D9DE] dark:border-[#1C2D5A] text-center">
            <span className="text-[10px] text-[#6B7280] dark:text-slate-400 block font-semibold">
              {language === 'bn' ? 'মোট ওয়াক্ত (হিসাবভুক্ত)' : 'Total Waqts (Active)'}
            </span>
            <span className="text-2xl font-black font-mono text-[#10235A] dark:text-white mt-1 block">
              {language === 'bn' ? toBn(monthlyStats.totalEligibleWaqts) : monthlyStats.totalEligibleWaqts}
            </span>
            <span className="text-[10px] text-[#6B7280] block">
              {language === 'bn' ? 'ওয়াক্ত' : 'prayers'}
            </span>
          </div>

          {/* Prayed Waqts */}
          <div className="p-3 rounded-2xl bg-[#F8E8ED] dark:bg-[#142042] border border-[#E7D9DE] dark:border-[#24386E] text-center">
            <span className="text-[10px] text-[#10235A] dark:text-[#E9B7C3] block font-semibold">
              {language === 'bn' ? 'আদায়কৃত সালাত' : 'Prayed Prayers'}
            </span>
            <span className="text-2xl font-black font-mono text-[#21409A] dark:text-white mt-1 block">
              {language === 'bn' ? toBn(monthlyStats.totalPrayed) : monthlyStats.totalPrayed}
            </span>
            <span className="text-[10px] text-[#21409A] dark:text-[#E9B7C3] block font-bold">
              {language === 'bn' ? `সাফল্য: ${toBn(monthlyStats.successRate)}%` : `Rate: ${monthlyStats.successRate}%`}
            </span>
          </div>

          {/* Missed Waqts */}
          <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-center">
            <span className="text-[10px] text-rose-800 dark:text-rose-300 block font-black">
              {language === 'bn' ? 'পড়া হয়নি (মিস ওয়াক্ত)' : 'Missed Waqts'}
            </span>
            <span className="text-2xl font-black font-mono text-rose-700 dark:text-rose-400 mt-1 block">
              {language === 'bn' ? toBn(monthlyStats.totalMissedCombined) : monthlyStats.totalMissedCombined}
            </span>
            <span className="text-[10px] text-rose-600 dark:text-rose-400 block font-bold">
              {language === 'bn' ? 'ওয়াক্ত কাজা হয়েছে' : 'qaza prayers'}
            </span>
          </div>

          {/* Repaid Qaza & Net Remaining */}
          <div className="p-3 rounded-2xl bg-[#FCFAF8] dark:bg-[#10235A]/50 border border-[#E7D9DE] dark:border-[#1C2D5A] text-center">
            <span className="text-[10px] text-[#10235A] dark:text-slate-300 block font-semibold">
              {language === 'bn' ? 'কাজা বাকি রয়েছে' : 'Net Remaining Qaza'}
            </span>
            <span className="text-2xl font-black font-mono text-[#10235A] dark:text-white mt-1 block">
              {language === 'bn' ? toBn(monthlyStats.netMissedRemaining) : monthlyStats.netMissedRemaining}
            </span>
            <span className="text-[10px] text-[#21409A] dark:text-[#E9B7C3] block font-bold">
              {language === 'bn' ? `(পরিশোধিত: ${toBn(totalRepaidCount)})` : `(Repaid: ${totalRepaidCount})`}
            </span>
          </div>
        </div>

        {/* Detailed Breakdown per Waqt */}
        <div className="space-y-1.5 p-3.5 rounded-2xl bg-[#FCFAF8] dark:bg-[#10235A]/30 border border-[#E7D9DE] dark:border-[#1C2D5A] text-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="font-bold text-[#10235A] dark:text-slate-200">
              {language === 'bn' ? 'ওয়াক্তভিত্তিক সালাত ও কাজার স্থিতি:' : 'Waqt-by-Waqt Status & Qaza:'}
            </span>
            <span className="text-[10px] text-[#21409A] dark:text-[#E9B7C3] font-semibold">
              {language === 'bn' ? `মোট পরিশোধ: ${toBn(totalRepaidCount)} ওয়াক্ত` : `Total Repaid: ${totalRepaidCount}`}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
            {WAQT_LIST.map((w) => {
              const missed = monthlyStats.waqtMissedBreakdown[w.id];
              const prayed = monthlyStats.waqtPrayedBreakdown[w.id];
              const repaid = repaidByWaqt[w.id] || 0;
              const netRemaining = monthlyStats.waqtNetRemainingBreakdown[w.id];

              return (
                <div
                  key={w.id}
                  className={`p-2.5 rounded-xl border flex flex-col justify-between ${
                    netRemaining > 0
                      ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-900 dark:text-rose-200'
                      : 'bg-white dark:bg-[#142042] border-[#E7D9DE] dark:border-[#24386E] text-[#10235A] dark:text-slate-300'
                  }`}
                >
                  <span className="font-bold text-xs block mb-1">{language === 'bn' ? w.nameBn : w.nameEn}</span>
                  <div className="text-[10px] space-y-0.5 font-mono">
                    <div className="text-[#21409A] dark:text-[#E9B7C3] font-semibold">
                      ✓ {language === 'bn' ? `পড়েছেন ${toBn(prayed)}` : `Prayed ${prayed}`}
                    </div>
                    <div className="text-rose-600 dark:text-rose-400 font-semibold">
                      ✕ {language === 'bn' ? `মিস ${toBn(missed)}` : `Missed ${missed}`}
                    </div>
                    {repaid > 0 && (
                      <div className="text-teal-600 dark:text-teal-400 font-bold">
                        ↺ {language === 'bn' ? `আদায় ${toBn(repaid)}` : `Repaid ${repaid}`}
                      </div>
                    )}
                  </div>
                  <div className="mt-1.5 pt-1 border-t border-black/5 dark:border-white/5 text-[10px] font-bold">
                    {netRemaining > 0 ? (
                      <span className="text-rose-700 dark:text-rose-300">
                        {language === 'bn' ? `বাকি: ${toBn(netRemaining)}` : `Net: ${netRemaining}`}
                      </span>
                    ) : (
                      <span className="text-emerald-700 dark:text-emerald-400">
                        {language === 'bn' ? 'কাজা নেই' : 'Clear'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Repay Qaza Section: Waqt-by-Waqt selection (User requested) */}
        <div className="p-3.5 rounded-2xl bg-[#F8E8ED] dark:bg-[#142042] border border-[#E7D9DE] dark:border-[#24386E] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-xs font-bold text-[#10235A] dark:text-white flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-[#21409A] dark:text-[#E9B7C3]" />
                {language === 'bn' ? 'কাজা নামাজ আদায় করেছেন? (ওয়াক্ত নির্বাচন)' : 'Repaid a missed prayer? (Select Waqt)'}
              </span>
              <span className="text-[10px] text-[#6B7280] dark:text-slate-300 block mt-0.5">
                {language === 'bn'
                  ? 'নিচের ৫টি ওয়াক্ত থেকে যে সালাতের কাজা আদায় করেছেন সেটি নির্বাচন করে পরিশোধ করুন'
                  : 'Select which of the 5 prayers you repaid to accurately adjust your remaining count'}
              </span>
            </div>

            <button
              onClick={() => {
                triggerHaptic(15);
                setShowWaqtRepaySelector((prev) => !prev);
              }}
              className="px-3 py-1.5 rounded-xl bg-[#21409A] text-white hover:bg-[#10235A] text-xs font-bold transition-all flex items-center gap-1 self-start sm:self-auto cursor-pointer shadow-xs"
            >
              <span>
                {showWaqtRepaySelector
                  ? (language === 'bn' ? 'ওয়াক্ত তালিকা লুকান' : 'Hide Waqt Selector')
                  : (language === 'bn' ? '৫টি ওয়াক্তের অপশন দেখুন' : 'Show 5 Waqt Options')}
              </span>
              <span className="text-xs">{showWaqtRepaySelector ? '▲' : '▼'}</span>
            </button>
          </div>

          {/* Toast feedback for instant confirmation */}
          {repayFeedback && (
            <div className="p-2 px-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-300 dark:border-teal-800 text-teal-800 dark:text-teal-200 text-xs font-bold flex items-center gap-2 animate-fadeIn">
              <Check className="w-4 h-4 text-teal-600" />
              <span>{repayFeedback}</span>
            </div>
          )}

          {/* 5 WAQTS SELECTION GRID - Completely collapsible as requested */}
          <div className={`${showWaqtRepaySelector ? 'block animate-in fade-in duration-200' : 'hidden'} pt-1`}>
            <div className="text-[11px] font-bold text-[#10235A] dark:text-slate-200 mb-2">
              {language === 'bn' ? 'যে ওয়াক্তের কাজা আদায় করেছেন নির্বাচন করুন:' : 'Select the waqt you just repaid:'}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
              {WAQT_LIST.map((w) => {
                const repaid = repaidByWaqt[w.id] || 0;
                const missed = monthlyStats.waqtMissedBreakdown[w.id];
                const net = monthlyStats.waqtNetRemainingBreakdown[w.id];

                return (
                  <div
                    key={w.id}
                    className="p-2.5 rounded-xl bg-white dark:bg-[#10235A] border border-[#E7D9DE] dark:border-[#21409A] flex flex-col justify-between shadow-2xs"
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-bold text-xs text-[#10235A] dark:text-white">
                        {language === 'bn' ? w.nameBn : w.nameEn}
                      </span>
                      {net > 0 ? (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-rose-100 dark:bg-rose-900/60 text-rose-800 dark:text-rose-200 font-bold">
                          {language === 'bn' ? `বাকি ${toBn(net)}` : `Due ${net}`}
                        </span>
                      ) : (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 font-bold">
                          ✓
                        </span>
                      )}
                    </div>

                    <div className="text-[10px] text-gray-500 dark:text-slate-400 mb-2 font-mono flex items-center justify-between">
                      <span>{language === 'bn' ? `মিস: ${toBn(missed)}` : `Missed: ${missed}`}</span>
                      <span>{language === 'bn' ? `আদায়: ${toBn(repaid)}` : `Repaid: ${repaid}`}</span>
                    </div>

                    <div className="flex items-center gap-1.5 mt-auto">
                      {repaid > 0 && (
                        <button
                          onClick={() => handleUndoRepayWaqt(w.id)}
                          className="px-2 py-1 rounded-lg bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300 hover:bg-gray-200 text-[10px] font-bold cursor-pointer border border-gray-200 dark:border-slate-700"
                          title={language === 'bn' ? '১টি আদায় কমান' : 'Undo 1'}
                        >
                          -১
                        </button>
                      )}

                      <button
                        onClick={() => handleRepayWaqt(w.id)}
                        className="flex-1 py-1.5 px-2 rounded-lg bg-[#21409A] hover:bg-[#10235A] active:scale-95 text-white font-bold text-[11px] flex items-center justify-center gap-1 transition-all cursor-pointer shadow-xs"
                      >
                        <Check className="w-3 h-3" />
                        <span>{language === 'bn' ? '+১ আদায়' : '+1 Repaid'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 4. LIFETIME / HISTORICAL QAZA BACKLOG MANAGER */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] shadow-xs space-y-3.5">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#D7E9E7] dark:border-[#13545A] pb-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-bold text-[#123234] dark:text-white flex items-center gap-2">
              <History className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD]" />
              <span>{language === 'bn' ? 'বিগত জীবনের কাজা-এ-উমরী হিসাব' : 'Lifetime Qaza Backlog Manager'}</span>
            </h3>
            <p className="text-[11px] text-[#5E7475] dark:text-[#B9E2DD]/80 mt-0.5">
              {language === 'bn'
                ? 'অতীতের ছুটে যাওয়া নামাজের বছর/মাস হিসাব করে ওয়াক্তভিত্তিক পরিশোধ করুন'
                : 'Calculate missed prayers from past years/months and log each repaid prayer'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="px-2.5 py-1 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#B9E2DD]/70 dark:border-[#13545A] text-xs font-mono font-black text-[#0F5F62] dark:text-[#B9E2DD]">
              {language === 'bn' ? `মোট বাকি: ${toBn(totalHistoricalRemaining)}` : `Total: ${totalHistoricalRemaining}`}
            </span>
          </div>
        </div>

        {/* Toggle Years/Months Calculator */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(12);
              setShowHistoricalCalc((prev) => !prev);
            }}
            className="px-3.5 py-2 rounded-xl bg-[#0F5F62] hover:bg-[#083B40] text-white text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>
              {showHistoricalCalc
                ? language === 'bn'
                  ? 'ক্যালকুলেটর বন্ধ করুন'
                  : 'Hide Calculator'
                : language === 'bn'
                ? '+ বছর/মাস হিসেবে কাজা যোগ করুন'
                : '+ Add Years / Months Missed'}
            </span>
          </button>

          {totalHistoricalRemaining > 0 && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(15);
                persistHistoricalQaza(DEFAULT_HISTORICAL_QAZA);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[11px] font-bold hover:bg-rose-100 cursor-pointer"
            >
              {language === 'bn' ? 'ব্যাকলগ রিসেট' : 'Reset Backlog'}
            </button>
          )}
        </div>

        {/* Years/Months Calculator Form */}
        {showHistoricalCalc && (
          <div className="p-3.5 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#B9E2DD]/70 dark:border-[#13545A] space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-bold text-[#123234] dark:text-slate-200 block mb-1">
                  {language === 'bn' ? 'বছর (Years):' : 'Years Missed:'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={calcYears}
                  onChange={(e) => setCalcYears(Math.max(0, parseInt(e.target.value, 10) || 0))}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0C454B] border border-[#B9E2DD] dark:border-[#13545A] text-sm font-mono font-bold text-[#123234] dark:text-white"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-[#123234] dark:text-slate-200 block mb-1">
                  {language === 'bn' ? 'মাস (Months):' : 'Months Missed:'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={11}
                  value={calcMonths}
                  onChange={(e) => setCalcMonths(Math.max(0, Math.min(11, parseInt(e.target.value, 10) || 0)))}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0C454B] border border-[#B9E2DD] dark:border-[#13545A] text-sm font-mono font-bold text-[#123234] dark:text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setCalcMode('add')}
                  className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                    calcMode === 'add'
                      ? 'bg-[#0F5F62] text-white border-[#0F5F62]'
                      : 'bg-white dark:bg-[#0C454B] text-[#123234] dark:text-slate-200 border-[#B9E2DD]'
                  }`}
                >
                  {language === 'bn' ? 'আগের সাথে যোগ' : 'Add to Current'}
                </button>
                <button
                  type="button"
                  onClick={() => setCalcMode('set')}
                  className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                    calcMode === 'set'
                      ? 'bg-[#0F5F62] text-white border-[#0F5F62]'
                      : 'bg-white dark:bg-[#0C454B] text-[#123234] dark:text-slate-200 border-[#B9E2DD]'
                  }`}
                >
                  {language === 'bn' ? 'নতুন করে সেট' : 'Set Exact'}
                </button>
              </div>

              <button
                type="button"
                onClick={handleApplyHistoricalCalc}
                className="px-4 py-2 rounded-xl bg-[#0F5F62] hover:bg-[#083B40] text-white text-xs font-bold cursor-pointer shadow-xs"
              >
                {language === 'bn'
                  ? `হিসাব যোগ করুন (${toBn(calcYears * 365 + calcMonths * 30)} দিন)`
                  : `Apply (${calcYears * 365 + calcMonths * 30} days)`}
              </button>
            </div>
          </div>
        )}

        {/* Per-Waqt + Witr Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {[
            ...WAQT_LIST.map((w) => ({ id: w.id as keyof HistoricalQazaMap, nameBn: w.nameBn, nameEn: w.nameEn })),
            { id: 'witr' as const, nameBn: 'বিতর (ওয়াজিব)', nameEn: 'Witr' },
          ].map((item) => {
            const count = historicalQaza[item.id] || 0;
            return (
              <div
                key={item.id}
                className="p-2.5 rounded-2xl bg-[#F3FAF9]/80 dark:bg-[#083B40]/60 border border-[#D7E9E7] dark:border-[#13545A] flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-[#123234] dark:text-white truncate">
                    {language === 'bn' ? item.nameBn : item.nameEn}
                  </span>
                  <span
                    className={`text-xs font-mono font-black px-2 py-0.5 rounded-lg ${
                      count > 0
                        ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200'
                        : 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {language === 'bn' ? toBn(count) : count}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={count === 0}
                    onClick={() => handleAdjustHistorical(item.id, -1)}
                    className={`flex-1 py-1.5 rounded-xl text-[11px] font-bold transition-colors ${
                      count > 0
                        ? 'bg-[#0F5F62] hover:bg-[#083B40] text-white cursor-pointer'
                        : 'bg-slate-200/70 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    {language === 'bn' ? '-১ আদায়' : '-1 Prayed'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAdjustHistorical(item.id, 1)}
                    className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#0C454B] border border-[#B9E2DD]/70 dark:border-[#13545A] text-[11px] font-bold text-[#0F5F62] dark:text-[#B9E2DD] hover:bg-[#E6F3F2] cursor-pointer"
                    title={language === 'bn' ? '১টি কাজা যোগ করুন' : 'Add 1 Qaza'}
                  >
                    +১
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default NamazTracker;
