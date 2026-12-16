import React, { useMemo, useState } from 'react';
import { AppLanguage } from '../types';
import { toBn } from '../utils/prayerTimes';
import { triggerHaptic } from '../utils/audioPlayer';
import { Calculator, Coins, Info, RotateCcw, Users, Scale, CheckCircle2 } from 'lucide-react';

interface ZakatCalculatorProps {
  language: AppLanguage;
}

const GRAMS_PER_BHORI = 11.664;
const NISAB_GOLD_GRAMS = 87.48; // 7.5 Bhori
const NISAB_SILVER_GRAMS = 612.36; // 52.5 Bhori

export const ZakatCalculator: React.FC<ZakatCalculatorProps> = ({ language }) => {
  const isBn = language === 'bn';

  const [activeMode, setActiveMode] = useState<'zakat' | 'fitrah'>('zakat');
  const [nisabStandard, setNisabStandard] = useState<'silver' | 'gold'>('silver');
  const [weightUnit, setWeightUnit] = useState<'bhori' | 'gram'>('bhori');

  // Editable prices per gram (default indicative BDT values in Bangladesh)
  const [goldRatePerBhori, setGoldRatePerBhori] = useState<string>('125000');
  const [silverRatePerBhori, setSilverRatePerBhori] = useState<string>('2100');

  // Assets & Liabilities
  const [goldWeight, setGoldWeight] = useState<string>('');
  const [silverWeight, setSilverWeight] = useState<string>('');
  const [cashBank, setCashBank] = useState<string>('');
  const [investments, setInvestments] = useState<string>('');
  const [businessStock, setBusinessStock] = useState<string>('');
  const [receivables, setReceivables] = useState<string>('');
  const [shortTermDebts, setShortTermDebts] = useState<string>('');

  // Fitrah Calculator state
  const [fitrahRate, setFitrahRate] = useState<string>('115');
  const [householdMembers, setHouseholdMembers] = useState<number>(4);

  const num = (v: string) => {
    const parsed = parseFloat(v);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  };

  const calculation = useMemo(() => {
    const gRatePerGram = num(goldRatePerBhori) / GRAMS_PER_BHORI;
    const sRatePerGram = num(silverRatePerBhori) / GRAMS_PER_BHORI;

    const gGrams = weightUnit === 'bhori' ? num(goldWeight) * GRAMS_PER_BHORI : num(goldWeight);
    const sGrams = weightUnit === 'bhori' ? num(silverWeight) * GRAMS_PER_BHORI : num(silverWeight);

    const goldValue = gGrams * gRatePerGram;
    const silverValue = sGrams * sRatePerGram;
    const cashVal = num(cashBank);
    const invVal = num(investments);
    const stockVal = num(businessStock);
    const recVal = num(receivables);
    const debtVal = num(shortTermDebts);

    const grossAssets = goldValue + silverValue + cashVal + invVal + stockVal + recVal;
    const netZakatable = Math.max(0, grossAssets - debtVal);

    const nisabThreshold =
      nisabStandard === 'silver'
        ? NISAB_SILVER_GRAMS * sRatePerGram
        : NISAB_GOLD_GRAMS * gRatePerGram;

    const isAboveNisab = nisabThreshold > 0 && netZakatable >= nisabThreshold;
    const zakatPayable = isAboveNisab ? netZakatable * 0.025 : 0;

    return {
      goldValue,
      silverValue,
      grossAssets,
      netZakatable,
      nisabThreshold,
      isAboveNisab,
      zakatPayable,
    };
  }, [
    goldRatePerBhori,
    silverRatePerBhori,
    weightUnit,
    goldWeight,
    silverWeight,
    cashBank,
    investments,
    businessStock,
    receivables,
    shortTermDebts,
    nisabStandard,
  ]);

  const totalFitrah = useMemo(() => {
    return num(fitrahRate) * Math.max(1, householdMembers);
  }, [fitrahRate, householdMembers]);

  const formatMoney = (amount: number) => {
    const rounded = Math.round(amount);
    const formatted = rounded.toLocaleString('en-US');
    return isBn ? `৳ ${toBn(formatted)}` : `${formatted}`;
  };

  const handleReset = () => {
    triggerHaptic(15);
    setGoldWeight('');
    setSilverWeight('');
    setCashBank('');
    setInvestments('');
    setBusinessStock('');
    setReceivables('');
    setShortTermDebts('');
  };

  return (
    <div className="pb-28 pt-2 px-3 sm:px-4 max-w-2xl mx-auto space-y-4 text-[#123234] dark:text-[#F3FAF9]">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#083B40] dark:text-white flex items-center gap-2">
            <Calculator className="w-5 h-5 text-[#0F5F62] dark:text-[#B9E2DD]" />
            <span>{isBn ? 'যাকাত ও ফিতরা ক্যালকুলেটর' : 'Zakat & Fitrah Calculator'}</span>
          </h2>
          <p className="text-xs text-[#5E7475] dark:text-[#B9E2DD]/80 mt-0.5">
            {isBn
              ? 'কুরআন ও সুন্নাহর নিসাব অনুযায়ী নিখুঁত ২.৫% যাকাত ও ফিতরার হিসাব'
              : 'Calculate 2.5% annual Zakat and Sadaqatul Fitr using Gold or Silver Nisab'}
          </p>
        </div>

        {activeMode === 'zakat' && (
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] text-xs font-bold text-[#0F5F62] dark:text-[#B9E2DD] flex items-center gap-1.5 cursor-pointer hover:bg-[#F3FAF9] shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isBn ? 'রিসেট' : 'Reset'}</span>
          </button>
        )}
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-1.5 p-1 bg-white dark:bg-[#0C454B] rounded-2xl border border-[#D7E9E7] dark:border-[#13545A] text-xs font-bold">
        <button
          type="button"
          onClick={() => {
            triggerHaptic(15);
            setActiveMode('zakat');
          }}
          className={`min-h-[44px] rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            activeMode === 'zakat'
              ? 'bg-[#0F5F62] text-white shadow-xs'
              : 'text-[#5E7475] dark:text-[#B9E2DD]/80 hover:text-[#083B40]'
          }`}
        >
          <Coins className="w-4 h-4" />
          <span>{isBn ? 'যাকাত হিসাব (২.৫%)' : 'Zakat (2.5%)'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic(15);
            setActiveMode('fitrah');
          }}
          className={`min-h-[44px] rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            activeMode === 'fitrah'
              ? 'bg-[#0F5F62] text-white shadow-xs'
              : 'text-[#5E7475] dark:text-[#B9E2DD]/80 hover:text-[#083B40]'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>{isBn ? 'সদকাতুল ফিতর' : 'Fitrah Calculator'}</span>
        </button>
      </div>

      {activeMode === 'zakat' ? (
        <div className="space-y-4">
          {/* Live Result Summary Card */}
          <div className="rounded-3xl bg-linear-to-br from-[#083B40] via-[#0B484E] to-[#0F5F62] text-white p-5 border border-[#13545A] shadow-md space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#B9E2DD] block">
                  {isBn ? 'মোট প্রদেয় যাকাত (২.৫%)' : 'Total Zakat Payable (2.5%)'}
                </span>
                <div className="text-3xl sm:text-4xl font-black font-mono tabular-nums mt-1 text-white">
                  {formatMoney(calculation.zakatPayable)}
                </div>
              </div>

              <div className="text-right">
                <span className="text-[10px] text-[#B9E2DD] block">
                  {isBn ? 'নিসাব সীমা' : 'Nisab Threshold'}
                </span>
                <span className="text-sm font-bold font-mono tabular-nums text-white block">
                  {formatMoney(calculation.nisabThreshold)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-white/15 text-xs">
              <div className="p-2.5 rounded-2xl bg-black/20 border border-white/10">
                <span className="text-[10px] text-[#B9E2DD] block">
                  {isBn ? 'মোট যাকাতযোগ্য নিট সম্পদ' : 'Net Zakatable Wealth'}
                </span>
                <span className="text-sm sm:text-base font-bold font-mono tabular-nums mt-0.5 block">
                  {formatMoney(calculation.netZakatable)}
                </span>
              </div>

              <div className="p-2.5 rounded-2xl bg-black/20 border border-white/10 flex flex-col justify-center">
                <span className="text-[10px] text-[#B9E2DD] block">
                  {isBn ? 'যাকাত ফরজ স্ট্যাটাস' : 'Eligibility Status'}
                </span>
                <span className="text-xs sm:text-sm font-bold mt-0.5 flex items-center gap-1">
                  {calculation.netZakatable === 0 ? (
                    <span className="text-white/80">
                      {isBn ? 'সম্পদের তথ্য দিন' : 'Enter assets below'}
                    </span>
                  ) : calculation.isAboveNisab ? (
                    <span className="text-emerald-300 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      {isBn ? 'নিসাব পূর্ণ — যাকাত ফরজ' : 'Above Nisab — Due'}
                    </span>
                  ) : (
                    <span className="text-amber-200">
                      {isBn ? 'নিসাবের নিচে (ফরজ নয়)' : 'Below Nisab'}
                    </span>
                  )}
                </span>
              </div>
            </div>
          </div>

          {/* Nisab Standard & Market Rate Configuration */}
          <div className="p-4 rounded-3xl bg-white dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] space-y-3 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs sm:text-sm font-bold text-[#083B40] dark:text-white flex items-center gap-1.5">
                <Scale className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD]" />
                <span>{isBn ? 'নিসাব মানদণ্ড ও বাজার দর' : 'Nisab Benchmark & Rates'}</span>
              </h3>

              <div className="flex items-center gap-1 bg-[#F3FAF9] dark:bg-[#083B40] p-0.5 rounded-xl border border-[#D7E9E7] dark:border-[#13545A] text-[11px]">
                <button
                  type="button"
                  onClick={() => setWeightUnit('bhori')}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                    weightUnit === 'bhori'
                      ? 'bg-[#0F5F62] text-white'
                      : 'text-[#5E7475] dark:text-[#B9E2DD]'
                  }`}
                >
                  {isBn ? 'ভরি' : 'Bhori'}
                </button>
                <button
                  type="button"
                  onClick={() => setWeightUnit('gram')}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                    weightUnit === 'gram'
                      ? 'bg-[#0F5F62] text-white'
                      : 'text-[#5E7475] dark:text-[#B9E2DD]'
                  }`}
                >
                  {isBn ? 'গ্রাম' : 'Gram'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setNisabStandard('silver');
                }}
                className={`min-h-[48px] p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  nisabStandard === 'silver'
                    ? 'bg-[#F3FAF9] dark:bg-[#083B40] border-[#0F5F62] ring-2 ring-[#0F5F62]/20'
                    : 'border-[#D7E9E7] dark:border-[#13545A]'
                }`}
              >
                <span className="font-bold block text-[#083B40] dark:text-white">
                  {isBn ? 'রুপার নিসাব (৫২.৫ ভরি)' : 'Silver Nisab (612.36g)'}
                </span>
                <span className="text-[10px] text-[#5E7475] dark:text-[#B9E2DD]/75">
                  {isBn ? 'গরিবদের স্বার্থে অধিক গ্রহণযোগ্য' : 'Recommended for charity reach'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setNisabStandard('gold');
                }}
                className={`min-h-[48px] p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  nisabStandard === 'gold'
                    ? 'bg-[#F3FAF9] dark:bg-[#083B40] border-[#0F5F62] ring-2 ring-[#0F5F62]/20'
                    : 'border-[#D7E9E7] dark:border-[#13545A]'
                }`}
              >
                <span className="font-bold block text-[#083B40] dark:text-white">
                  {isBn ? 'স্বর্ণের নিসাব (৭.৫ ভরি)' : 'Gold Nisab (87.48g)'}
                </span>
                <span className="text-[10px] text-[#5E7475] dark:text-[#B9E2DD]/75">
                  {isBn ? 'শুধু স্বর্ণ মালিকানার ক্ষেত্রে' : 'Gold-only benchmark'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1 text-xs">
              <div>
                <label className="text-[11px] font-semibold text-[#5E7475] dark:text-[#B9E2DD] block mb-1">
                  {isBn ? 'প্রতি ভরি স্বর্ণের মূল্য' : 'Gold Price / Bhori'}
                </label>
                <input
                  type="number"
                  min="0"
                  value={goldRatePerBhori}
                  onChange={(e) => setGoldRatePerBhori(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] font-mono tabular-nums font-bold text-[#083B40] dark:text-white outline-none focus:ring-2 focus:ring-[#0F5F62]"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[#5E7475] dark:text-[#B9E2DD] block mb-1">
                  {isBn ? 'প্রতি ভরি রুপার মূল্য' : 'Silver Price / Bhori'}
                </label>
                <input
                  type="number"
                  min="0"
                  value={silverRatePerBhori}
                  onChange={(e) => setSilverRatePerBhori(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] font-mono tabular-nums font-bold text-[#083B40] dark:text-white outline-none focus:ring-2 focus:ring-[#0F5F62]"
                />
              </div>
            </div>
          </div>

          {/* Asset & Debt Inputs */}
          <div className="p-4 rounded-3xl bg-white dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] space-y-3 shadow-2xs text-xs">
            <h3 className="text-xs sm:text-sm font-bold text-[#083B40] dark:text-white">
              {isBn ? 'আপনার সম্পদ ও দায়ের হিসাব লিখুন' : 'Enter Your Assets & Liabilities'}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-[#5E7475] dark:text-[#B9E2DD] block mb-1">
                  {isBn
                    ? `স্বর্ণ (${weightUnit === 'bhori' ? 'ভরি' : 'গ্রাম'})`
                    : `Gold (${weightUnit === 'bhori' ? 'Bhori' : 'Grams'})`}
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  placeholder="0"
                  value={goldWeight}
                  onChange={(e) => setGoldWeight(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] font-mono tabular-nums font-bold text-[#083B40] dark:text-white outline-none focus:ring-2 focus:ring-[#0F5F62]"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[#5E7475] dark:text-[#B9E2DD] block mb-1">
                  {isBn
                    ? `রুপা (${weightUnit === 'bhori' ? 'ভরি' : 'গ্রাম'})`
                    : `Silver (${weightUnit === 'bhori' ? 'Bhori' : 'Grams'})`}
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  placeholder="0"
                  value={silverWeight}
                  onChange={(e) => setSilverWeight(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] font-mono tabular-nums font-bold text-[#083B40] dark:text-white outline-none focus:ring-2 focus:ring-[#0F5F62]"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[#5E7475] dark:text-[#B9E2DD] block mb-1">
                  {isBn ? 'হাতে নগদ ও ব্যাংক জমা (টাকা)' : 'Cash & Bank Balance'}
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="0"
                  value={cashBank}
                  onChange={(e) => setCashBank(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] font-mono tabular-nums font-bold text-[#083B40] dark:text-white outline-none focus:ring-2 focus:ring-[#0F5F62]"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[#5E7475] dark:text-[#B9E2DD] block mb-1">
                  {isBn ? 'শেয়ার, সঞ্চয় ও বিনিয়োগ' : 'Shares & Investments'}
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="0"
                  value={investments}
                  onChange={(e) => setInvestments(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] font-mono tabular-nums font-bold text-[#083B40] dark:text-white outline-none focus:ring-2 focus:ring-[#0F5F62]"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[#5E7475] dark:text-[#B9E2DD] block mb-1">
                  {isBn ? 'ব্যবসায়িক বিক্রয়যোগ্য পণ্য' : 'Business Inventory'}
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="0"
                  value={businessStock}
                  onChange={(e) => setBusinessStock(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] font-mono tabular-nums font-bold text-[#083B40] dark:text-white outline-none focus:ring-2 focus:ring-[#0F5F62]"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[#5E7475] dark:text-[#B9E2DD] block mb-1">
                  {isBn ? 'অন্যকে দেওয়া ফেরতযোগ্য ঋণ' : 'Receivable Loans Given'}
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="0"
                  value={receivables}
                  onChange={(e) => setReceivables(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] font-mono tabular-nums font-bold text-[#083B40] dark:text-white outline-none focus:ring-2 focus:ring-[#0F5F62]"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-[#D7E9E7] dark:border-[#13545A]">
              <label className="text-[11px] font-bold text-rose-700 dark:text-rose-300 block mb-1">
                {isBn ? 'বিয়োগ: তাৎক্ষণিক পরিশোধযোগ্য ঋণ ও বকেয়া বিল' : 'Minus: Short-Term Debts & Liabilities'}
              </label>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={shortTermDebts}
                onChange={(e) => setShortTermDebts(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 font-mono tabular-nums font-bold text-rose-900 dark:text-rose-100 outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>
          </div>
        </div>
      ) : (
        /* Fitrah Calculator */
        <div className="space-y-4">
          <div className="rounded-3xl bg-linear-to-br from-[#083B40] via-[#0B484E] to-[#0F5F62] text-white p-5 border border-[#13545A] shadow-md space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#B9E2DD] block">
              {isBn ? 'পরিবারের মোট সদকাতুল ফিতর' : 'Total Household Fitrah'}
            </span>
            <div className="text-3xl sm:text-4xl font-black font-mono tabular-nums">
              {formatMoney(totalFitrah)}
            </div>
            <p className="text-xs text-[#B9E2DD]/90">
              {isBn
                ? `${toBn(householdMembers)} জন সদস্য × জনপ্রতি ${formatMoney(num(fitrahRate))}`
                : `${householdMembers} members × ${formatMoney(num(fitrahRate))} per person`}
            </p>
          </div>

          <div className="p-4 rounded-3xl bg-white dark:bg-[#0C454B] border border-[#D7E9E7] dark:border-[#13545A] space-y-4 shadow-2xs text-xs">
            <div>
              <label className="font-bold text-[#083B40] dark:text-white block mb-1.5">
                {isBn ? 'জনপ্রতি ফিতরার হার (ইসলামিক ফাউন্ডেশন রেট বেছে নিন বা লিখুন):' : 'Fitrah Rate per Person:'}
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {[
                  { val: '115', labelBn: 'সর্বনিম্ন (গম) ৳১১৫', labelEn: 'Wheat (115)' },
                  { val: '400', labelBn: 'যব ৳৪০০', labelEn: 'Barley (400)' },
                  { val: '1980', labelBn: 'খেজুর ৳১৯৮০', labelEn: 'Dates (1980)' },
                  { val: '2640', labelBn: 'পনির/কিশমিশ ৳২৬৪০', labelEn: 'Raisins (2640)' },
                ].map((preset) => (
                  <button
                    key={preset.val}
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      setFitrahRate(preset.val);
                    }}
                    className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer transition-colors ${
                      fitrahRate === preset.val
                        ? 'bg-[#0F5F62] text-white border-[#0F5F62]'
                        : 'bg-[#F3FAF9] dark:bg-[#083B40] border-[#D7E9E7] dark:border-[#13545A] text-[#0F5F62] dark:text-[#B9E2DD]'
                    }`}
                  >
                    {isBn ? preset.labelBn : preset.labelEn}
                  </button>
                ))}
              </div>
              <input
                type="number"
                min="0"
                value={fitrahRate}
                onChange={(e) => setFitrahRate(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] font-mono tabular-nums font-bold text-[#083B40] dark:text-white outline-none focus:ring-2 focus:ring-[#0F5F62]"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#D7E9E7] dark:border-[#13545A]">
              <div>
                <span className="font-bold text-[#083B40] dark:text-white block">
                  {isBn ? 'পরিবারের সদস্য সংখ্যা' : 'Household Members'}
                </span>
                <span className="text-[10px] text-[#5E7475] dark:text-[#B9E2DD]/75">
                  {isBn ? 'সদ্যোজাত শিশুসহ সকল সদস্য অন্তর্ভুক্ত' : 'Includes all dependents & newborns'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setHouseholdMembers((m) => Math.max(1, m - 1));
                  }}
                  className="w-10 h-10 rounded-xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] font-bold text-base cursor-pointer"
                >
                  −
                </button>
                <span className="w-8 text-center font-mono tabular-nums font-black text-base text-[#0F5F62] dark:text-[#B9E2DD]">
                  {isBn ? toBn(householdMembers) : householdMembers}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setHouseholdMembers((m) => m + 1);
                  }}
                  className="w-10 h-10 rounded-xl bg-[#0F5F62] text-white font-bold text-base cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Shariah Reminder Note */}
      <div className="p-3.5 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40] border border-[#D7E9E7] dark:border-[#13545A] flex items-start gap-2.5 text-[11px] text-[#5E7475] dark:text-[#B9E2DD]/90">
        <Info className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          {isBn
            ? 'বসবাসের বাড়ি, দৈনন্দিন ব্যবহারের গাড়ি, আসবাবপত্র ও জীবিকার যন্ত্রপাতির ওপর যাকাত ফরজ নয়। নিসাব পরিমাণ সম্পদ পূর্ণ হিজরি ১ বছর স্থায়ী হলে ২.৫% যাকাত আদায় করতে হয়।'
            : 'Personal residence, daily vehicles, and household necessities are exempt from Zakat. Zakat (2.5%) applies when net zakatable assets remain at or above Nisab for one lunar year.'}
        </p>
      </div>
    </div>
  );
};

export default ZakatCalculator;
