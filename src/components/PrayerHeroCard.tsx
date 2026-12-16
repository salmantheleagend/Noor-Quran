import React, { useState, useEffect } from 'react';
import {
  Sunrise,
  Sunset,
  Moon,
  AlertTriangle,
  Utensils,
} from 'lucide-react';
import { AppLanguage, CurrentWaqtStatus, PrayerTimesData } from '../types';
import { toBn } from '../utils/prayerTimes';
import heroMosqueArt from '../assets/images/islamic_hero_mosque_1790957336258.jpg';

interface PrayerHeroCardProps {
  waqtStatus: CurrentWaqtStatus;
  prayerTimes: PrayerTimesData;
  language: AppLanguage;
  isFriday: boolean;
  t: Record<string, string>;
  getWaqtName: (name: string) => string;
  formatPrayerTime12h: (timeStr: string, lang: AppLanguage) => string;
}

export const PrayerHeroCard: React.FC<PrayerHeroCardProps> = ({
  waqtStatus,
  prayerTimes,
  language,
  isFriday,
  t,
  getWaqtName,
  formatPrayerTime12h,
}) => {
  const [completedCount, setCompletedCount] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('noor_quran_namaz_tracker_log_v2');
      if (saved) {
        const d = new Date();
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const parsed = JSON.parse(saved);
        const today = parsed[key];
        if (today) {
          return ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].filter((w) => today[w] === 'prayed').length;
        }
      }
    } catch {
      // ignore
    }
    return 0;
  });

  useEffect(() => {
    const handleSync = () => {
      try {
        const saved = localStorage.getItem('noor_quran_namaz_tracker_log_v2');
        if (saved) {
          const d = new Date();
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          const parsed = JSON.parse(saved);
          const today = parsed[key];
          if (today) {
            setCompletedCount(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].filter((w) => today[w] === 'prayed').length);
            return;
          }
        }
        setCompletedCount(0);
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

  return (
    <section
      aria-label={waqtStatus.isProhibited ? t.prohibitedTime : t.currentWaqt}
      className="relative overflow-hidden rounded-3xl text-white shadow-lg shadow-[#083B40]/15 select-none border border-[#1B6A70]/55"
      style={{
        transform: 'translateZ(0)',
      }}
    >
      {/* Rich Layered Deep Teal Atmospheric Backdrop */}
      <div className="absolute inset-0 bg-linear-to-br from-[#0B4F55] via-[#083B40] to-[#042327] pointer-events-none" />

      {/* Subtle Ambient Top-Left Highlight & Deep Horizon Vignette */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 16% 12%, rgba(185, 226, 221, 0.16) 0%, transparent 52%), radial-gradient(circle at 88% 85%, rgba(4, 29, 32, 0.55) 0%, transparent 55%)',
        }}
      />

      {/* Low-opacity Mosque Silhouette */}
      <img
        src={heroMosqueArt}
        alt=""
        role="presentation"
        className="absolute inset-0 w-full h-full object-cover opacity-[0.07] mix-blend-luminosity pointer-events-none"
        onError={(e) => {
          (e.currentTarget as HTMLElement).style.display = 'none';
        }}
      />

      {/* Architectural Islamic 8-Point Rosette Geometry - Top-Right */}
      <div className="absolute -top-8 -right-8 w-40 h-40 pointer-events-none opacity-[0.11] text-[#B9E2DD]">
        <svg viewBox="0 0 120 120" fill="none" stroke="currentColor" strokeWidth="1" className="w-full h-full">
          <polygon points="60,8 73,47 112,60 73,73 60,112 47,73 8,60 47,47" />
          <polygon points="60,18 70,50 102,60 70,70 60,102 50,70 18,60 50,50" />
          <rect x="34" y="34" width="52" height="52" transform="rotate(45 60 60)" strokeOpacity="0.65" />
          <circle cx="60" cy="60" r="18" />
          <circle cx="60" cy="60" r="36" strokeDasharray="2 3" />
        </svg>
      </div>

      {/* Subtle Mihrab Arcade Silhouette along base */}
      <div className="absolute bottom-0 left-0 right-0 h-14 pointer-events-none opacity-[0.06] text-[#B9E2DD] overflow-hidden">
        <svg viewBox="0 0 400 56" fill="none" stroke="currentColor" strokeWidth="1" className="w-full h-full" preserveAspectRatio="none">
          <path d="M 0,56 L 0,34 Q 25,12 50,2 Q 75,12 100,34 L 100,56" />
          <path d="M 100,56 L 100,34 Q 125,12 150,2 Q 175,12 200,34 L 200,56" />
          <path d="M 200,56 L 200,34 Q 225,12 250,2 Q 275,12 300,34 L 300,56" />
          <path d="M 300,56 L 300,34 Q 325,12 350,2 Q 375,12 400,34 L 400,56" />
        </svg>
      </div>

      {/* Main Content Container */}
      <div className="relative z-10 p-4 sm:p-5 space-y-4">
        {/* 1. Editorial Header Metadata Row (Zero-Pill Clean Typography + 5-Waqt Segmented Progress) */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-2.5">
          <div className="flex items-center gap-2 min-w-0 text-[11px] font-semibold tracking-wide text-[#B9E2DD]">
            <span className={waqtStatus.isProhibited ? 'text-rose-300 font-bold' : ''}>
              {waqtStatus.isProhibited ? t.prohibitedTime : t.currentWaqt}
            </span>
            {isFriday && (
              <>
                <span className="text-white/30" aria-hidden="true">·</span>
                <span className="text-white/95 font-bold whitespace-nowrap">
                  {language === 'bn' ? "জুমু'আর দিন" : 'Jumuah'}
                </span>
              </>
            )}
          </div>

          {/* Minimal 5-Prayer Daily Completion Pips */}
          <div
            className="flex items-center gap-2 shrink-0"
            title={
              language === 'bn'
                ? 'আজকের ৫ ওয়াক্ত সালাত সম্পন্ন করার অগ্রগতি'
                : "Today's 5 daily prayers progress"
            }
          >
            <div className="flex items-center gap-1" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((idx) => (
                <span
                  key={idx}
                  className={`h-1.5 w-3 rounded-full transition-colors duration-300 ${
                    idx < completedCount ? 'bg-[#B9E2DD]' : 'bg-white/20'
                  }`}
                />
              ))}
            </div>
            <span className="text-[11px] font-mono font-bold tabular-nums text-[#B9E2DD]">
              {language === 'bn' ? `${toBn(completedCount)}/৫` : `${completedCount}/5`}
            </span>
          </div>
        </div>

        {/* 2. Primary Focal Zone: Active Waqt Name & Crisp Chronometer Countdown */}
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="text-2xl sm:text-[30px] font-black tracking-tight text-white leading-none truncate">
              {getWaqtName(waqtStatus.currentWaqt)}
            </h2>

            {waqtStatus.isProhibited ? (
              <p className="text-[11px] sm:text-xs text-rose-200 font-medium flex items-center gap-1.5 pt-0.5 truncate">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-300" />
                <span className="truncate">{waqtStatus.prohibitedReason}</span>
              </p>
            ) : (
              <p className="text-[11px] sm:text-xs text-[#B9E2DD]/90 font-medium pt-0.5 truncate">
                <span>{language === 'bn' ? 'পরবর্তী:' : `${t.nextPrayer}:`}</span>{' '}
                <strong className="text-white font-bold">
                  {getWaqtName(waqtStatus.nextWaqt)}
                </strong>
                <span className="mx-1 text-white/40" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[#B9E2DD]">
                  {formatPrayerTime12h(waqtStatus.nextWaqtTime, language)}
                </span>
              </p>
            )}
          </div>

          {/* Precision Countdown Readout */}
          <div className="text-right shrink-0 pl-1">
            <span className="text-[10px] font-semibold tracking-wide text-[#B9E2DD]/75 block mb-0.5">
              {t.timeRemaining}
            </span>
            <span className="text-[22px] sm:text-[26px] font-black font-mono tabular-nums tracking-tight text-white leading-none block">
              {waqtStatus.formattedRemaining}
            </span>
          </div>
        </div>

        {/* 3. Luminous Waqt Elapsed Progress Track */}
        <div className="space-y-1.5">
          <div className="relative w-full bg-[#042124]/80 rounded-full h-2 overflow-visible border border-[#B9E2DD]/15">
            <div
              className="relative h-full rounded-full bg-linear-to-r from-[#5AB0AA] to-[#B9E2DD] transition-all duration-700 ease-out"
              style={{ width: `${Math.max(4, Math.min(100, waqtStatus.progressPercent))}%` }}
            >
              <span className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#F8FEFD] shadow-xs ring-2 ring-[#B9E2DD]/55" />
            </div>
          </div>
          <div className="flex items-center justify-between text-[10px] font-medium text-white/65">
            <span>{language === 'bn' ? 'ওয়াক্ত শুরু' : 'Start'}</span>
            <span className="font-mono tabular-nums font-bold text-[#B9E2DD]">
              {language === 'bn'
                ? `${toBn(waqtStatus.progressPercent)}% অতিবাহিত`
                : `${waqtStatus.progressPercent}% elapsed`}
            </span>
            <span>{language === 'bn' ? 'ওয়াক্ত শেষ' : 'End'}</span>
          </div>
        </div>

        {/* 4. Unified Solar & Night Key Times Grid (Hairline-Divided Horology Strip) */}
        <div className="rounded-2xl overflow-hidden border border-[#B9E2DD]/15 bg-[#B9E2DD]/15 backdrop-blur-xs grid grid-cols-2 sm:grid-cols-4 gap-px">
          {/* 1. সূর্যোদয় */}
          <div className="bg-[#062C31]/90 px-2.5 py-2.5 flex flex-col justify-between items-center text-center">
            <div className="flex items-center gap-1 text-[10.5px] font-medium text-[#B9E2DD]/85">
              <Sunrise className="w-3 h-3 shrink-0 text-[#B9E2DD]" />
              <span>{t.sunrise}</span>
            </div>
            <span className="text-xs sm:text-[13px] font-bold font-mono tabular-nums text-white mt-1 leading-tight">
              {formatPrayerTime12h(prayerTimes.sunrise, language)}
            </span>
          </div>

          {/* 2. সূর্যাস্ত */}
          <div className="bg-[#062C31]/90 px-2.5 py-2.5 flex flex-col justify-between items-center text-center">
            <div className="flex items-center gap-1 text-[10.5px] font-medium text-[#B9E2DD]/85">
              <Sunset className="w-3 h-3 shrink-0 text-[#B9E2DD]" />
              <span>{t.sunset || (language === 'bn' ? 'সূর্যাস্ত' : 'Sunset')}</span>
            </div>
            <span className="text-xs sm:text-[13px] font-bold font-mono tabular-nums text-white mt-1 leading-tight">
              {formatPrayerTime12h(prayerTimes.sunset, language)}
            </span>
          </div>

          {/* 3. ইফতার */}
          <div className="bg-[#062C31]/90 px-2.5 py-2.5 flex flex-col justify-between items-center text-center">
            <div className="flex items-center gap-1 text-[10.5px] font-medium text-[#B9E2DD]/85">
              <Utensils className="w-3 h-3 shrink-0 text-[#B9E2DD]" />
              <span>{t.iftar}</span>
            </div>
            <span className="text-xs sm:text-[13px] font-bold font-mono tabular-nums text-[#B9E2DD] mt-1 leading-tight">
              {formatPrayerTime12h(prayerTimes.iftar, language)}
            </span>
          </div>

          {/* 4. তাহাজ্জুদ */}
          <div className="bg-[#062C31]/90 px-2.5 py-2.5 flex flex-col justify-between items-center text-center">
            <div className="flex items-center gap-1 text-[10.5px] font-medium text-[#B9E2DD]/85">
              <Moon className="w-3 h-3 shrink-0 text-[#B9E2DD]" />
              <span>{t.tahajjud}</span>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-1 gap-y-0.5 font-mono tabular-nums text-[10.5px] sm:text-[11px] font-bold mt-1 leading-tight">
              <span className="text-white/95">{formatPrayerTime12h(prayerTimes.tahajjudStart, language)}</span>
              <span className="text-white/40">-</span>
              <span className="text-[#B9E2DD]">{formatPrayerTime12h(prayerTimes.tahajjudEnd, language)}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
