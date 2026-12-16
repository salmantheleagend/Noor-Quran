import React, { useState } from 'react';
import { Bell, BookOpen, ScrollText, Clock, Check, AlertCircle, X } from 'lucide-react';
import { AppLanguage } from '../types';
import { triggerHaptic } from '../utils/audioPlayer';
import {
  dismissNotificationPermissionPrompt,
  enableDailyNotificationsWithWelcome,
} from '../utils/dailyNotifications';
import { isInEmbeddedFrame } from '../utils/prayerNotifications';

interface NotificationPermissionPromptProps {
  language: AppLanguage;
  onClose: () => void;
  onGranted?: () => void;
}

export const NotificationPermissionPrompt: React.FC<NotificationPermissionPromptProps> = ({
  language,
  onClose,
  onGranted,
}) => {
  const [status, setStatus] = useState<'idle' | 'requesting' | 'granted' | 'denied'>('idle');

  const handleAllowClick = async () => {
    triggerHaptic(20);
    setStatus('requesting');
    const result = await enableDailyNotificationsWithWelcome(language);
    if (result.granted) {
      setStatus('granted');
      onGranted?.();
      setTimeout(() => {
        onClose();
      }, 1500);
    } else {
      setStatus('denied');
    }
  };

  const handleLaterClick = () => {
    triggerHaptic(10);
    dismissNotificationPermissionPrompt(false);
    onClose();
  };

  const isBn = language === 'bn';

  return (
    <div
      className="fixed inset-0 z-[75] bg-[#083B40]/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notif-prompt-title"
    >
      <div className="w-full max-w-md bg-white dark:bg-[#0B2527] rounded-t-3xl sm:rounded-3xl border border-[#B9E2DD]/70 dark:border-[#153E41] shadow-2xl overflow-hidden max-h-[90dvh] overflow-y-auto text-[#123234] dark:text-[#E6F3F2]">
        {/* Deep Teal Hero Header */}
        <div className="relative bg-linear-to-br from-[#083B40] via-[#0D4E52] to-[#0F5F62] p-5 text-white">
          <button
            type="button"
            onClick={handleLaterClick}
            className="absolute top-3.5 right-3.5 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
            aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3 pr-10">
            <div className="w-12 h-12 rounded-2xl bg-[#B9E2DD]/20 border border-[#B9E2DD]/40 flex items-center justify-center shrink-0">
              <Bell className="w-6 h-6 text-[#B9E2DD]" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#B9E2DD] block">
                {isBn ? 'ফোনের নোটিফিকেশন অনুমতি' : 'Phone Notification Access'}
              </span>
              <h2 id="notif-prompt-title" className="text-base sm:text-lg font-bold leading-snug">
                {isBn
                  ? 'প্রতিদিন ফোনে পান দরকারি আয়াত ও ছোট্ট হাদিস'
                  : 'Daily Essential Ayah & Short Hadith Popups'}
              </h2>
            </div>
          </div>
        </div>

        {/* Body Content */}
        <div className="p-4 sm:p-5 space-y-4">
          <p className="text-xs sm:text-sm text-[#123234]/85 dark:text-[#E6F3F2]/85 leading-relaxed">
            {isBn
              ? 'অনুমতি দিলে প্রতিদিন সরাসরি আপনার ফোনের নোটিফিকেশন পপ-আপে (স্ক্রিনে) পাঠানো হবে:'
              : 'Grant notification access to receive concise daily reminders directly in your phone popups:'}
          </p>

          <div className="space-y-2.5">
            {/* 1. Daily Essential Ayah */}
            <div className="flex items-start gap-3 p-3 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/60 border border-[#B9E2DD]/60 dark:border-[#194E52]">
              <div className="w-9 h-9 rounded-xl bg-[#0F5F62] text-white flex items-center justify-center shrink-0">
                <BookOpen className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-bold text-[#123234] dark:text-white">
                  {isBn ? '১টি দরকারি কুরআনের আয়াত' : '1 Essential Quran Ayah Daily'}
                </h3>
                <p className="text-[11px] text-[#123234]/75 dark:text-[#92A9A8] mt-0.5">
                  {isBn
                    ? 'প্রতিদিন সকাল ৮:০০ টায় বাংলা অর্থসহ সংক্ষিপ্ত ও প্রয়োজনীয় আয়াত।'
                    : 'Every morning at 8:00 AM with meaning and Surah reference.'}
                </p>
              </div>
            </div>

            {/* 2. Daily Short Hadith */}
            <div className="flex items-start gap-3 p-3 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/60 border border-[#B9E2DD]/60 dark:border-[#194E52]">
              <div className="w-9 h-9 rounded-xl bg-[#083B40] text-[#B9E2DD] flex items-center justify-center shrink-0">
                <ScrollText className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-bold text-[#123234] dark:text-white">
                  {isBn ? '১টি ছোট্ট সহিহ হাদিস' : '1 Short Sahih Hadith Daily'}
                </h3>
                <p className="text-[11px] text-[#123234]/75 dark:text-[#92A9A8] mt-0.5">
                  {isBn
                    ? 'প্রতিদিন সন্ধ্যা ৭:৩০ টায় সহজে আমলযোগ্য একটি ছোট্ট সহিহ হাদিস।'
                    : 'Every evening at 7:30 PM with verified Sahih source.'}
                </p>
              </div>
            </div>

            {/* 2.5 Daily Astaghfirullah Reminder */}
            <div className="flex items-start gap-3 p-3 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/60 border border-[#B9E2DD]/60 dark:border-[#194E52]">
              <div className="w-9 h-9 rounded-xl bg-[#0F5F62]/90 text-white flex items-center justify-center shrink-0 text-sm">
                🤲
              </div>
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-bold text-[#123234] dark:text-white">
                  {isBn ? 'দৈনিক আস্তাগফিরুল্লাহ রিমাইন্ডার' : 'Daily Astaghfirullah Reminder'}
                </h3>
                <p className="text-[11px] text-[#123234]/75 dark:text-[#92A9A8] mt-0.5">
                  {isBn
                    ? 'প্রতিদিন বিকেল ৪:৩০ টায় নিয়মিত ইস্তিগফার পাঠের স্মরণিকা।'
                    : 'Daily reminder at 4:30 PM to keep your tongue moist with Istighfar.'}
                </p>
              </div>
            </div>

            {/* 3. Prayer Reminders (15 mins before Waqt) */}
            <div className="flex items-start gap-3 p-3 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/60 border border-[#B9E2DD]/60 dark:border-[#194E52]">
              <div className="w-9 h-9 rounded-xl bg-[#B9E2DD] text-[#083B40] flex items-center justify-center shrink-0">
                <Clock className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-bold text-[#123234] dark:text-white">
                  {isBn ? 'নামাজের ১৫ মিনিট আগে রিমাইন্ডার' : '15-Minute Pre-Prayer Reminders'}
                </h3>
                <p className="text-[11px] text-[#123234]/75 dark:text-[#92A9A8] mt-0.5">
                  {isBn
                    ? 'প্রতিটি ওয়াক্ত শুরু হওয়ার ১৫ মিনিট আগে ফোনে প্রস্তুত হওয়ার অ্যালার্ট।'
                    : 'Timely phone alerts 15 minutes before every Salah Waqt begins.'}
                </p>
              </div>
            </div>
          </div>

          {status === 'granted' && (
            <div className="p-3 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#0F5F62] text-[#0F5F62] dark:text-[#B9E2DD] text-xs font-bold flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>
                {isBn
                  ? 'আলহামদুলিল্লাহ! নোটিফিকেশন চালু হয়েছে এবং আপনার ফোনে আজকের আয়াত ও হাদিস পাঠানো হয়েছে।'
                  : "Alhamdulillah! Notifications enabled and today's Ayah & Hadith popups sent."}
              </span>
            </div>
          )}

          {status === 'denied' && (
            <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300 text-xs space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {isInEmbeddedFrame()
                    ? isBn
                      ? 'প্রিভিউ ফ্রেমের ভেতর ব্রাউজার নিরাপত্তার কারণে নোটিফিকেশন অনুমতি ব্লক থাকে। ফোনে পূর্ণ নোটিফিকেশন পেতে নিচের বাটনে ট্যাপ করে সরাসরি ব্রাউজারে খুলুন বা হোম স্ক্রিনে ইনস্টল করুন।'
                      : 'Browser security blocks notification prompts inside embedded previews. Open directly in a browser tab or install to Home Screen to enable phone notifications.'
                    : isBn
                    ? 'আপনার ব্রাউজার বা ফোনে নোটিফিকেশন অনুমতি ব্লক করা হয়েছে। অনুগ্রহ করে ব্রাউজারের সাইট সেটিংস (তালা/সেটিংস আইকন) থেকে Notifications “Allow” করে দিন।'
                    : 'Notification permission is blocked in your browser. Please allow Notifications in your browser site settings.'}
                </span>
              </div>
              {isInEmbeddedFrame() && (
                <a
                  href={typeof window !== 'undefined' ? window.location.href : '/'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#0F5F62] text-white font-bold text-xs hover:bg-[#083B40] transition-colors"
                >
                  {isBn ? 'সরাসরি ব্রাউজারে খুলুন' : 'Open Directly in Browser'}
                </a>
              )}
            </div>
          )}

          {/* Action Buttons (Min 44px height) */}
          <div className="flex flex-col gap-2 pt-1 pb-safe">
            <button
              type="button"
              onClick={handleAllowClick}
              disabled={status === 'requesting' || status === 'granted'}
              className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-[#0F5F62] hover:bg-[#083B40] active:scale-[0.99] text-white font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm disabled:opacity-75"
            >
              <Bell className="w-4 h-4" />
              <span>
                {status === 'requesting'
                  ? isBn
                    ? 'অনুমতি নেওয়া হচ্ছে...'
                    : 'Requesting Permission...'
                  : status === 'granted'
                  ? isBn
                    ? 'চালু হয়েছে ✓'
                    : 'Enabled ✓'
                  : isBn
                  ? 'নোটিফিকেশন চালু করুন (Allow)'
                  : 'Allow Notifications'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleLaterClick}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/60 hover:bg-[#B9E2DD]/30 text-[#123234] dark:text-[#B9E2DD] font-semibold text-xs transition-colors cursor-pointer border border-[#B9E2DD]/50 dark:border-[#194E52]"
            >
              {isBn ? 'এখন না, পরে চালু করব' : 'Not now, maybe later'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
