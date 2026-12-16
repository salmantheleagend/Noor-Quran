import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AppLanguage, ColorTheme } from '../types';
import { TRANSLATIONS } from '../utils/translations';
import {
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  Vibrate,
  Award,
  Plus,
  Check,
  TrendingUp,
  History,
  Edit3,
  Trash2,
} from 'lucide-react';
import { playTasbeehClick, triggerHaptic } from '../utils/audioPlayer';

export interface TasbeehPreset {
  id: string;
  nameBn: string;
  nameEn?: string;
  nameAr: string;
  meaningBn: string;
  meaningEn?: string;
  defaultTarget: number;
  category?: string;
  categoryLabel?: string;
  categoryLabelEn?: string;
  isCustom?: boolean;
}

export const DEFAULT_PRESETS: TasbeehPreset[] = [
  {
    id: 'istighfar',
    nameBn: 'আস্তাগফিরুল্লাহ',
    nameEn: 'Astaghfirullah',
    nameAr: 'أَسْتَغْفِرُ اللَّهَ',
    meaningBn: 'আমি আল্লাহর কাছে ক্ষমা প্রার্থনা করছি — গুনাহ মোচন ও রিজিক বৃদ্ধির শ্রেষ্ঠ আমল',
    meaningEn: 'I seek forgiveness from Allah — seeking pardon and blessings',
    defaultTarget: 100,
    category: 'istighfar',
    categoryLabel: 'ইস্তিগফার ও তওবা',
    categoryLabelEn: 'Istighfar & Repentance',
  },
  {
    id: 'subhanallah',
    nameBn: 'সুবহানাল্লাহ',
    nameEn: 'SubhanAllah',
    nameAr: 'سُبْحَانَ اللَّهِ',
    meaningBn: 'আল্লাহ অতি পবিত্র ও সকল ত্রুটি থেকে মুক্ত',
    meaningEn: 'Glory be to Allah, free from all imperfections',
    defaultTarget: 33,
    category: 'daily',
    categoryLabel: 'দৈনিক তাসবীহ',
    categoryLabelEn: 'Daily Tasbeeh',
  },
  {
    id: 'alhamdulillah',
    nameBn: 'আলহামদুলিল্লাহ',
    nameEn: 'Alhamdulillah',
    nameAr: 'الْحَمْدُ لِلَّهِ',
    meaningBn: 'সকল প্রশংসা এবং কৃতজ্ঞতা একমাত্র আল্লাহর জন্য',
    meaningEn: 'All praise and gratitude belong exclusively to Allah',
    defaultTarget: 33,
    category: 'daily',
    categoryLabel: 'দৈনিক তাসবীহ',
    categoryLabelEn: 'Daily Tasbeeh',
  },
  {
    id: 'allahuakbar',
    nameBn: 'আল্লাহু আকবার',
    nameEn: 'Allahu Akbar',
    nameAr: 'اللَّهُ أَكْبَرُ',
    meaningBn: 'আল্লাহ সর্বশ্রেষ্ঠ, সবচেয়ে মহান ও পরাক্রমশালী',
    meaningEn: 'Allah is the Greatest, most exalted and mighty',
    defaultTarget: 34,
    category: 'daily',
    categoryLabel: 'দৈনিক তাসবীহ',
    categoryLabelEn: 'Daily Tasbeeh',
  },
  {
    id: 'tahlil',
    nameBn: 'লা ইলাহা ইল্লাল্লাহ',
    nameEn: 'La Ilaha Illallah',
    nameAr: 'لَا إِلَٰهَ إِلَّا اللَّهُ',
    meaningBn: 'আল্লাহ ছাড়া কোনো সত্য উপাস্য নেই — সর্বোত্তম জিকির ও কালেমায়ে তাওহিদ',
    meaningEn: 'There is no god but Allah — the supreme phrase of monotheism',
    defaultTarget: 100,
    category: 'daily',
    categoryLabel: 'দৈনিক তাসবীহ',
    categoryLabelEn: 'Daily Tasbeeh',
  },
  {
    id: 'darood',
    nameBn: 'দুরুদ শরিফ (সাল্লাল্লাহু আলাইহি ওয়া সাল্লাম)',
    nameEn: 'Salawat (Sallallahu Alayhi Wasallam)',
    nameAr: 'صَلَّى اللّٰهُ عَلَيْهِ وَسَلَّمَ',
    meaningBn: 'আল্লাহ তাঁর প্রিয় রাসূল (সা.)-এর ওপর রহমত ও শান্তি বর্ষণ করুন',
    meaningEn: 'May Allah send peace and blessings upon His beloved Messenger',
    defaultTarget: 100,
    category: 'salawat',
    categoryLabel: 'দুরুদ ও সালাওয়াত',
    categoryLabelEn: 'Salawat & Blessings',
  },
  {
    id: 'hawqala',
    nameBn: 'লা হাওলা ওয়ালা কুওয়াতা...',
    nameEn: 'La Hawla Wa La Quwwata...',
    nameAr: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',
    meaningBn: 'আল্লাহর সাহায্য ছাড়া অনিষ্ট থেকে বাঁচার এবং সৎকাজ করার কোনো শক্তি নেই (জান্নাতের গুপ্তধন)',
    meaningEn: 'There is no power nor strength except with Allah (a treasure of Paradise)',
    defaultTarget: 100,
    category: 'daily',
    categoryLabel: 'দৈনিক তাসবীহ',
    categoryLabelEn: 'Daily Tasbeeh',
  },
  {
    id: 'hasbunallah',
    nameBn: 'হাসবুনাল্লাহু ওয়া নি\'মাল ওয়াকিল',
    nameEn: 'Hasbunallahu Wa Ni\'mal Wakeel',
    nameAr: 'حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ',
    meaningBn: 'আল্লাহই আমাদের জন্য যথেষ্ট এবং তিনি সর্বোত্তম অভিভাবক ও কার্যনির্বাহী',
    meaningEn: 'Sufficient for us is Allah, and He is the best Disposer of affairs',
    defaultTarget: 100,
    category: 'quranic',
    categoryLabel: 'কুরআনী দোয়া',
    categoryLabelEn: 'Quranic Supplications',
  },
  {
    id: 'tasbeeh_tamhid',
    nameBn: 'সুবহানাল্লাহি ওয়া বিহামদিহি...',
    nameEn: 'SubhanAllahi Wa Bihamdihi...',
    nameAr: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ سُبْحَانَ اللَّهِ الْعَظِيمِ',
    meaningBn: 'আল্লাহর প্রশংসাসহ পবিত্রতা ঘোষণা করছি, মহান আল্লাহর পবিত্রতা ঘোষণা করছি',
    meaningEn: 'Glory be to Allah and His praise, glory be to Allah the Almighty',
    defaultTarget: 100,
    category: 'daily',
    categoryLabel: 'দৈনিক তাসবীহ',
    categoryLabelEn: 'Daily Tasbeeh',
  },
  {
    id: 'yunus',
    nameBn: 'দোয়া ইউনুস (লা ইলাহা ইল্লা আনতা...)',
    nameEn: 'Dua of Yunus (La Ilaha Illa Anta...)',
    nameAr: 'لَا إِلَٰهَ إِلَّا أَنتَ سُبْحَانَكَ إِنِّي كُنتُ مِنَ الظَّالِمِينَ',
    meaningBn: 'আপনি ছাড়া কোনো উপাস্য নেই, আপনি পবিত্র; নিশ্চয়ই আমি অবিচারকারীদের অন্তর্ভুক্ত',
    meaningEn: 'There is no deity except You; exalted are You. Indeed, I have been of the wrongdoers',
    defaultTarget: 100,
    category: 'quranic',
    categoryLabel: 'কুরআনী দোয়া',
    categoryLabelEn: 'Quranic Supplications',
  },
];

// Helper to convert English digits to Bengali digits with commas
export const toBnNumber = (num: number): string => {
  const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  const formatted = num.toLocaleString('en-US');
  return formatted.replace(/[0-9]/g, (d) => bnDigits[parseInt(d, 10)]);
};

export const formatDhikrNumber = (num: number, lang: AppLanguage = 'bn'): string => {
  return lang === 'bn' ? toBnNumber(num) : num.toLocaleString('en-US');
};

interface TasbeehCounterProps {
  language: AppLanguage;
  activeTasbeehDhikr: string;
  onChangeDhikr: (dhikrId: string) => void;
  tasbeehCounts: Record<string, number>;
  tasbeehLifetimeCounts: Record<string, number>;
  onUpdateCount: (dhikrId: string, sessionCount: number, lifetimeDelta?: number) => void;
  onSetLifetimeCount?: (dhikrId: string, exactCount: number) => void;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  onToggleSound?: () => void;
  onToggleVibration?: () => void;
  colorTheme?: ColorTheme;
  customDhikrs?: TasbeehPreset[];
  onAddCustomDhikr?: (dhikr: TasbeehPreset) => void;
  onDeleteCustomDhikr?: (dhikrId: string) => void;
}

export const TasbeehCounter: React.FC<TasbeehCounterProps> = ({
  language,
  activeTasbeehDhikr,
  onChangeDhikr,
  tasbeehCounts,
  tasbeehLifetimeCounts,
  onUpdateCount,
  onSetLifetimeCount,
  soundEnabled,
  vibrationEnabled,
  onToggleSound,
  onToggleVibration,
  customDhikrs = [],
  onAddCustomDhikr,
  onDeleteCustomDhikr,
}) => {
  const t = TRANSLATIONS[language];
  const allPresets: TasbeehPreset[] = [...DEFAULT_PRESETS, ...customDhikrs];
  const currentPreset = allPresets.find((p) => p.id === activeTasbeehDhikr) || allPresets[0];

  const [activeView, setActiveView] = useState<'counter' | 'records'>('counter');
  const [selectedTarget, setSelectedTarget] = useState<number>(() => currentPreset.defaultTarget || 33);
  const [justCompletedRound, setJustCompletedRound] = useState<boolean>(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [confirmResetDhikr, setConfirmResetDhikr] = useState<TasbeehPreset | null>(null);
  const [manualAddModalDhikr, setManualAddModalDhikr] = useState<TasbeehPreset | null>(null);
  const [manualAddAmount, setManualAddAmount] = useState<string>('100');

  // Custom Dhikr creation state
  const [showAddCustomModal, setShowAddCustomModal] = useState(false);
  const [newDhikrAr, setNewDhikrAr] = useState('');
  const [newDhikrBn, setNewDhikrBn] = useState('');
  const [newDhikrMeaning, setNewDhikrMeaning] = useState('');
  const [newDhikrTarget, setNewDhikrTarget] = useState<number>(100);
  const [newDhikrCustomTargetInput, setNewDhikrCustomTargetInput] = useState<string>('');
  const [newDhikrCategory, setNewDhikrCategory] = useState<string>('custom');
  const [newDhikrCategoryLabel, setNewDhikrCategoryLabel] = useState<string>('কাস্টম তালিকা');
  const [newDhikrCustomCategoryLabel, setNewDhikrCustomCategoryLabel] = useState<string>('');

  // Category Filter for Dhikr List
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const sessionCount = tasbeehCounts[currentPreset.id] || 0;
  const lifetimeCount = tasbeehLifetimeCounts[currentPreset.id] || 0;

  // Keep target synced when switching presets
  useEffect(() => {
    setSelectedTarget(currentPreset.defaultTarget || 33);
    setJustCompletedRound(false);
  }, [currentPreset.id, currentPreset.defaultTarget]);

  // Tactile feedback, fixed-loop bead glide & per-tap drop state
  const [isTapped, setIsTapped] = useState(false);
  const [showCelebration, setShowCelebration] = useState(false);
  const [lastBeadDrop, setLastBeadDrop] = useState<{
    key: number;
    wasDivider: boolean;
    side: 'right' | 'left' | 'center';
    rightDropSeq: number;
    leftDropSeq: number;
  }>({
    key: 0,
    wasDivider: false,
    side: 'right',
    rightDropSeq: 0,
    leftDropSeq: 0,
  });
  const tapStartRef = useRef<{ x: number; y: number } | null>(null);
  const movedBeforeClickRef = useRef<boolean>(false);

  // Remaining & completed calculations for countdown-per-bead experience
  const safeTarget = Math.max(1, selectedTarget);
  const modInCycle = sessionCount % safeTarget;
  const completedInRound = justCompletedRound ? safeTarget : modInCycle;
  const remainingCount = justCompletedRound ? 0 : safeTarget - modInCycle;
  const cycleCount = Math.floor(sessionCount / safeTarget);
  const progressPercent = Math.min(100, (completedInRound / safeTarget) * 100);

  // Compute physical beads remaining on the 33-bead circular loop (33 -> 32 -> ... -> 0)
  const completedMod33 = completedInRound % 33;
  const beadsOnLoop =
    remainingCount === 0
      ? 0
      : completedInRound > 0 && completedMod33 === 0
      ? Math.min(33, remainingCount)
      : Math.min(remainingCount, 33 - completedMod33);

  // Pull one tasbeeh bead: physically drops 1 bead at the bottom pull gate & glides remaining beads forward
  const handlePullBead = () => {
    setIsTapped(true);
    setTimeout(() => setIsTapped(false), 150);

    const sidePulled: 'right' | 'left' | 'center' =
      beadsOnLoop <= 1 ? 'center' : beadsOnLoop % 2 === 1 ? 'right' : 'left';

    const nextSessionCount = sessionCount + 1;
    const isRoundDone = nextSessionCount % safeTarget === 0;
    const nextCompletedNumber = isRoundDone ? safeTarget : nextSessionCount % safeTarget;

    onUpdateCount(currentPreset.id, nextSessionCount, 1);
    setJustCompletedRound(isRoundDone);
    setLastBeadDrop((prev) => ({
      key: prev.key + 1,
      wasDivider: nextCompletedNumber % 11 === 0 || isRoundDone,
      side: sidePulled,
      rightDropSeq: sidePulled === 'right' ? prev.rightDropSeq + 1 : prev.rightDropSeq,
      leftDropSeq: sidePulled === 'left' ? prev.leftDropSeq + 1 : prev.leftDropSeq,
    }));

    if (isRoundDone) {
      setShowCelebration(true);
      setTimeout(() => setShowCelebration(false), 2400);
      if (vibrationEnabled) {
        triggerHaptic(80);
      }
    } else if (vibrationEnabled) {
      triggerHaptic(22);
    }

    if (soundEnabled) {
      playTasbeehClick();
    }
  };

  const handleCirclePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    movedBeforeClickRef.current = false;
    tapStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleCirclePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!tapStartRef.current) return;
    const dist = Math.hypot(
      e.clientX - tapStartRef.current.x,
      e.clientY - tapStartRef.current.y
    );
    movedBeforeClickRef.current = dist > 10;
    tapStartRef.current = null;
  };

  const handleCirclePointerCancel = () => {
    tapStartRef.current = null;
    movedBeforeClickRef.current = false;
  };

  const handleCircleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (e.detail !== 0 && movedBeforeClickRef.current) {
      movedBeforeClickRef.current = false;
      return;
    }
    movedBeforeClickRef.current = false;
    handlePullBead();
  };

  // Reset ONLY current session count, keeping lifetime record safe
  const handleConfirmResetSession = () => {
    triggerHaptic(25);
    onUpdateCount(currentPreset.id, 0, 0);
    setJustCompletedRound(false);
    setShowCelebration(false);
    setShowResetModal(false);
  };

  // Reset individual lifetime grand total for a dhikr
  const handleConfirmResetLifetime = (dhikrId: string) => {
    triggerHaptic(35);
    if (onSetLifetimeCount) {
      onSetLifetimeCount(dhikrId, 0);
    }
    onUpdateCount(dhikrId, 0, 0);
    setJustCompletedRound(false);
    setShowCelebration(false);
    setShowResetModal(false);
    setConfirmResetDhikr(null);
  };

  const handleDeleteCustom = (dhikrId: string) => {
    triggerHaptic(25);
    if (onDeleteCustomDhikr) {
      onDeleteCustomDhikr(dhikrId);
    }
  };

  const handleConfirmManualAdd = () => {
    if (!manualAddModalDhikr) return;
    const addVal = parseInt(manualAddAmount, 10);
    if (!isNaN(addVal) && addVal > 0) {
      triggerHaptic(25);
      const currentLife = tasbeehLifetimeCounts[manualAddModalDhikr.id] || 0;
      if (onSetLifetimeCount) {
        onSetLifetimeCount(manualAddModalDhikr.id, currentLife + addVal);
      } else {
        onUpdateCount(manualAddModalDhikr.id, sessionCount, addVal);
      }
    }
    setManualAddModalDhikr(null);
    setManualAddAmount('100');
  };

  const handleSaveCustomDhikr = () => {
    if (!newDhikrBn.trim()) return;

    let targetCount = newDhikrTarget;
    if (newDhikrCustomTargetInput.trim()) {
      const parsed = parseInt(newDhikrCustomTargetInput, 10);
      if (!isNaN(parsed) && parsed > 0) {
        targetCount = parsed;
      }
    }
    if (targetCount <= 0) targetCount = 100;

    let catLabel = newDhikrCategoryLabel;
    if (newDhikrCustomCategoryLabel.trim()) {
      catLabel = newDhikrCustomCategoryLabel.trim();
    }

    const customId = 'custom_' + Date.now();
    const newPreset: TasbeehPreset = {
      id: customId,
      nameBn: newDhikrBn.trim(),
      nameAr: newDhikrAr.trim() || 'ذِكْرُ اللّٰهِ',
      meaningBn: newDhikrMeaning.trim() || 'আল্লাহর পবিত্র স্মরণ ও নেক আমল',
      defaultTarget: targetCount,
      category: newDhikrCategory || 'custom',
      categoryLabel: catLabel,
      isCustom: true,
    };

    if (onAddCustomDhikr) {
      onAddCustomDhikr(newPreset);
    }
    onChangeDhikr(customId);
    setSelectedTarget(targetCount);
    setJustCompletedRound(false);
    setShowAddCustomModal(false);

    setNewDhikrAr('');
    setNewDhikrBn('');
    setNewDhikrMeaning('');
    setNewDhikrTarget(100);
    setNewDhikrCustomTargetInput('');
    setNewDhikrCategory('custom');
    setNewDhikrCategoryLabel('কাস্টম তালিকা');
    setNewDhikrCustomCategoryLabel('');
    triggerHaptic(25);
  };

  const totalAllLifetimeDhikrs = Object.values(tasbeehLifetimeCounts).reduce((a, b) => a + (b || 0), 0);

  const getMilestoneLabel = (count: number) => {
    if (count >= 20000) return language === 'bn' ? '২০k+ মুবারক' : '20k+ Mubarak';
    if (count >= 10000) return language === 'bn' ? '১০k+ মাইলফলক' : '10k+ Milestone';
    if (count >= 5000) return language === 'bn' ? '৫k+ মাইলফলক' : '5k+ Milestone';
    if (count >= 1000) return language === 'bn' ? '১k+ মাইলফলক' : '1k+ Milestone';
    if (count >= 100) return language === 'bn' ? 'শতক পূর্ণ' : 'Century Complete';
    return null;
  };

  // Fixed Circular Misbaha Geometry (Imam bead + tassel anchored permanently at 12 o'clock / -90deg)
  // Radius = 104 inside 320x320 SVG (center 160, 160). Beads queue from 6 o'clock upward and shrink 1-by-1 per tap.
  const ringCenter = 160;
  const ringRadius = 104;
  const beadStepDeg = 9.1; // ~16.5px arc step per bead along R=104

  // Split remaining beads smoothly along right arc & left arc anchored near 6 o'clock (+90deg)
  // When only 1 bead remains, center it cleanly at 6 o'clock (+90deg) right under the user's thumb.
  const rightCount = beadsOnLoop <= 1 ? 0 : Math.ceil(beadsOnLoop / 2);
  const leftCount = beadsOnLoop <= 1 ? 0 : Math.floor(beadsOnLoop / 2);
  const hasFinalCenterBead = beadsOnLoop === 1;

  const makeBeadAtAngle = (angleDeg: number, ordinal: number) => {
    const rad = (angleDeg * Math.PI) / 180;
    return {
      ordinal,
      angleDeg,
      cx: ringCenter + ringRadius * Math.cos(rad),
      cy: ringCenter + ringRadius * Math.sin(rad),
      isDivider: ordinal % 11 === 0,
    };
  };

  // Right queue: slot 0 sits at +77deg (right thumb gate), climbing upward clockwise-reverse toward Imam (-69deg)
  const rightQueueBeads = Array.from({ length: rightCount }, (_, idx) => {
    const angleDeg = 77 - idx * beadStepDeg;
    const ordinal = completedInRound + 1 + idx * 2;
    return makeBeadAtAngle(angleDeg, ordinal);
  });

  // Left queue: slot 0 sits at +103deg (left thumb gate), climbing upward clockwise toward Imam (-121deg)
  const leftQueueBeads = Array.from({ length: leftCount }, (_, idx) => {
    const angleDeg = 103 + idx * beadStepDeg;
    const ordinal = completedInRound + 2 + idx * 2;
    return makeBeadAtAngle(angleDeg, ordinal);
  });

  // Departing bead coordinate when pulled (animates smoothly downward & fades off the cord)
  const departedAngleDeg =
    lastBeadDrop.side === 'center' ? 90 : lastBeadDrop.side === 'left' ? 103 : 77;
  const departedBeadOrigin = makeBeadAtAngle(departedAngleDeg, completedInRound);

  // Outer round progress arc math around the cord (circumference of track r = 119)
  const progressTrackRadius = 119;
  const progressTrackCircumference = 2 * Math.PI * progressTrackRadius;
  const progressDashOffset =
    progressTrackCircumference - (progressPercent / 100) * progressTrackCircumference;

  const targetPresets = Array.from(new Set([currentPreset.defaultTarget, 33, 100, 1000])).sort(
    (a, b) => a - b
  );

  return (
    <div className="pb-28 pt-2 px-4 max-w-4xl mx-auto space-y-3.5 select-none text-[#123234] dark:text-[#F3FAF9]">
      {/* Top Header & Audio/Haptic Toggles */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-xl font-extrabold tracking-tight text-[#083B40] dark:text-white truncate">
              {t.tasbeehCounter}
            </h2>
            <p className="text-xs text-[#4A6B6D] dark:text-[#B9E2DD]/75">
              {language === 'bn'
                ? 'তাসবীহ দানা ও স্বয়ংক্রিয় আমল রেকর্ড'
                : 'Physical Tasbeeh Beads & Dhikr Record'}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onToggleSound && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(15);
                  onToggleSound();
                }}
                aria-label={soundEnabled ? 'Mute tasbeeh sound' : 'Unmute tasbeeh sound'}
                className={`min-w-[44px] min-h-[44px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                  soundEnabled
                    ? 'bg-[#F3FAF9] dark:bg-[#0C454B] border-[#0F5F62] text-[#0F5F62] dark:text-[#B9E2DD]'
                    : 'bg-white dark:bg-[#083B40] border-[#D7E9E7] dark:border-[#13545A] text-slate-400'
                }`}
                title={
                  soundEnabled
                    ? language === 'bn'
                      ? 'শব্দ চালু'
                      : 'Sound On'
                    : language === 'bn'
                    ? 'শব্দ বন্ধ'
                    : 'Sound Off'
                }
              >
                {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
            )}

            {onToggleVibration && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(15);
                  onToggleVibration();
                }}
                aria-label={vibrationEnabled ? 'Disable vibration' : 'Enable vibration'}
                className={`min-w-[44px] min-h-[44px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                  vibrationEnabled
                    ? 'bg-[#F3FAF9] dark:bg-[#0C454B] border-[#0F5F62] text-[#0F5F62] dark:text-[#B9E2DD]'
                    : 'bg-white dark:bg-[#083B40] border-[#D7E9E7] dark:border-[#13545A] text-slate-400'
                }`}
                title={
                  vibrationEnabled
                    ? language === 'bn'
                      ? 'ভাইব্রেশন চালু'
                      : 'Vibration On'
                    : language === 'bn'
                    ? 'ভাইব্রেশন বন্ধ'
                    : 'Vibration Off'
                }
              >
                <Vibrate className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Two Mode Tabs: Counter vs Lifetime Record Book */}
        <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(15);
              setActiveView('counter');
            }}
            className={`min-h-[44px] px-3 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
              activeView === 'counter'
                ? 'bg-[#0F5F62] text-white shadow-xs'
                : 'text-[#123234] dark:text-[#B9E2DD] hover:bg-white/60 dark:hover:bg-[#0C454B]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{language === 'bn' ? 'তাসবীহ কাউন্টার' : 'Tasbeeh Beads'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(15);
              setActiveView('records');
            }}
            className={`min-h-[44px] px-3 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
              activeView === 'records'
                ? 'bg-[#0F5F62] text-white shadow-xs'
                : 'text-[#123234] dark:text-[#B9E2DD] hover:bg-white/60 dark:hover:bg-[#0C454B]'
            }`}
          >
            <History className="w-3.5 h-3.5 shrink-0" />
            <span>
              {language === 'bn'
                ? `আমল খাতা (${formatDhikrNumber(allPresets.length, language)})`
                : `Records (${allPresets.length})`}
            </span>
          </button>
        </div>
      </div>

      {/* =========================================================================
          VIEW 1: STREAMLINED CIRCULAR MISBAHA EXPERIENCE (MOBILE + DESKTOP)
          ========================================================================= */}
      {activeView === 'counter' && (
        <div className="space-y-3.5">
          {/* TOP CONTROLS: Compact Dhikr Strip & Active Zikir Text */}
          <div className="space-y-3 min-w-0">
            {/* Compact Preset Dhikr Bar */}
            <div className="space-y-2 min-w-0">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar text-[11px] flex-1 min-w-0">
                  {[
                    { id: 'all', label: language === 'bn' ? 'সব' : 'All' },
                    { id: 'daily', label: language === 'bn' ? 'দৈনিক' : 'Daily' },
                    { id: 'istighfar', label: language === 'bn' ? 'ইস্তিগফার' : 'Istighfar' },
                    { id: 'salawat', label: language === 'bn' ? 'দুরুদ' : 'Salawat' },
                    { id: 'quranic', label: language === 'bn' ? 'কুরআনী' : 'Quranic' },
                    { id: 'custom', label: language === 'bn' ? 'কাস্টম' : 'Custom' },
                  ].map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setCategoryFilter(cat.id);
                      }}
                      className={`px-2.5 py-1.5 rounded-lg shrink-0 font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        categoryFilter === cat.id
                          ? 'bg-[#083B40] dark:bg-[#0F5F62] text-white'
                          : 'bg-[#F3FAF9] dark:bg-[#083B40] text-[#4A6B6D] dark:text-[#B9E2DD]/80 border border-[#D7E9E7] dark:border-[#13545A]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowAddCustomModal(true)}
                  className="min-h-[34px] px-2.5 rounded-lg text-[11px] text-[#0F5F62] dark:text-[#B9E2DD] font-bold hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] flex items-center gap-1 cursor-pointer transition-colors shrink-0 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{language === 'bn' ? 'নতুন' : 'New'}</span>
                </button>
              </div>

              {/* Single-Line Scrollable Dhikr Selector Chips */}
              <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar min-w-0">
                {allPresets
                  .filter((p) => {
                    if (categoryFilter === 'all') return true;
                    if (categoryFilter === 'custom')
                      return p.isCustom || p.id.startsWith('custom_') || p.category === 'custom';
                    return p.category === categoryFilter;
                  })
                  .map((preset) => {
                    const isSelected = preset.id === currentPreset.id;
                    const displayName =
                      language === 'bn' ? preset.nameBn : preset.nameEn || preset.nameBn;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic(15);
                          onChangeDhikr(preset.id);
                          setSelectedTarget(preset.defaultTarget || 33);
                          setJustCompletedRound(false);
                        }}
                        className={`px-3 py-2 rounded-xl border text-left shrink-0 transition-all cursor-pointer flex items-center gap-2 ${
                          isSelected
                            ? 'bg-[#0F5F62] text-white border-[#083B40] shadow-xs'
                            : 'bg-white dark:bg-[#0C454B] border-[#D7E9E7] dark:border-[#13545A] text-[#123234] dark:text-white hover:border-[#0F5F62]/60'
                        }`}
                      >
                        <span className="font-bold whitespace-nowrap text-xs">{displayName}</span>
                        <span
                          className={`text-[10px] font-mono tabular-nums whitespace-nowrap ${
                            isSelected ? 'text-[#B9E2DD]' : 'text-[#4A6B6D] dark:text-[#9AB2B0]'
                          }`}
                        >
                          {language === 'bn' ? toBnNumber(preset.defaultTarget) : preset.defaultTarget}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Clean Active Dhikr Typography Banner */}
            <div className="px-4 py-3.5 rounded-2xl bg-white dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] shadow-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#4A6B6D] dark:text-[#9AB2B0]">
                <span className="font-semibold text-[#0F5F62] dark:text-[#B9E2DD] truncate">
                  {language === 'bn'
                    ? currentPreset.categoryLabel || 'নির্বাচিত জিকির'
                    : currentPreset.categoryLabelEn || currentPreset.categoryLabel || 'Selected Dhikr'}
                </span>
                <span className="font-mono tabular-nums shrink-0">
                  {language === 'bn'
                    ? `আজীবন: ${formatDhikrNumber(lifetimeCount, language)} বার`
                    : `All-time: ${lifetimeCount.toLocaleString()}`}
                </span>
              </div>

              <div className="text-center space-y-1">
                <h3
                  className="font-arabic text-2xl sm:text-3xl font-bold leading-snug text-[#083B40] dark:text-[#F3FAF9]"
                  dir="rtl"
                >
                  {currentPreset.nameAr}
                </h3>
                <p className="text-xs sm:text-sm font-bold text-[#123234] dark:text-white">
                  {language === 'bn'
                    ? currentPreset.nameBn
                    : currentPreset.nameEn || currentPreset.nameBn}
                </p>
                <p className="text-[11px] text-[#4A6B6D] dark:text-[#9AB2B0] max-w-md mx-auto leading-relaxed line-clamp-2">
                  {language === 'bn'
                    ? currentPreset.meaningBn
                    : currentPreset.meaningEn || currentPreset.meaningBn}
                </p>
              </div>
            </div>

          </div>

          {/* HERO STAGE: AUTHENTIC 3D CIRCULAR MISBAHA RING */}
          <div className="space-y-3 min-w-0">
            <div
              className={`rounded-3xl border shadow-md overflow-hidden transition-colors duration-200 ${
                showCelebration
                  ? 'bg-linear-to-br from-[#083B40] via-[#0F5F62] to-[#062C31] text-white border-[#B9E2DD]'
                  : 'bg-linear-to-b from-[#F5FCFB] via-white to-[#EAF6F4] dark:from-[#062629] dark:via-[#083B40] dark:to-[#041D20] border-[#CBE5E2] dark:border-[#13545A]'
              }`}
            >
              {/* Unboxed Cycle Header */}
              <div className="px-4 pt-3.5 pb-1 flex items-center justify-between text-[11px]">
                <span
                  className={`font-bold ${
                    showCelebration ? 'text-[#B9E2DD]' : 'text-[#0F5F62] dark:text-[#B9E2DD]'
                  }`}
                >
                  {justCompletedRound
                    ? language === 'bn'
                      ? 'মাশাআল্লাহ! এই চক্র সম্পন্ন'
                      : 'Round Complete'
                    : language === 'bn'
                    ? 'বৃত্তাকার তাসবীহ'
                    : 'Circular Tasbeeh'}
                </span>
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    showCelebration ? 'text-white/85' : 'text-[#4A6B6D] dark:text-[#9AB2B0]'
                  }`}
                >
                  {language === 'bn'
                    ? `চক্র ${toBnNumber(cycleCount)} · লক্ষ্য ${toBnNumber(safeTarget)}`
                    : `Cycle ${cycleCount} · Target ${safeTarget}`}
                </span>
              </div>

              {/* Non-clickable Stage Wrapper; only the circular Tasbeeh itself responds to taps/clicks */}
              <div className="w-full flex items-center justify-center px-3 py-1.5">
                <button
                  type="button"
                  onClick={handleCircleClick}
                  onPointerDown={handleCirclePointerDown}
                  onPointerUp={handleCirclePointerUp}
                  onPointerCancel={handleCirclePointerCancel}
                  aria-label={
                    language === 'bn'
                      ? `তাসবীহ বৃত্তে ক্লিক করে দানা কমান — বাকি ${toBnNumber(remainingCount)}টি`
                      : `Click tasbeeh circle to count — ${remainingCount} remaining`
                  }
                  className="group relative w-full max-w-[300px] sm:max-w-[314px] aspect-square rounded-full flex items-center justify-center cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5F62]"
                >
                  {/* Soft Radial Velvet Chamber Backdrop */}
                  <div
                    className="absolute inset-4 rounded-full pointer-events-none opacity-65 dark:opacity-55"
                    style={{
                      background:
                        'radial-gradient(circle at center, rgba(15, 95, 98, 0.09) 0%, rgba(185, 226, 221, 0.14) 55%, transparent 74%)',
                    }}
                  />

                  <svg
                    viewBox="0 0 320 320"
                    className="w-full h-full overflow-visible relative z-10 pointer-events-none"
                    aria-hidden="true"
                  >
                    <defs>
                      {/* 3D Mother-of-Pearl Spherical Bead */}
                      <radialGradient id="circlePearlBead" cx="32%" cy="26%" r="74%" fx="28%" fy="22%">
                        <stop offset="0%" stopColor="#FFFFFF" />
                        <stop offset="22%" stopColor="#F5FCFB" />
                        <stop offset="56%" stopColor="#B8E0DC" />
                        <stop offset="84%" stopColor="#62A5A1" />
                        <stop offset="100%" stopColor="#265B5E" />
                      </radialGradient>

                      {/* 3D Deep Teal Agate Landmark Bead (11th, 22nd, 33rd) */}
                      <radialGradient id="circleTealAgateBead" cx="32%" cy="26%" r="74%" fx="26%" fy="22%">
                        <stop offset="0%" stopColor="#DCF5F2" />
                        <stop offset="22%" stopColor="#279296" />
                        <stop offset="62%" stopColor="#0E595C" />
                        <stop offset="88%" stopColor="#052E32" />
                        <stop offset="100%" stopColor="#021719" />
                      </radialGradient>

                      {/* Carved Imam Bead Luster */}
                      <linearGradient id="circleImamGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#031E21" />
                        <stop offset="28%" stopColor="#0F5F62" />
                        <stop offset="50%" stopColor="#D7F3F0" />
                        <stop offset="70%" stopColor="#126E72" />
                        <stop offset="100%" stopColor="#031D20" />
                      </linearGradient>

                      {/* Metallic Pearl Spacer Collar */}
                      <linearGradient id="circleCollarGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#5D9E9A" />
                        <stop offset="48%" stopColor="#FFFFFF" />
                        <stop offset="78%" stopColor="#B9E2DD" />
                        <stop offset="100%" stopColor="#3B797B" />
                      </linearGradient>

                      {/* Subtle Soft Drop Shadow Under Beads */}
                      <filter id="circleBeadDropShadow" x="-30%" y="-30%" width="160%" height="160%">
                        <feDropShadow dx="0" dy="2.2" stdDeviation="1.8" floodColor="#042225" floodOpacity="0.28" />
                      </filter>
                    </defs>

                    {/* 1. Outer Subtle Round Progress Arc Track */}
                    <circle
                      cx={ringCenter}
                      cy={ringCenter}
                      r={progressTrackRadius}
                      fill="none"
                      stroke="currentColor"
                      strokeOpacity="0.09"
                      strokeWidth="2.5"
                      className={showCelebration ? 'text-white' : 'text-[#0F5F62] dark:text-[#B9E2DD]'}
                    />
                    <circle
                      cx={ringCenter}
                      cy={ringCenter}
                      r={progressTrackRadius}
                      fill="none"
                      strokeOpacity={showCelebration ? 0.9 : 0.72}
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray={progressTrackCircumference}
                      strokeDashoffset={progressDashOffset}
                      transform={`rotate(-90 ${ringCenter} ${ringCenter})`}
                      className={showCelebration ? 'stroke-white' : 'stroke-[#0F5F62] dark:stroke-[#B9E2DD]'}
                      style={{ transition: 'stroke-dashoffset 240ms cubic-bezier(0.16, 1, 0.3, 1)' }}
                    />

                    {/* 2. Bottom Thumb Active Gate Cradle (6 o'clock focal highlight) */}
                    <path
                      d="M 134,262 A 104,104 0 0 0 186,262"
                      fill="none"
                      strokeWidth="6"
                      strokeLinecap="round"
                      className={showCelebration ? 'stroke-white' : 'stroke-[#0F5F62] dark:stroke-[#B9E2DD]'}
                      opacity={isTapped ? 0.38 : 0.18}
                    />
                    {/* Luminous Thumb Contact Pulse on Every Bead Advance */}
                    {lastBeadDrop.key > 0 && (
                      <motion.circle
                        key={`thumb-ripple-${lastBeadDrop.key}`}
                        cx={160}
                        cy={264}
                        initial={{ r: 8, opacity: 0.72 }}
                        animate={{ r: 24, opacity: 0 }}
                        transition={{ duration: 0.38, ease: 'easeOut' }}
                        fill="none"
                        stroke={lastBeadDrop.wasDivider ? '#0F5F62' : '#7EC8C2'}
                        strokeWidth="1.8"
                      />
                    )}

                    {/* 3. FIXED BRAIDED SILK CIRCULAR CORD (Never Spins) */}
                    <circle
                      cx={ringCenter}
                      cy={ringCenter}
                      r={ringRadius}
                      fill="none"
                      stroke="#042225"
                      strokeWidth="3.6"
                      opacity="0.2"
                    />
                    <circle
                      cx={ringCenter}
                      cy={ringCenter}
                      r={ringRadius}
                      fill="none"
                      stroke="#0F5F62"
                      strokeWidth="2.4"
                    />
                    <circle
                      cx={ringCenter}
                      cy={ringCenter}
                      r={ringRadius}
                      fill="none"
                      stroke="#B9E2DD"
                      strokeWidth="1.1"
                      strokeDasharray="2.5 2.5"
                      opacity="0.72"
                    />

                    {/* 4. FIXED CARVED IMAM BEAD & FLOWING SILK TASSEL ANCHORED AT 12 O'CLOCK */}
                    <g filter="url(#circleBeadDropShadow)">
                      {/* Lower Spacer Collar joining loop */}
                      <ellipse cx="160" cy="60" rx="4.5" ry="1.6" fill="url(#circleCollarGrad)" />
                      {/* Sculpted Hourglass Imam Bead */}
                      <path
                        d="M155,58.5 C151.5,53 151.5,43.5 155.5,38.5 L164.5,38.5 C168.5,43.5 168.5,53 165,58.5 Z"
                        fill="url(#circleImamGrad)"
                        stroke="#063135"
                        strokeWidth="0.75"
                      />
                      <ellipse cx="160" cy="48.5" rx="6.5" ry="1.5" fill="url(#circleCollarGrad)" />
                      <ellipse cx="160" cy="37" rx="4.6" ry="1.5" fill="url(#circleCollarGrad)" />

                      {/* Silk Tassel — stays anchored at 12 o'clock with gentle physics sway on cord pull */}
                      <motion.g
                        key={`fixed-tassel-${lastBeadDrop.key}`}
                        initial={lastBeadDrop.key > 0 ? { rotate: -3.2 } : false}
                        animate={{ rotate: 0 }}
                        transition={{ type: 'spring', stiffness: 250, damping: 14 }}
                        style={{ transformOrigin: '160px 34px' }}
                      >
                        <rect
                          x="154"
                          y="31"
                          width="12"
                          height="4.6"
                          rx="2.2"
                          fill="url(#circleImamGrad)"
                          stroke="#9ED0CB"
                          strokeWidth="0.6"
                        />
                        {/* 11 Fanning Silk Strands */}
                        <path
                          d="M155,31 Q148,20 144,11 M156.2,31 Q151,20 148,9.5 M157.4,31 Q154,20 152,8.8 M158.6,31 Q157,20 156,8.2 M160,31 L160,7.8 M161.4,31 Q163,20 164,8.2 M162.6,31 Q166,20 168,8.8 M163.8,31 Q169,20 172,9.5 M165,31 Q172,20 176,11"
                          fill="none"
                          stroke="#0A4B4E"
                          strokeWidth="1.2"
                          strokeLinecap="round"
                          opacity="0.85"
                        />
                        <path
                          d="M156.2,31 Q151.5,21 147,12 M158.4,31 Q156,21 154.5,10 M160,31 L160,9 M161.6,31 Q164,21 165.5,10 M163.8,31 Q168.5,21 173,12"
                          fill="none"
                          stroke="#CFECE9"
                          strokeWidth="0.85"
                          strokeLinecap="round"
                          opacity="0.92"
                        />
                      </motion.g>
                    </g>

                    {/* 5. RIGHT-SIDE REMAINING BEAD QUEUE (Glides smoothly down curved cord on right pull) */}
                    <motion.g
                      key={`right-arc-${lastBeadDrop.rightDropSeq}`}
                      initial={
                        lastBeadDrop.rightDropSeq > 0 && lastBeadDrop.side === 'right'
                          ? { rotate: -beadStepDeg }
                          : false
                      }
                      animate={{ rotate: 0 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 26, mass: 0.6 }}
                      style={{ transformOrigin: `${ringCenter}px ${ringCenter}px` }}
                    >
                      {rightQueueBeads.map((bead) => {
                        const r = bead.isDivider ? 9.4 : 8.5;
                        return (
                          <g key={`r-${bead.ordinal}`} filter="url(#circleBeadDropShadow)">
                            {bead.isDivider && (
                              <circle
                                cx={bead.cx}
                                cy={bead.cy}
                                r={r + 1.8}
                                fill="none"
                                stroke="url(#circleCollarGrad)"
                                strokeWidth="1.3"
                                opacity="0.85"
                              />
                            )}
                            <circle
                              cx={bead.cx}
                              cy={bead.cy}
                              r={r}
                              fill={bead.isDivider ? 'url(#circleTealAgateBead)' : 'url(#circlePearlBead)'}
                              stroke={bead.isDivider ? '#063135' : '#6DA9A4'}
                              strokeWidth="0.6"
                            />
                            <ellipse
                              cx={bead.cx - r * 0.34}
                              cy={bead.cy - r * 0.34}
                              rx={r * 0.32}
                              ry={r * 0.18}
                              transform={`rotate(-30 ${bead.cx - r * 0.34} ${bead.cy - r * 0.34})`}
                              fill="#FFFFFF"
                              opacity={bead.isDivider ? 0.58 : 0.92}
                            />
                          </g>
                        );
                      })}
                    </motion.g>

                    {/* 6. LEFT-SIDE REMAINING BEAD QUEUE (Glides smoothly down curved cord on left pull) */}
                    <motion.g
                      key={`left-arc-${lastBeadDrop.leftDropSeq}`}
                      initial={
                        lastBeadDrop.leftDropSeq > 0 && lastBeadDrop.side === 'left'
                          ? { rotate: beadStepDeg }
                          : false
                      }
                      animate={{ rotate: 0 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 26, mass: 0.6 }}
                      style={{ transformOrigin: `${ringCenter}px ${ringCenter}px` }}
                    >
                      {leftQueueBeads.map((bead) => {
                        const r = bead.isDivider ? 9.4 : 8.5;
                        return (
                          <g key={`l-${bead.ordinal}`} filter="url(#circleBeadDropShadow)">
                            {bead.isDivider && (
                              <circle
                                cx={bead.cx}
                                cy={bead.cy}
                                r={r + 1.8}
                                fill="none"
                                stroke="url(#circleCollarGrad)"
                                strokeWidth="1.3"
                                opacity="0.85"
                              />
                            )}
                            <circle
                              cx={bead.cx}
                              cy={bead.cy}
                              r={r}
                              fill={bead.isDivider ? 'url(#circleTealAgateBead)' : 'url(#circlePearlBead)'}
                              stroke={bead.isDivider ? '#063135' : '#6DA9A4'}
                              strokeWidth="0.6"
                            />
                            <ellipse
                              cx={bead.cx - r * 0.34}
                              cy={bead.cy - r * 0.34}
                              rx={r * 0.32}
                              ry={r * 0.18}
                              transform={`rotate(-30 ${bead.cx - r * 0.34} ${bead.cy - r * 0.34})`}
                              fill="#FFFFFF"
                              opacity={bead.isDivider ? 0.58 : 0.92}
                            />
                          </g>
                        );
                      })}
                    </motion.g>

                    {/* 7. FINAL SINGLE BEAD RESTING DEAD-CENTER AT 6 O'CLOCK WHEN 1 BEAD REMAINS */}
                    {hasFinalCenterBead && (
                      <motion.g
                        initial={{ scale: 0.9, opacity: 0.8 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                        filter="url(#circleBeadDropShadow)"
                      >
                        <circle
                          cx={160}
                          cy={264}
                          r={14}
                          fill="none"
                          className="stroke-[#0F5F62] dark:stroke-[#B9E2DD]"
                          strokeWidth="1.2"
                          opacity="0.45"
                        />
                        <circle
                          cx={160}
                          cy={264}
                          r={9.5}
                          fill={
                            (completedInRound + 1) % 11 === 0
                              ? 'url(#circleTealAgateBead)'
                              : 'url(#circlePearlBead)'
                          }
                          stroke="#6DA9A4"
                          strokeWidth="0.7"
                        />
                        <ellipse
                          cx={156.6}
                          cy={260.4}
                          rx={3.2}
                          ry={1.8}
                          transform="rotate(-30 156.6 260.4)"
                          fill="#FFFFFF"
                          opacity="0.94"
                        />
                      </motion.g>
                    )}

                    {/* 8. PULLED BEAD DROP ANIMATION (Visibly slides downward off loop & vanishes) */}
                    {lastBeadDrop.key > 0 && (
                      <motion.g
                        key={`depart-${lastBeadDrop.key}`}
                        initial={{ opacity: 0.98, y: 0, scale: 1.06 }}
                        animate={{ opacity: 0, y: 26, scale: 0.55 }}
                        transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                        style={{
                          transformOrigin: `${departedBeadOrigin.cx}px ${departedBeadOrigin.cy}px`,
                        }}
                      >
                        <circle
                          cx={departedBeadOrigin.cx}
                          cy={departedBeadOrigin.cy}
                          r={lastBeadDrop.wasDivider ? 9.4 : 8.5}
                          fill={
                            lastBeadDrop.wasDivider
                              ? 'url(#circleTealAgateBead)'
                              : 'url(#circlePearlBead)'
                          }
                          stroke={lastBeadDrop.wasDivider ? '#063135' : '#6DA9A4'}
                          strokeWidth="0.6"
                        />
                        <ellipse
                          cx={departedBeadOrigin.cx - 2.9}
                          cy={departedBeadOrigin.cy - 2.9}
                          rx={2.7}
                          ry={1.5}
                          transform={`rotate(-30 ${departedBeadOrigin.cx - 2.9} ${departedBeadOrigin.cy - 2.9})`}
                          fill="#FFFFFF"
                          opacity="0.9"
                        />
                      </motion.g>
                    )}

                    {/* Subtle Bottom Thumb Gesture Indicator Outside Bead Ring */}
                    <g opacity={isTapped ? 0.9 : 0.55}>
                      <path
                        d="M 149,282 Q 160,287 171,282"
                        fill="none"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        className={showCelebration ? 'stroke-white' : 'stroke-[#0F5F62] dark:stroke-[#B9E2DD]'}
                      />
                    </g>
                  </svg>

                  {/* CENTER HUB INSIDE THE CIRCULAR TASBEEH RING: Remaining Countdown & Prompt */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-12">
                    <span
                      className={`text-[10.5px] font-bold tracking-wide mb-0.5 ${
                        showCelebration ? 'text-[#B9E2DD]' : 'text-[#4A6B6D] dark:text-[#9AB2B0]'
                      }`}
                    >
                      {justCompletedRound
                        ? language === 'bn'
                          ? 'সম্পন্ন!'
                          : 'Done!'
                        : language === 'bn'
                        ? 'বাকি দানা'
                        : 'Remaining'}
                    </span>

                    <motion.div
                      key={remainingCount}
                      initial={{ scale: 0.92, opacity: 0.7 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                      className={`text-5xl xs:text-[54px] font-black font-mono tabular-nums tracking-tight leading-none ${
                        showCelebration ? 'text-white' : 'text-[#083B40] dark:text-white'
                      }`}
                    >
                      {formatDhikrNumber(remainingCount, language)}
                    </motion.div>

                    <span
                      className={`text-[11px] font-semibold font-mono tabular-nums mt-1.5 ${
                        showCelebration ? 'text-[#B9E2DD]' : 'text-[#0F5F62] dark:text-[#B9E2DD]'
                      }`}
                    >
                      {justCompletedRound
                        ? language === 'bn'
                          ? 'আবার স্পর্শ করুন'
                          : 'Tap for next cycle'
                        : language === 'bn'
                        ? `পঠিত ${toBnNumber(completedInRound)} / ${toBnNumber(safeTarget)}`
                        : `${completedInRound} / ${safeTarget} recited`}
                    </span>

                    <span
                      className={`mt-2 text-[10px] font-medium ${
                        showCelebration ? 'text-white/80' : 'text-[#4A6B6D]/85 dark:text-[#9AB2B0]'
                      }`}
                    >
                      {language === 'bn' ? 'বৃত্তে স্পর্শ করে দানা কমান' : 'Tap circle to count'}
                    </span>
                  </div>
                </button>
              </div>

              {/* Thumb-Zone Ergonomic Controls Dock: Target Selector + Reset */}
              <div className="px-4 py-2.5 border-t border-[#CBE5E2]/80 dark:border-[#13545A] flex items-center justify-between gap-2 bg-white/60 dark:bg-[#041D20]/60">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] text-[#4A6B6D] dark:text-[#9AB2B0] font-medium mr-0.5">
                    {language === 'bn' ? 'দানা:' : 'Target:'}
                  </span>
                  {targetPresets.slice(0, 4).map((tVal) => (
                    <button
                      key={tVal}
                      type="button"
                      onClick={() => {
                        triggerHaptic(15);
                        setSelectedTarget(tVal);
                        setJustCompletedRound(false);
                      }}
                      className={`min-h-[34px] px-2.5 py-1 rounded-xl font-bold font-mono text-[11px] tabular-nums transition-colors cursor-pointer ${
                        selectedTarget === tVal
                          ? 'bg-[#0F5F62] text-white'
                          : 'bg-[#F3FAF9] dark:bg-[#083B40] text-[#123234] dark:text-[#B9E2DD] border border-[#D7E9E7] dark:border-[#13545A]'
                      }`}
                    >
                      {language === 'bn' ? toBnNumber(tVal) : tVal}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowResetModal(true)}
                  className="min-h-[36px] px-2.5 py-1 rounded-xl text-[11px] text-[#0F5F62] dark:text-[#B9E2DD] hover:bg-[#F3FAF9] dark:hover:bg-[#083B40] font-bold flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                  title={language === 'bn' ? 'সেশন রিসেট' : 'Reset Session'}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{language === 'bn' ? 'রিসেট' : 'Reset'}</span>
                </button>
              </div>
            </div>

            {/* Lifetime Record Summary Card */}
            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] shadow-xs flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] text-[#0F5F62] dark:text-[#B9E2DD] border border-[#D7E9E7] dark:border-[#13545A] flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="font-bold text-[#123234] dark:text-white block truncate">
                    {language === 'bn'
                      ? `${currentPreset.nameBn}-এর আজীবন রেকর্ড`
                      : `${currentPreset.nameEn || currentPreset.nameBn} Lifetime Record`}
                  </span>
                  <span className="text-[11px] text-[#4A6B6D] dark:text-[#9AB2B0] block truncate">
                    {language === 'bn'
                      ? 'প্রতিটি দানা টানায় স্বয়ংক্রিয় যোগ হয়'
                      : 'Saved automatically with every bead'}
                  </span>
                </div>
              </div>

              <div className="text-right shrink-0">
                <span className="font-mono font-black text-sm tabular-nums text-[#0F5F62] dark:text-[#B9E2DD] block">
                  {formatDhikrNumber(lifetimeCount, language)} {language === 'bn' ? 'বার' : ''}
                </span>
                <button
                  type="button"
                  onClick={() => setManualAddModalDhikr(currentPreset)}
                  className="text-[11px] text-[#0F5F62] dark:text-[#B9E2DD] font-semibold hover:underline cursor-pointer"
                >
                  {language === 'bn' ? 'হাতে যোগ করুন' : 'Manual Add'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          VIEW 2: LIFETIME DHIKR RECORD BOOK ("আমল রেকর্ড খাতা")
          ========================================================================= */}
      {activeView === 'records' && (
        <div className="space-y-4">
          {/* Lifetime Summary Hero Banner */}
          <div className="p-4 sm:p-5 rounded-3xl bg-linear-to-br from-[#083B40] via-[#0A444A] to-[#042629] text-white shadow-md space-y-2 border border-[#13545A]">
            <div className="flex items-center justify-between text-xs text-[#B9E2DD] font-semibold">
              <span className="flex items-center gap-1.5">
                <Award className="w-4 h-4" />
                <span>{language === 'bn' ? 'সর্বমোট জিকির আমল খাতা' : 'Cumulative Dhikr Record Book'}</span>
              </span>
              <span className="text-[11px] text-[#B9E2DD]/85">
                {language === 'bn' ? 'স্থায়ী সংরক্ষণ' : 'Permanent Record'}
              </span>
            </div>

            <div className="flex items-baseline justify-between gap-2 pt-1">
              <div>
                <p className="text-2xl sm:text-3xl font-extrabold font-mono text-white tracking-tight tabular-nums">
                  {formatDhikrNumber(totalAllLifetimeDhikrs, language)}{' '}
                  <span className="text-xs font-normal text-[#B9E2DD]">
                    {language === 'bn' ? 'বার' : 'times'}
                  </span>
                </p>
                <p className="text-[11px] text-white/75 mt-0.5">
                  {language === 'bn'
                    ? 'সকল জিকির মিলিয়ে আজীবন পঠিত সর্বমোট সংখ্যা'
                    : 'Combined total recitations across all dhikrs'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowAddCustomModal(true)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#B9E2DD] hover:bg-white text-[#083B40] text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{language === 'bn' ? 'নতুন জিকির' : 'New Dhikr'}</span>
              </button>
            </div>
          </div>

          {/* Individual Dhikr Records */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-bold text-[#083B40] dark:text-white">
                {language === 'bn' ? 'জিকিরভিত্তিক সর্বমোট হিসাব' : 'Individual Dhikr Totals'}
              </h3>
              <span className="text-[11px] text-[#4A6B6D] dark:text-[#B9E2DD]/75">
                {language === 'bn' ? 'ট্যাপ করে পাঠ শুরু করুন' : 'Tap to begin'}
              </span>
            </div>

            {allPresets.map((preset) => {
              const count = tasbeehLifetimeCounts[preset.id] || 0;
              const isCurrent = preset.id === currentPreset.id;
              const milestone = getMilestoneLabel(count);
              const displayName = language === 'bn' ? preset.nameBn : preset.nameEn || preset.nameBn;
              const displayMeaning =
                language === 'bn' ? preset.meaningBn : preset.meaningEn || preset.meaningBn;

              return (
                <div
                  key={preset.id}
                  className={`p-3.5 rounded-2xl border transition-all ${
                    isCurrent
                      ? 'bg-white dark:bg-[#0C454B] border-[#0F5F62] shadow-xs'
                      : 'bg-white dark:bg-[#0C454B]/70 border-[#D7E9E7] dark:border-[#13545A]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-[#123234] dark:text-white text-sm">
                          {displayName}
                        </span>
                        {(milestone || isCurrent) && (
                          <span className="text-[11px] font-semibold text-[#0F5F62] dark:text-[#B9E2DD]">
                            {isCurrent ? (language === 'bn' ? '· সক্রিয়' : '· Active') : ''}
                            {milestone ? ` · ${milestone}` : ''}
                          </span>
                        )}
                      </div>

                      <p className="font-arabic text-sm text-[#0F5F62] dark:text-[#B9E2DD] mt-0.5" dir="rtl">
                        {preset.nameAr}
                      </p>
                      <p className="text-[11px] text-[#4A6B6D] dark:text-slate-300 line-clamp-1 mt-0.5">
                        {displayMeaning}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-[11px] text-[#4A6B6D] dark:text-[#B9E2DD]/75 block">
                        {language === 'bn' ? 'সর্বমোট পঠিত' : 'Total'}
                      </span>
                      <span className="text-lg font-black font-mono tabular-nums text-[#083B40] dark:text-[#B9E2DD] block">
                        {formatDhikrNumber(count, language)}{' '}
                        <span className="text-xs font-normal">{language === 'bn' ? 'বার' : ''}</span>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2.5 mt-2 border-t border-[#D7E9E7]/70 dark:border-[#13545A] text-xs gap-1.5 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic(15);
                          onChangeDhikr(preset.id);
                          setSelectedTarget(preset.defaultTarget || 33);
                          setJustCompletedRound(false);
                          setActiveView('counter');
                        }}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#0F5F62] hover:bg-[#083B40] text-white font-bold text-[11px] transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>{language === 'bn' ? 'গণনা শুরু' : 'Start'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setManualAddModalDhikr(preset)}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] text-[#123234] dark:text-[#B9E2DD] font-semibold text-[11px] transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>{language === 'bn' ? 'হাতে যোগ' : 'Manual Add'}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setConfirmResetDhikr(preset)}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 font-semibold text-[11px] transition-colors flex items-center gap-1 cursor-pointer"
                        title={language === 'bn' ? 'এই জিকিরের সর্বমোট হিসাব ০ করুন' : 'Reset total count to zero'}
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{language === 'bn' ? 'হিসাব রিসেট' : 'Reset'}</span>
                      </button>

                      {(preset.isCustom || preset.id.startsWith('custom_')) && onDeleteCustomDhikr && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCustom(preset.id)}
                          className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                          title={language === 'bn' ? 'মুছে ফেলুন' : 'Delete'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =========================================================================
          RESET MODAL
          ========================================================================= */}
      {showResetModal && (
        <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#083B40] rounded-3xl max-w-xs w-full p-5 space-y-4 border border-[#D7E9E7] dark:border-[#13545A] shadow-2xl text-center">
            <div className="w-12 h-12 rounded-full bg-[#F3FAF9] dark:bg-[#0C454B] text-[#0F5F62] dark:text-[#B9E2DD] mx-auto flex items-center justify-center border border-[#D7E9E7] dark:border-[#13545A]">
              <RotateCcw className="w-6 h-6 stroke-[2.5]" />
            </div>

            <div>
              <h4 className="text-sm font-bold text-[#123234] dark:text-white">
                {language === 'bn' ? 'গণনা রিসেট অপশন' : 'Reset Count Options'}
              </h4>
              <p className="text-xs text-[#4A6B6D] dark:text-[#B9E2DD]/80 mt-1 leading-relaxed">
                {language === 'bn' ? (
                  <>
                    <strong>{currentPreset.nameBn}</strong>-এর জন্য কোন হিসাবটি রিসেট করতে চান?
                  </>
                ) : (
                  <>
                    Which counter do you want to reset for{' '}
                    <strong>{currentPreset.nameEn || currentPreset.nameBn}</strong>?
                  </>
                )}
              </p>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={handleConfirmResetSession}
                className="w-full py-2.5 px-3 rounded-xl bg-[#F3FAF9] dark:bg-[#0C454B] hover:bg-[#E5F3F1] border border-[#D7E9E7] dark:border-[#13545A] text-left flex items-center justify-between text-xs font-semibold text-[#123234] dark:text-white cursor-pointer transition-colors"
              >
                <div>
                  <span className="font-bold block">
                    {language === 'bn' ? 'নতুন করে শুরু করুন' : 'Start Fresh Round'}
                  </span>
                  <span className="text-[10px] text-[#4A6B6D] dark:text-[#B9E2DD]/75 block">
                    {language === 'bn' ? 'আজীবন হিসাব অক্ষত থাকবে' : 'Lifetime record stays safe'}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-[#0F5F62] dark:text-[#B9E2DD]">
                  {formatDhikrNumber(safeTarget, language)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleConfirmResetLifetime(currentPreset.id)}
                className="w-full py-2.5 px-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 border border-rose-200 dark:border-rose-900/40 text-left flex items-center justify-between text-xs font-semibold text-rose-700 dark:text-rose-300 cursor-pointer transition-colors"
              >
                <div>
                  <span className="font-bold block text-rose-700 dark:text-rose-300">
                    {language === 'bn' ? 'সর্বমোট আজীবন হিসাব ০ করুন' : 'Reset Lifetime Record (0)'}
                  </span>
                  <span className="text-[10px] text-rose-600/80 block">
                    {language === 'bn' ? 'এই জিকিরের স্থায়ী মোট ০ হবে' : 'Permanent total resets to 0'}
                  </span>
                </div>
                <span className="font-mono text-[11px] font-bold text-rose-600 dark:text-rose-400">
                  {formatDhikrNumber(lifetimeCount, language)}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowResetModal(false)}
              className="w-full min-h-[44px] py-2 rounded-xl text-xs font-semibold text-[#4A6B6D] dark:text-[#B9E2DD] hover:text-[#083B40] cursor-pointer"
            >
              {language === 'bn' ? 'বাতিল' : 'Cancel'}
            </button>
          </div>
        </div>
      )}

      {/* =========================================================================
          INDIVIDUAL DHIKR LIFETIME RESET CONFIRMATION MODAL
          ========================================================================= */}
      {confirmResetDhikr && (
        <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#083B40] rounded-3xl max-w-xs w-full p-5 space-y-4 border border-[#D7E9E7] dark:border-[#13545A] shadow-2xl text-center">
            <div className="w-12 h-12 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-600 mx-auto flex items-center justify-center">
              <RotateCcw className="w-6 h-6 stroke-[2.5]" />
            </div>

            <div>
              <h4 className="text-sm font-bold text-[#123234] dark:text-white">
                {language === 'bn' ? 'সর্বমোট হিসাব রিসেট নিশ্চিতকরণ' : 'Confirm Lifetime Count Reset'}
              </h4>
              <p className="text-xs text-[#4A6B6D] dark:text-[#B9E2DD]/80 mt-1 leading-relaxed">
                {language === 'bn' ? (
                  <>
                    আপনি কি <strong>{confirmResetDhikr.nameBn}</strong>-এর সর্বমোট হিসাব (
                    <strong>{toBnNumber(tasbeehLifetimeCounts[confirmResetDhikr.id] || 0)} বার</strong>) রিসেট করে ০ করতে চান?
                  </>
                ) : (
                  <>
                    Are you sure you want to reset the lifetime record for{' '}
                    <strong>{confirmResetDhikr.nameEn || confirmResetDhikr.nameBn}</strong> (
                    <strong>{(tasbeehLifetimeCounts[confirmResetDhikr.id] || 0).toLocaleString()} times</strong>) to 0?
                  </>
                )}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmResetDhikr(null)}
                className="min-h-[44px] py-2.5 rounded-xl bg-[#F3FAF9] dark:bg-[#0C454B] text-xs font-bold text-[#123234] dark:text-white cursor-pointer"
              >
                {language === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => handleConfirmResetLifetime(confirmResetDhikr.id)}
                className="min-h-[44px] py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                {language === 'bn' ? 'হ্যাঁ, ০ করুন' : 'Yes, Reset to 0'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MANUAL COUNT ADDITION MODAL
          ========================================================================= */}
      {manualAddModalDhikr && (
        <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#083B40] rounded-3xl max-w-xs w-full p-5 space-y-4 border border-[#D7E9E7] dark:border-[#13545A] shadow-2xl text-center">
            <div>
              <h4 className="text-sm font-bold text-[#123234] dark:text-white">
                {language === 'bn' ? 'হাতে গুনে রেকর্ডে যোগ করুন' : 'Add Manual Recitation Count'}
              </h4>
              <p className="text-xs text-[#4A6B6D] dark:text-[#B9E2DD]/80 mt-0.5">
                {language === 'bn'
                  ? manualAddModalDhikr.nameBn
                  : manualAddModalDhikr.nameEn || manualAddModalDhikr.nameBn}
              </p>
            </div>

            <div className="grid grid-cols-4 gap-1.5 text-xs">
              {['33', '100', '500', '1000'].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setManualAddAmount(amt)}
                  className={`min-h-[38px] py-1.5 rounded-xl font-bold font-mono border transition-colors cursor-pointer ${
                    manualAddAmount === amt
                      ? 'bg-[#0F5F62] text-white border-[#0F5F62]'
                      : 'bg-[#F3FAF9] dark:bg-[#0C454B] border-[#D7E9E7] dark:border-[#13545A] text-[#123234] dark:text-[#B9E2DD]'
                  }`}
                >
                  +{language === 'bn' ? toBnNumber(parseInt(amt, 10)) : amt}
                </button>
              ))}
            </div>

            <div className="space-y-1 text-left">
              <label className="text-[11px] font-bold text-[#123234] dark:text-[#B9E2DD]">
                {language === 'bn' ? 'সংখ্যা লিখুন:' : 'Enter Amount:'}
              </label>
              <input
                type="number"
                value={manualAddAmount}
                onChange={(e) => setManualAddAmount(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-[#D7E9E7] dark:border-[#13545A] bg-white dark:bg-[#0C454B] font-mono text-center font-bold text-sm text-[#123234] dark:text-white focus:outline-hidden focus:ring-2 focus:ring-[#0F5F62]"
                placeholder="100"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setManualAddModalDhikr(null)}
                className="min-h-[44px] py-2.5 rounded-xl bg-[#F3FAF9] dark:bg-[#0C454B] text-xs font-bold text-[#123234] dark:text-white cursor-pointer"
              >
                {language === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirmManualAdd}
                className="min-h-[44px] py-2.5 rounded-xl bg-[#0F5F62] hover:bg-[#083B40] text-white text-xs font-bold cursor-pointer"
              >
                {language === 'bn' ? 'রেকর্ডে যোগ করুন' : 'Add to Record'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          ADD CUSTOM DHIKR MODAL
          ========================================================================= */}
      {showAddCustomModal && (
        <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#083B40] rounded-3xl max-w-sm w-full p-5 space-y-4 border border-[#D7E9E7] dark:border-[#13545A] shadow-2xl my-auto">
            <div className="text-center">
              <h4 className="text-base font-bold text-[#123234] dark:text-white">
                {language === 'bn' ? 'নতুন কাস্টম জিকির যোগ' : 'Add Custom Dhikr'}
              </h4>
              <p className="text-[11px] text-[#4A6B6D] dark:text-[#B9E2DD]/80 mt-0.5">
                {language === 'bn'
                  ? 'নির্দিষ্ট টার্গেট সংখ্যা ও নিজস্ব ক্যাটাগরি নির্ধারণ করুন'
                  : 'Set custom target count and category label'}
              </p>
            </div>

            <div className="space-y-3 text-xs max-h-[65vh] overflow-y-auto pr-1">
              <div className="space-y-1">
                <label className="font-bold text-[#123234] dark:text-[#B9E2DD]">
                  {language === 'bn' ? 'জিকিরের নাম (বাংলা)' : 'Dhikr Name'} <span className="text-rose-500">*</span>:
                </label>
                <input
                  type="text"
                  value={newDhikrBn}
                  onChange={(e) => setNewDhikrBn(e.target.value)}
                  placeholder={language === 'bn' ? 'যেমন: সুবহানাল্লাহিল আজিম ও বিহামদিহি' : 'e.g. SubhanAllah wa bihamdihi'}
                  className="w-full p-2.5 rounded-xl border border-[#D7E9E7] dark:border-[#13545A] bg-white dark:bg-[#0C454B] text-[#123234] dark:text-white focus:ring-2 focus:ring-[#0F5F62]"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-[#123234] dark:text-[#B9E2DD]">
                  {language === 'bn' ? 'আরবি হরফ (ঐচ্ছিক):' : 'Arabic Text (Optional):'}
                </label>
                <input
                  type="text"
                  dir="rtl"
                  value={newDhikrAr}
                  onChange={(e) => setNewDhikrAr(e.target.value)}
                  placeholder="سُبْحَانَ اللَّهِ الْعَظِيمِ وَبِحَمْدِهِ"
                  className="w-full p-2.5 rounded-xl border border-[#D7E9E7] dark:border-[#13545A] bg-white dark:bg-[#0C454B] font-arabic text-sm text-[#123234] dark:text-white focus:ring-2 focus:ring-[#0F5F62]"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-[#123234] dark:text-[#B9E2DD]">
                  {language === 'bn' ? 'অর্থ বা ফজিলত (ঐচ্ছিক):' : 'Meaning / Virtue (Optional):'}
                </label>
                <input
                  type="text"
                  value={newDhikrMeaning}
                  onChange={(e) => setNewDhikrMeaning(e.target.value)}
                  placeholder={language === 'bn' ? 'আল্লাহর প্রশংসাসহ সুমহান পবিত্রতা ঘোষণা' : 'Praising Allah and glorifying His perfection'}
                  className="w-full p-2.5 rounded-xl border border-[#D7E9E7] dark:border-[#13545A] bg-white dark:bg-[#0C454B] text-[#123234] dark:text-white focus:ring-2 focus:ring-[#0F5F62]"
                />
              </div>

              <div className="space-y-1.5 pt-1">
                <label className="font-bold text-[#123234] dark:text-[#B9E2DD] flex items-center justify-between">
                  <span>{language === 'bn' ? 'নির্দিষ্ট টার্গেট সংখ্যা:' : 'Target Count:'}</span>
                  <span className="font-mono text-[#0F5F62] dark:text-[#B9E2DD] font-bold">
                    {language === 'bn'
                      ? `${newDhikrCustomTargetInput || newDhikrTarget} বার`
                      : newDhikrCustomTargetInput || newDhikrTarget}
                  </span>
                </label>

                <div className="grid grid-cols-4 gap-1.5">
                  {[33, 100, 313, 1000].map((tVal) => (
                    <button
                      key={tVal}
                      type="button"
                      onClick={() => {
                        setNewDhikrTarget(tVal);
                        setNewDhikrCustomTargetInput('');
                      }}
                      className={`min-h-[36px] py-1.5 rounded-xl font-bold font-mono border transition-colors cursor-pointer ${
                        newDhikrTarget === tVal && !newDhikrCustomTargetInput
                          ? 'bg-[#0F5F62] text-white border-[#0F5F62]'
                          : 'bg-[#F3FAF9] dark:bg-[#0C454B] border-[#D7E9E7] dark:border-[#13545A] text-[#123234] dark:text-[#B9E2DD]'
                      }`}
                    >
                      {language === 'bn' ? toBnNumber(tVal) : tVal}
                    </button>
                  ))}
                </div>

                <input
                  type="number"
                  value={newDhikrCustomTargetInput}
                  onChange={(e) => setNewDhikrCustomTargetInput(e.target.value)}
                  placeholder={language === 'bn' ? 'বা নিজস্ব টার্গেট সংখ্যা লিখুন' : 'Or enter custom target'}
                  className="w-full p-2 rounded-xl border border-[#D7E9E7] dark:border-[#13545A] bg-white dark:bg-[#0C454B] text-[#123234] dark:text-white text-xs font-mono"
                />
              </div>

              <div className="space-y-1.5 pt-1">
                <label className="font-bold text-[#123234] dark:text-[#B9E2DD] flex items-center justify-between">
                  <span>{language === 'bn' ? 'ক্যাটাগরি লেবেল:' : 'Category Label:'}</span>
                  <span className="text-[#0F5F62] dark:text-[#B9E2DD] font-bold text-[11px]">
                    {newDhikrCustomCategoryLabel || newDhikrCategoryLabel}
                  </span>
                </label>

                <div className="grid grid-cols-3 gap-1 text-[11px]">
                  {[
                    { id: 'daily', label: language === 'bn' ? 'দৈনিক জিকির' : 'Daily Dhikr' },
                    { id: 'istighfar', label: language === 'bn' ? 'ইস্তিগফার' : 'Istighfar' },
                    { id: 'salawat', label: language === 'bn' ? 'দুরুদ' : 'Salawat' },
                    { id: 'quranic', label: language === 'bn' ? 'কুরআনী দোয়া' : 'Quranic' },
                    { id: 'hajat', label: language === 'bn' ? 'মোনাজাত' : 'Supplication' },
                    { id: 'custom', label: language === 'bn' ? 'কাস্টম' : 'Custom' },
                  ].map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setNewDhikrCategory(cat.id);
                        setNewDhikrCategoryLabel(cat.label);
                        setNewDhikrCustomCategoryLabel('');
                      }}
                      className={`p-1.5 rounded-xl border text-center transition-colors cursor-pointer font-medium leading-tight ${
                        newDhikrCategory === cat.id && !newDhikrCustomCategoryLabel
                          ? 'bg-[#0F5F62] text-white border-[#0F5F62] font-bold'
                          : 'bg-[#F3FAF9] dark:bg-[#0C454B] border-[#D7E9E7] dark:border-[#13545A] text-[#123234] dark:text-[#B9E2DD]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  value={newDhikrCustomCategoryLabel}
                  onChange={(e) => setNewDhikrCustomCategoryLabel(e.target.value)}
                  placeholder={language === 'bn' ? 'বা নিজস্ব ক্যাটাগরি নাম লিখুন' : 'Or enter custom category name'}
                  className="w-full p-2 rounded-xl border border-[#D7E9E7] dark:border-[#13545A] bg-white dark:bg-[#0C454B] text-[#123234] dark:text-white text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#D7E9E7] dark:border-[#13545A]">
              <button
                type="button"
                onClick={() => setShowAddCustomModal(false)}
                className="min-h-[44px] py-2.5 rounded-xl bg-[#F3FAF9] dark:bg-[#0C454B] text-xs font-bold text-[#123234] dark:text-white cursor-pointer"
              >
                {language === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleSaveCustomDhikr}
                disabled={!newDhikrBn.trim()}
                className="min-h-[44px] py-2.5 rounded-xl bg-[#0F5F62] hover:bg-[#083B40] text-white text-xs font-bold disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{language === 'bn' ? 'সংরক্ষণ করুন' : 'Save'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TasbeehCounter;

