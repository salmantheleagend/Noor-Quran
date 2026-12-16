import React, { useState } from 'react';
import { NaflPrayerItem, AppLanguage } from '../types';
import { formatPrayerTime12h } from '../utils/prayerTimes';
import { triggerHaptic } from '../utils/audioPlayer';
import { ChevronRight, Clock, Sparkles } from 'lucide-react';

interface NaflHeroCardProps {
  runningNafl: NaflPrayerItem;
  language: AppLanguage;
  onNavigate?: (tab: string) => void;
  compact?: boolean;
}

export const NaflHeroCard: React.FC<NaflHeroCardProps> = ({
  runningNafl,
  language,
  onNavigate,
  compact = false,
}) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(false);

  const displayName = language === 'bn' ? runningNafl.nameBn : (runningNafl.nameEn || runningNafl.nameBn);
  const displayRakat = language === 'bn' ? runningNafl.rakatBn : (runningNafl.rakatEn || runningNafl.rakatBn);
  const displayVirtue = language === 'bn' ? runningNafl.virtueBn : (runningNafl.virtueEn || runningNafl.virtueBn);
  const statusBadgeText = language === 'bn' ? 'চলমান নফল নামাজ' : 'Active Voluntary Prayer';
  const remainingText = language === 'bn'
    ? (runningNafl.remainingMinutes ? `বাকি ${runningNafl.remainingMinutes} মি.` : 'চলমান')
    : (runningNafl.remainingMinutes ? `${runningNafl.remainingMinutes}m left` : 'Active');

  return (
    <div className="relative overflow-hidden rounded-2xl bg-linear-to-r from-[#083B40] via-[#0B4A50] to-[#062C30] text-white shadow-xs border border-[#13545A] select-none">
      <div className="p-3 sm:p-3.5 space-y-2">
        {/* Top Row: Label + Remaining Time + Actions */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-2 h-2 rounded-full bg-[#B9E2DD] animate-pulse shrink-0" />
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#B9E2DD] truncate">
              {statusBadgeText}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[10.5px] font-mono font-bold px-2 py-0.5 rounded-full bg-white/10 text-[#B9E2DD] border border-[#B9E2DD]/25">
              {remainingText}
            </span>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                setIsExpanded((prev) => !prev);
              }}
              className="px-2 py-1 rounded-lg bg-[#0C454B] hover:bg-[#0F5F62] border border-[#B9E2DD]/25 text-white text-[10px] font-bold transition-colors cursor-pointer flex items-center gap-0.5"
            >
              <span>{isExpanded ? (language === 'bn' ? 'সংক্ষেপ' : 'Less') : (language === 'bn' ? 'ফজিলত' : 'Virtue')}</span>
              <ChevronRight className={`w-3 h-3 transition-transform duration-200 ${isExpanded ? 'rotate-90' : ''}`} />
            </button>
          </div>
        </div>

        {/* Main Row: Prayer Name, Rakat & Time Window */}
        <div className="flex items-center justify-between gap-2.5 flex-wrap">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className={`${compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg'} font-bold text-white leading-tight`}>
                {displayName}
              </h3>
              <span className="font-uthmani text-xs sm:text-sm font-semibold text-[#B9E2DD]/90" dir="rtl">
                {runningNafl.nameAr}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-[#E6F3F2]/85 mt-1 flex-wrap">
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-white">
                <Clock className="w-3 h-3 text-[#B9E2DD]" />
                {formatPrayerTime12h(runningNafl.startTime, language)} – {formatPrayerTime12h(runningNafl.endTime, language)}
              </span>
              <span className="text-white/35">·</span>
              <span className="font-bold text-[#B9E2DD]">{displayRakat}</span>
            </div>
          </div>

          {!compact && onNavigate && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(15);
                onNavigate('prayer');
              }}
              className="px-2.5 py-1.5 rounded-xl bg-white text-[#083B40] hover:bg-[#E6F3F2] text-[11px] font-bold flex items-center gap-0.5 shrink-0 cursor-pointer transition-colors shadow-2xs"
            >
              <span>{language === 'bn' ? 'সময়সূচি' : 'Schedule'}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Virtue Drawer */}
      {isExpanded && (
        <div className="px-3.5 pb-3 pt-2 border-t border-white/15 bg-black/15 text-[11px] space-y-1">
          <div className="flex items-center gap-1.5 font-bold text-[#B9E2DD]">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{language === 'bn' ? 'গুরুত্ব ও ফজিলত:' : 'Virtue & Significance:'}</span>
          </div>
          <p className="leading-relaxed text-white/90">{displayVirtue}</p>
        </div>
      )}
    </div>
  );
};

export default NaflHeroCard;
