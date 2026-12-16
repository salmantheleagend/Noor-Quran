import React, { useMemo, useState } from 'react';
import { AppLanguage } from '../types';
import { getBengaliDate, getHijriDate, toBn } from '../utils/prayerTimes';
import { triggerHaptic } from '../utils/audioPlayer';
import { Calendar, ChevronLeft, ChevronRight, Moon, Sparkles, Star } from 'lucide-react';

interface HijriCalendarProps {
  language: AppLanguage;
}

interface IslamicEventDef {
  month: number; // 1..12 (1=Muharram ... 12=Dhul Hijjah)
  day: number;
  titleBn: string;
  titleEn: string;
  descBn: string;
  descEn: string;
  type: 'eid' | 'fasting' | 'sacred';
}

const HIJRI_MONTHS_BN = [
  'মুহাররম', 'সফর', 'রবিউল আউয়াল', 'রবিউস সানি',
  'জমাদিউল আউয়াল', 'জমাদিউস সানি', 'রজব', 'শাবান',
  'রমাদান', 'শাওয়াল', 'জিলকদ', 'জিলহজ',
];

const HIJRI_MONTHS_EN = [
  'Muharram', 'Safar', 'Rabi al-Awwal', 'Rabi ath-Thani',
  'Jumada al-Awwal', 'Jumada ath-Thani', 'Rajab', "Sha'ban",
  'Ramadan', 'Shawwal', "Dhu al-Qi'dah", 'Dhu al-Hijjah',
];

const ISLAMIC_EVENTS: IslamicEventDef[] = [
  {
    month: 1,
    day: 1,
    titleBn: 'হিজরি নববর্ষ',
    titleEn: 'Islamic New Year',
    descBn: 'ইসলামী হিজরি সনের প্রথম দিন — আত্মসমালোচনা ও কল্যাণের অঙ্গীকার।',
    descEn: 'First day of the Islamic Hijri calendar year.',
    type: 'sacred',
  },
  {
    month: 1,
    day: 9,
    titleBn: 'তাসুআ (সুন্নাত রোজা)',
    titleEn: "Tasu'a (Sunnah Fast)",
    descBn: 'আশুরার আগের দিন ৯ মুহাররম সুন্নাত রোজা রাখা উত্তম।',
    descEn: 'Recommended Sunnah fast preceding Ashura.',
    type: 'fasting',
  },
  {
    month: 1,
    day: 10,
    titleBn: 'পবিত্র আশুরা',
    titleEn: 'Day of Ashura',
    descBn: '১০ মুহাররম রোজা রাখলে বিগত এক বছরের গুনাহ মাফ হয় (সহীহ মুসলিম)।',
    descEn: 'Fasting on 10th Muharram expiates minor sins of the previous year.',
    type: 'fasting',
  },
  {
    month: 3,
    day: 12,
    titleBn: 'সীরাত ও নবীজির আগমন স্মরণ',
    titleEn: '12th Rabi al-Awwal',
    descBn: 'নবী করীম (ﷺ)-এর আদর্শ ও সীরাত অধ্যয়ন এবং অধিক দরূদ পাঠ।',
    descEn: 'Reflect on the Prophetic Seerah and send abundant Salawat.',
    type: 'sacred',
  },
  {
    month: 7,
    day: 27,
    titleBn: 'শবে মিরাজ স্মরণ',
    titleEn: 'Isra & Miraj Remembrance',
    descBn: 'নবীজি (ﷺ)-এর ঊর্ধ্বগমন ও ৫ ওয়াক্ত সালাতের উপহার লাভের ঐতিহাসিক স্মরণ।',
    descEn: 'Commemorating the Night Journey and the gift of five daily prayers.',
    type: 'sacred',
  },
  {
    month: 8,
    day: 15,
    titleBn: 'শবে বরাত (লাইলাতুন নিসফ মিন শাবান)',
    titleEn: "Mid-Sha'ban (Shab-e-Barat)",
    descBn: '১৫ শাবান রাত্রি ক্ষমা প্রার্থনা ও নফল ইবাদত এবং দিনে সুন্নাত রোজা।',
    descEn: "Blessed night of forgiveness in mid-Sha'ban.",
    type: 'fasting',
  },
  {
    month: 9,
    day: 1,
    titleBn: 'মাহে রমাদান শুরু',
    titleEn: '1st Ramadan (Fasting Begins)',
    descBn: 'কুরআন নাযিল ও সিয়াম সাধনার পবিত্র মাস রমাদানের সূচনা।',
    descEn: 'Start of the blessed month of Ramadan fasting and Quran.',
    type: 'fasting',
  },
  {
    month: 9,
    day: 21,
    titleBn: 'লাইলাতুল কদর অনুসন্ধান (২১তম রাত)',
    titleEn: 'Laylatul Qadr Odd Night (21st)',
    descBn: 'শেষ দশকের বিজোড় রাতগুলোতে লাইলাতুল কদরের বিশেষ ইবাদত।',
    descEn: 'First odd night of the last ten nights of Ramadan.',
    type: 'sacred',
  },
  {
    month: 9,
    day: 27,
    titleBn: 'সম্ভাব্য শবে কদর (২৭তম রাত)',
    titleEn: '27th Ramadan Night',
    descBn: 'হাজার মাসের চেয়ে উত্তম রাত অনুসন্ধান, কুরআন ও দোয়া।',
    descEn: 'Odd night among the blessed final nights of Ramadan.',
    type: 'sacred',
  },
  {
    month: 10,
    day: 1,
    titleBn: 'পবিত্র ঈদুল ফিতর',
    titleEn: 'Eid al-Fitr',
    descBn: 'ফিতরা আদায়, ঈদের সালাত ও মুসলিম উম্মাহর আনন্দের দিন।',
    descEn: 'Festival of breaking the fast after Ramadan.',
    type: 'eid',
  },
  {
    month: 12,
    day: 9,
    titleBn: 'আরাফার দিন (সুন্নাত রোজা)',
    titleEn: 'Day of Arafah',
    descBn: 'হজযাত্রীরা আরাফাতের ময়দানে অবস্থান করেন; অন্যদের রোজায় ২ বছরের গুনাহ মাফ হয়।',
    descEn: 'Fasting on Arafah expiates sins of the past and coming year.',
    type: 'fasting',
  },
  {
    month: 12,
    day: 10,
    titleBn: 'পবিত্র ঈদুল আযহা',
    titleEn: 'Eid al-Adha',
    descBn: 'কুরবানি, ত্যাগ ও ঈদের তাকবীরের মহিমান্বিত দিন।',
    descEn: 'Festival of Sacrifice and Eid prayers.',
    type: 'eid',
  },
];

interface CalendarDayCell {
  gregDate: Date;
  hijriDay: number;
  hijriMonthIndex: number; // 0..11
  hijriYear: number;
  isToday: boolean;
  isFriday: boolean;
  isAyyamBiz: boolean;
  event?: IslamicEventDef;
}

function findGregorianAnchorForHijriMonth(
  targetMonthIdx: number,
  targetYear: number
): Date {
  const approxMonthsFromNow =
    (targetYear - getHijriDate(new Date()).year) * 12 +
    (targetMonthIdx - HIJRI_MONTHS_EN.indexOf(getHijriDate(new Date()).monthNameEn));

  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);
  cursor.setDate(cursor.getDate() + Math.round(approxMonthsFromNow * 29.53));

  // Fine tune to reach the target Hijri month & day 1
  for (let i = 0; i < 45; i++) {
    const h = getHijriDate(cursor);
    const curIdx = HIJRI_MONTHS_EN.indexOf(h.monthNameEn);
    const diffMonths = (targetYear - h.year) * 12 + (targetMonthIdx - curIdx);
    if (diffMonths === 0 && h.day === 1) break;
    if (diffMonths !== 0) {
      cursor.setDate(cursor.getDate() + diffMonths * 29);
    } else {
      cursor.setDate(cursor.getDate() - (h.day - 1));
    }
  }
  return cursor;
}

export const HijriCalendar: React.FC<HijriCalendarProps> = ({ language }) => {
  const isBn = language === 'bn';
  const todayHijri = useMemo(() => getHijriDate(new Date()), []);
  const initialMonthIdx = Math.max(0, HIJRI_MONTHS_EN.indexOf(todayHijri.monthNameEn));

  const [viewMonthIdx, setViewMonthIdx] = useState<number>(initialMonthIdx);
  const [viewYear, setViewYear] = useState<number>(todayHijri.year);
  const [selectedCell, setSelectedCell] = useState<CalendarDayCell | null>(null);

  const monthCells = useMemo(() => {
    const startAnchor = findGregorianAnchorForHijriMonth(viewMonthIdx, viewYear);
    const cells: CalendarDayCell[] = [];
    const todayStr = new Date().toDateString();

    for (let i = 0; i < 30; i++) {
      const d = new Date(startAnchor);
      d.setDate(startAnchor.getDate() + i);
      const h = getHijriDate(d);
      const mIdx = HIJRI_MONTHS_EN.indexOf(h.monthNameEn);
      if (mIdx !== viewMonthIdx || h.year !== viewYear) break;

      const event = ISLAMIC_EVENTS.find(
        (ev) => ev.month === viewMonthIdx + 1 && ev.day === h.day
      );

      cells.push({
        gregDate: d,
        hijriDay: h.day,
        hijriMonthIndex: mIdx,
        hijriYear: h.year,
        isToday: d.toDateString() === todayStr,
        isFriday: d.getDay() === 5,
        isAyyamBiz: h.day === 13 || h.day === 14 || h.day === 15,
        event,
      });
    }
    return cells;
  }, [viewMonthIdx, viewYear]);

  const leadingEmptyCols = monthCells.length > 0 ? monthCells[0].gregDate.getDay() : 0;

  const activeDay =
    selectedCell ||
    monthCells.find((c) => c.isToday) ||
    monthCells[0] ||
    null;

  const handlePrevMonth = () => {
    triggerHaptic(10);
    setSelectedCell(null);
    if (viewMonthIdx === 0) {
      setViewMonthIdx(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonthIdx((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    triggerHaptic(10);
    setSelectedCell(null);
    if (viewMonthIdx === 11) {
      setViewMonthIdx(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonthIdx((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    triggerHaptic(15);
    setSelectedCell(null);
    setViewMonthIdx(initialMonthIdx);
    setViewYear(todayHijri.year);
  };

  const weekdays = isBn
    ? ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি']
    : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const monthEvents = useMemo(
    () => ISLAMIC_EVENTS.filter((e) => e.month === viewMonthIdx + 1),
    [viewMonthIdx]
  );

  return (
    <div className="pb-28 pt-2 px-3 sm:px-4 max-w-2xl mx-auto space-y-4 text-[#123234] dark:text-[#F3FAF9]">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#083B40] dark:text-white flex items-center gap-2">
            <Calendar className="w-5 h-5 text-[#0F5F62] dark:text-[#B9E2DD]" />
            <span>{isBn ? 'হিজরি ও ইসলামিক ক্যালেন্ডার' : 'Hijri & Islamic Calendar'}</span>
          </h2>
          <p className="text-xs text-[#5E7475] dark:text-[#B9E2DD]/80 mt-0.5">
            {isBn
              ? 'হিজরি তারিখ, আইয়ামে বীজ (১৩-১৫), ঈদ, আশুরা ও রমাদান সূচি'
              : 'Track Hijri months, Ayyam-e-Biz fasting days, and sacred Islamic dates'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleJumpToday}
          className="min-h-[40px] px-3 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] text-xs font-bold text-[#0F5F62] dark:text-[#B9E2DD] cursor-pointer hover:bg-[#B9E2DD]/30 shrink-0"
        >
          {isBn ? 'আজ' : 'Today'}
        </button>
      </div>

      {/* Month Navigator Card */}
      <div className="rounded-3xl bg-white dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] p-4 shadow-2xs space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="w-11 h-11 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] flex items-center justify-center text-[#0F5F62] dark:text-[#B9E2DD] cursor-pointer hover:bg-[#B9E2DD]/30"
            aria-label={isBn ? 'পূর্ববর্তী মাস' : 'Previous month'}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <div className="text-center">
            <h3 className="text-base sm:text-lg font-extrabold text-[#083B40] dark:text-white">
              {isBn
                ? `${HIJRI_MONTHS_BN[viewMonthIdx]} ${toBn(viewYear)} হিজরি`
                : `${HIJRI_MONTHS_EN[viewMonthIdx]} ${viewYear} AH`}
            </h3>
            {monthCells.length > 0 && (
              <p className="text-[11px] text-[#5E7475] dark:text-[#B9E2DD]/80">
                {monthCells[0].gregDate.toLocaleDateString(isBn ? 'bn-BD' : 'en-US', {
                  day: 'numeric',
                  month: 'short',
                })}{' '}
                –{' '}
                {monthCells[monthCells.length - 1].gregDate.toLocaleDateString(
                  isBn ? 'bn-BD' : 'en-US',
                  { day: 'numeric', month: 'short', year: 'numeric' }
                )}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={handleNextMonth}
            className="w-11 h-11 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] flex items-center justify-center text-[#0F5F62] dark:text-[#B9E2DD] cursor-pointer hover:bg-[#B9E2DD]/30"
            aria-label={isBn ? 'পরবর্তী মাস' : 'Next month'}
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Weekday Header */}
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-[#5E7475] dark:text-[#B9E2DD]/80">
          {weekdays.map((day, idx) => (
            <div key={day} className={idx === 5 ? 'text-[#0F5F62] dark:text-[#B9E2DD]' : ''}>
              {day}
            </div>
          ))}
        </div>

        {/* Calendar Grid */}
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: leadingEmptyCols }).map((_, idx) => (
            <div key={`empty-${idx}`} className="h-12 sm:h-14" />
          ))}

          {monthCells.map((cell) => {
            const isSelected = activeDay?.hijriDay === cell.hijriDay;
            return (
              <button
                key={cell.hijriDay}
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setSelectedCell(cell);
                }}
                className={`min-h-[48px] sm:min-h-[54px] rounded-2xl p-1 flex flex-col items-center justify-center relative transition-all cursor-pointer border tabular-nums ${
                  cell.isToday
                    ? 'bg-[#0F5F62] text-white border-[#0F5F62] shadow-sm font-black'
                    : isSelected
                    ? 'bg-[#B9E2DD]/35 dark:bg-[#083B40] border-[#0F5F62] dark:border-[#B9E2DD] text-[#083B40] dark:text-white font-bold'
                    : cell.event
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/35 border-emerald-300/70 dark:border-emerald-700/60 text-[#083B40] dark:text-emerald-100'
                    : cell.isAyyamBiz
                    ? 'bg-[#F3FAF9] dark:bg-[#083B40]/70 border-[#B9E2DD] dark:border-[#194E52] text-[#083B40] dark:text-[#B9E2DD]'
                    : 'bg-[#FCFAF8] dark:bg-[#083B40]/30 border-transparent hover:border-[#D7E9E7] dark:hover:border-[#13545A]'
                }`}
              >
                <span className="text-xs sm:text-sm font-mono leading-none">
                  {isBn ? toBn(cell.hijriDay) : cell.hijriDay}
                </span>
                <span
                  className={`text-[9px] font-mono mt-0.5 leading-none ${
                    cell.isToday ? 'text-[#B9E2DD]' : 'text-[#5E7475] dark:text-slate-400'
                  }`}
                >
                  {isBn ? toBn(cell.gregDate.getDate()) : cell.gregDate.getDate()}
                </span>

                {(cell.event || cell.isAyyamBiz) && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full absolute top-1 right-1 ${
                      cell.isToday
                        ? 'bg-[#B9E2DD]'
                        : cell.event
                        ? 'bg-emerald-500'
                        : 'bg-amber-400'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center justify-center gap-4 pt-2 border-t border-[#D7E9E7] dark:border-[#13545A] text-[11px] text-[#5E7475] dark:text-[#B9E2DD]/80">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            <span>{isBn ? 'আইয়ামে বীজ (১৩-১৫)' : 'Ayyam-e-Biz (13–15)'}</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>{isBn ? 'বিশেষ ইসলামিক দিবস' : 'Special Islamic Day'}</span>
          </span>
        </div>
      </div>

      {/* Selected Day Details */}
      {activeDay && (
        <div className="p-4 rounded-3xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-[#083B40] dark:text-white">
                {isBn
                  ? `${toBn(activeDay.hijriDay)} ${HIJRI_MONTHS_BN[activeDay.hijriMonthIndex]}, ${toBn(activeDay.hijriYear)} হিজরি`
                  : `${activeDay.hijriDay} ${HIJRI_MONTHS_EN[activeDay.hijriMonthIndex]}, ${activeDay.hijriYear} AH`}
              </h4>
              <p className="text-xs text-[#5E7475] dark:text-[#B9E2DD]/80 mt-0.5">
                {activeDay.gregDate.toLocaleDateString(isBn ? 'bn-BD' : 'en-US', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
                {isBn ? ` · ${getBengaliDate(activeDay.gregDate).fullBn}` : ''}
              </p>
            </div>
            {activeDay.isToday && (
              <span className="text-[10px] font-bold px-2 py-1 rounded-lg bg-[#0F5F62] text-white shrink-0">
                {isBn ? 'আজ' : 'Today'}
              </span>
            )}
          </div>

          {activeDay.event && (
            <div className="p-3 rounded-2xl bg-white dark:bg-[#0C454B] border border-emerald-300/60 dark:border-emerald-700/60 flex items-start gap-2.5 text-xs">
              <Star className="w-4 h-4 text-emerald-600 dark:text-emerald-300 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-[#083B40] dark:text-white block">
                  {isBn ? activeDay.event.titleBn : activeDay.event.titleEn}
                </span>
                <p className="text-[#5E7475] dark:text-slate-300 mt-0.5 leading-relaxed">
                  {isBn ? activeDay.event.descBn : activeDay.event.descEn}
                </p>
              </div>
            </div>
          )}

          {activeDay.isAyyamBiz && (
            <div className="p-3 rounded-2xl bg-white dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] flex items-start gap-2.5 text-xs">
              <Moon className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD] shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-[#083B40] dark:text-white block">
                  {isBn ? 'আইয়ামে বীজের সুন্নাত রোজা' : 'Ayyam-e-Biz Sunnah Fast'}
                </span>
                <p className="text-[#5E7475] dark:text-slate-300 mt-0.5">
                  {isBn
                    ? 'প্রতি চান্দ্র মাসের ১৩, ১৪ ও ১৫ তারিখে নফল রোজা রাখা সুন্নাত—এটি সারা বছর রোজা রাখার সমান সওয়াব।'
                    : 'Fasting the 13th, 14th, and 15th of each lunar month carries the reward of fasting the whole year.'}
                </p>
              </div>
            </div>
          )}

          {activeDay.isFriday && (
            <div className="p-3 rounded-2xl bg-white dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] flex items-start gap-2.5 text-xs">
              <Sparkles className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD] shrink-0 mt-0.5" />
              <p className="text-[#5E7475] dark:text-slate-300">
                {isBn
                  ? 'জুমুআর দিন — সূরা আল-কাহফ তিলাওয়াত ও অধিক দরূদ পাঠের সুন্নাত।'
                  : "Day of Jumu'ah — Sunnah to recite Surah Al-Kahf and increase Salawat."}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Special Dates in Current Month or Key Annual Milestones */}
      <div className="p-4 rounded-3xl bg-white dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] space-y-2.5 shadow-2xs">
        <h3 className="text-xs sm:text-sm font-bold text-[#083B40] dark:text-white">
          {monthEvents.length > 0
            ? isBn
              ? `${HIJRI_MONTHS_BN[viewMonthIdx]} মাসের বিশেষ দিনসমূহ`
              : `Key Dates in ${HIJRI_MONTHS_EN[viewMonthIdx]}`
            : isBn
            ? 'গুরুত্বপূর্ণ বাৎসরিক ইসলামিক দিবসসমূহ'
            : 'Notable Annual Islamic Dates'}
        </h3>

        <div className="space-y-2">
          {(monthEvents.length > 0 ? monthEvents : ISLAMIC_EVENTS.slice(0, 6)).map((ev) => (
            <button
              key={`${ev.month}-${ev.day}`}
              type="button"
              onClick={() => {
                triggerHaptic(10);
                setViewMonthIdx(ev.month - 1);
                setSelectedCell(null);
              }}
              className="w-full text-left p-3 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] flex items-start justify-between gap-3 cursor-pointer hover:border-[#0F5F62] transition-colors"
            >
              <div>
                <h4 className="text-xs font-bold text-[#083B40] dark:text-white">
                  {isBn ? ev.titleBn : ev.titleEn}
                </h4>
                <p className="text-[11px] text-[#5E7475] dark:text-slate-300 mt-0.5 leading-snug">
                  {isBn ? ev.descBn : ev.descEn}
                </p>
              </div>
              <span className="text-[10px] font-mono font-bold text-[#0F5F62] dark:text-[#B9E2DD] shrink-0">
                {isBn
                  ? `${toBn(ev.day)} ${HIJRI_MONTHS_BN[ev.month - 1]}`
                  : `${ev.day} ${HIJRI_MONTHS_EN[ev.month - 1]}`}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default HijriCalendar;
