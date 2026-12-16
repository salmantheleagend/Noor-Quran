import React, { useState, useMemo } from 'react';
import { AppLanguage } from '../types';
import { SURAH_LIST, normalizeQuranArabic } from '../data/quranData';
import { HADITHS_LIST } from '../data/hadithData';
import { DUAS_LIST } from '../data/duaData';
import { MASALAS_LIST } from '../data/masalaData';
import { RUQYAH_ITEMS } from '../data/ruqyahData';
import { SALAH_RAKAT_TABLE, WUDU_RULES, GHUSL_RULES } from '../data/namazGuideData';
import { JUZ_LIST } from '../utils/quranPageManager';
import { calculatePrayerTimes, getNaflPrayersList, toBn } from '../utils/prayerTimes';
import { triggerHaptic } from '../utils/audioPlayer';
import {
  Search,
  BookOpen,
  Sparkles,
  HelpCircle,
  X,
  ChevronRight,
  ArrowUpRight,
  Shield,
  History,
  Clock,
  Calculator,
  Calendar,
} from 'lucide-react';

export interface GlobalSearchProps {
  language: AppLanguage;
  onNavigate: (tab: string, extra?: unknown) => void;
}

type SearchCategory = 'all' | 'quran' | 'prayer' | 'hadith' | 'dua' | 'ruqyah' | 'masala';

const BN_TO_EN_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

const NOISE_TOKENS = new Set([
  'surah',
  'sura',
  'সূরা',
  'সুরা',
  'juz',
  'para',
  'পারা',
  'the',
  'of',
  'al',
  'ar',
  'as',
  'ash',
  'at',
  'az',
  'an',
  'and',
  'in',
  'for',
  'prayer',
  'prayers',
  'namaz',
  'salah',
  'salat',
  'নামাজ',
  'সালাত',
  'dua',
  'doaa',
  'doa',
  'দোয়া',
  'দোআ',
  'এর',
  'ও',
]);

function normalizeSearchText(input: string): string {
  if (!input) return '';
  let text = input.normalize('NFC').toLowerCase();

  // Convert Bengali digits to ASCII digits
  text = text.replace(/[০-৯]/g, (d) => BN_TO_EN_DIGITS[d] ?? d);

  // Strip Arabic diacritics and unify common Arabic letter variants
  text = text
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');

  // Unify frequent Bengali phonetic & spelling variants
  text = text
    .replace(/ী/g, 'ি')
    .replace(/ূ/g, 'ু')
    .replace(/দোআ/g, 'দোয়া')
    .replace(/কোরআন/g, 'কুরআন')
    .replace(/নামায/g, 'নামাজ')
    .replace(/ওযু/g, 'অজু')
    .replace(/রোযা/g, 'রোজা');

  // Replace punctuation and separators with spaces
  text = text.replace(/[-–—()'‘’`".,:;/\\!?।|]+/g, ' ');
  return text.replace(/\s+/g, ' ').trim();
}

function matchesSearchQuery(searchableCorpus: string, rawQuery: string): boolean {
  const nq = normalizeSearchText(rawQuery);
  if (!nq) return false;
  const nc = normalizeSearchText(searchableCorpus);
  if (!nc) return false;

  if (nc.includes(nq)) return true;

  // Compact space-insensitive check for compound transliterations (e.g. yaseen / ya-sin, ayatul kursi)
  const compactQuery = nq.replace(/\s+/g, '');
  if (compactQuery.length >= 3 && nc.replace(/\s+/g, '').includes(compactQuery)) {
    return true;
  }

  const rawTokens = nq.split(' ').filter(Boolean);
  if (rawTokens.length === 0) return false;

  const contentTokens = rawTokens.filter((tok) => !NOISE_TOKENS.has(tok));
  const tokensToMatch = contentTokens.length > 0 ? contentTokens : rawTokens;

  return tokensToMatch.every((tok) => {
    if (/^\d+$/.test(tok)) {
      return new RegExp(`(?:^|\\s)${tok}(?:\\s|$)`).test(nc);
    }
    return nc.includes(tok);
  });
}

const SURAH_SEARCH_ALIASES: Record<number, string> = {
  1: 'fatiha fatihah alhamdu ফাতিহা ফাতেহা সূরা ফাতিহা',
  2: 'baqarah baqara bakara ayatul kursi ayat al kursi amanar rasulu বাকারা বাকারাহ আয়াতুল কুরসি আমানার রাসূল',
  3: 'imran ali imran ইমরান আল ইমরান',
  12: 'yusuf ইউসুফ',
  18: 'kahf kahaf cave jumuah কাহফ কাহাফ গুহা জুমুআহ জুমআ',
  19: 'maryam মারইয়াম মরিয়ম',
  36: 'yaseen yasin ya sin ইয়াসিন ইয়াসীন ইয়াছিন',
  55: 'rahman rahmaan রহমান রাহমান আর রহমান',
  56: 'waqiah waqiya waqia ওয়াকিয়া ওয়াকিয়াহ রিজিক',
  59: 'hashr হাশর শেষ তিন আয়াত',
  67: 'mulk মুলক তাবারাকাল্লাযী কবর',
  78: 'naba amma নাবা আম্মা আমপারা ৩০ পারা',
  97: 'qadr কদর শবে কদর লাইলাতুল কদর',
  103: 'asr আসর',
  108: 'kawthar kausar কাওসার কাউসার',
  109: 'kafirun কাফিরুন',
  112: 'ikhlas ekhlas ইখলাস এখলাস কুল হুওয়াল্লাহু',
  113: 'falaq ফালাক ফালাক্ব',
  114: 'nas naas নাস',
};

const FEATURED_AYAHS = [
  {
    id: 'ayah_kursi',
    surah: 2,
    ayah: 255,
    page: 42,
    titleBn: 'আয়াতুল কুরসি (সূরা আল-বাকারা: ২৫৫)',
    titleEn: 'Ayatul Kursi (Surah Al-Baqarah 2:255)',
    subtitleBn: 'কুরআনের শ্রেষ্ঠতম আয়াত — হেফাজত ও বরকতের বিশেষ আয়াত',
    subtitleEn: 'The Verse of the Throne — Greatest verse of the Holy Quran',
    arabic: 'اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ',
    keywords: 'ayatul kursi ayat al kursi throne verse কুরসি আয়াতুল কুরসী সূরা বাকারা ২৫৫ 255',
  },
  {
    id: 'ayah_amanar_rasulu',
    surah: 2,
    ayah: 285,
    page: 49,
    titleBn: 'আমানার রাসূলু (সূরা আল-বাকারা: ২৮৫-২৮৬)',
    titleEn: 'Amanar Rasulu (Surah Al-Baqarah 2:285-286)',
    subtitleBn: 'রাতে পাঠ করলে সারা রাতের জন্য যথেষ্ট হয়',
    subtitleEn: 'Reciting the last two verses of Al-Baqarah at night suffices the believer',
    arabic: 'آمَنَ الرَّسُولُ بِمَا أُنزِلَ إِلَيْهِ مِن رَّبِّهِ',
    keywords: 'amanar rasulu baqarah 285 286 আমানার রাসূলু সূরা বাকারার শেষ দুই আয়াত',
  },
  {
    id: 'ayah_hashr_last3',
    surah: 59,
    ayah: 22,
    page: 548,
    titleBn: 'সূরা হাশরের শেষ ৩ আয়াত (৫৯:২২-২৪)',
    titleEn: 'Last 3 Verses of Surah Al-Hashr (59:22-24)',
    subtitleBn: 'সকাল-সন্ধ্যা পাঠে ৭০ হাজার ফেরেশতার দোয়া ও মাগফিরাত',
    subtitleEn: 'Recited morning and evening for protection and angelic prayers',
    arabic: 'هُوَ اللَّهُ الَّذِي لَا إِلَٰهَ إِلَّا هُوَ عَالِمُ الْغَيْبِ',
    keywords: 'hashr last 3 verses huwallahullazi সূরা হাশর শেষ তিন আয়াত',
  },
];

const MASALA_CATEGORY_KEYWORDS_EN: Record<string, string> = {
  purity: 'purity cleanliness পবিত্রতা',
  prayer: 'prayer salah salat namaz নামাজ সালাত',
  fasting: 'fasting ramadan roza রোজা রমজান',
  zakat: 'zakat zakah sadaqah charity যাকাত সদকা',
  earnings: 'halal haram finance উপার্জন লেনদেন',
  daily: 'etiquette দৈনন্দিন শিষ্টাচার',
  family: 'family parents পরিবার',
  women: 'women নারী',
};

const MASALA_ITEM_KEYWORDS_EN: Record<string, string> = {
  m_wudu_bleeding: 'wudu ablution bleeding',
  m_wudu_sleep: 'wudu ablution sleep',
  m_ghusl_fard_rules: 'ghusl fard bath purification',
  m_wudu_socks_wipe: 'wudu socks masah',
  m_wudu_vomit: 'wudu vomit',
  m_tayammum_conditions: 'tayammum dry ablution',
  m_wudu_doubt: 'wudu doubt',
  m_touch_quran_without_wudu: 'touch quran without wudu',
  m_salah_delay: 'masbuq late congregation prayer',
  m_sahu_sajdah_rules: 'sahu sajdah forgetfulness prostration',
  m_musafir_kasr: 'musafir qasr traveler shortened prayer',
  m_missed_prayers_qada: 'qada missed prayers',
  m_witr_rules: 'witr qunut',
  m_jumuah_listening_khutbah: 'jumuah friday khutbah',
  m_tahajjud_prayer_rules: 'tahajjud night prayer qiyamul lail rakat time তাহাজ্জুদ',
  m_istikharah_prayer_rules: 'istikharah istikhara guidance prayer ইস্তিখারা ইস্তিখারাহ',
  m_fasting_inhaler: 'inhaler eye drops fasting',
  m_fasting_injection: 'injection insulin fasting',
  m_fasting_forget_eat: 'eat forgetfully fasting',
  m_fasting_toothpaste: 'toothpaste brush fasting',
  m_fasting_kaffarah_rules: 'kaffarah break fast',
  m_zakat_nisab_amount: 'zakat nisab gold silver',
  m_fitrah_who_pays: 'fitrah sadaqatul fitr eid',
  m_interest_bank_dispose: 'bank interest riba',
  m_women_period_salah: 'period menstruation haidh fasting salah',
  m_women_hijab_extent: 'hijab purdah women',
  m_women_nail_polish: 'nail polish wudu ghusl',
};

const RUQYAH_EXTRA_KEYWORDS: Record<string, string> = {
  ruqyah_ayatul_kursi: 'ayatul kursi ayat al kursi surah baqarah 255 protection evil eye sihr আয়াতুল কুরসি কুরসী রুকইয়াহ',
  ruqyah_fatiha: 'surah fatiha shifa healing ফাতিহা শিফা',
  ruqyah_3qul: 'ikhlas falaq nas 3 qul evil eye hasad ইখলাস ফালাক নাস তিন কুল বদনজর',
};

interface SearchablePrayerItem {
  id: string;
  titleBn: string;
  titleEn: string;
  badgeBn: string;
  badgeEn: string;
  summaryBn: string;
  summaryEn: string;
  referenceBn?: string;
  referenceEn?: string;
  targetTab: 'prayer' | 'salah-guide';
  searchCorpus: string;
}

interface SearchableToolItem {
  id: string;
  titleBn: string;
  titleEn: string;
  badgeBn: string;
  badgeEn: string;
  summaryBn: string;
  summaryEn: string;
  targetTab: 'zakat' | 'hijri-calendar' | 'qibla' | 'tasbeeh' | 'prayer';
  searchCorpus: string;
}

const ISLAMIC_TOOLS_INDEX: SearchableToolItem[] = [
  {
    id: 'tool-zakat',
    titleBn: 'যাকাত ও সাদাকাতুল ফিতর ক্যালকুলেটর',
    titleEn: 'Zakat & Fitrah Calculator (2.5% Nisab)',
    badgeBn: 'ক্যালকুলেটর',
    badgeEn: 'Calculator',
    summaryBn: 'স্বর্ণ (ভরি/গ্রাম), রূপা, নগদ টাকা, ব্যাংক ও ব্যবসার পণ্যের নিসাব অনুযায়ী ২.৫% যাকাত ও ফিতরার হিসাব।',
    summaryEn: 'Calculate 2.5% Zakat against Gold/Silver Nisab thresholds, debts, and Fitrah per family member.',
    targetTab: 'zakat',
    searchCorpus: 'zakat zakah fitrah fitra nisab gold silver calculator যাকাত জাকাত ফিতরা ফেতরা সাদাকাতুল ফিতর নিসাব স্বর্ণ রূপা ভরি হিসাব ক্যালকুলেটর',
  },
  {
    id: 'tool-hijri',
    titleBn: 'হিজরি ও ইসলামিক ক্যালেন্ডার',
    titleEn: 'Hijri & Islamic Events Calendar',
    badgeBn: 'ক্যালেন্ডার',
    badgeEn: 'Calendar',
    summaryBn: 'মাসিক হিজরি তারিখ, জুমুআ বার, আইয়ামে বীজের রোজা (১৩-১৫), শবে কদর, রমজান ও ঈদের তারিখ।',
    summaryEn: 'Browse Hijri months with Fridays, Ayyam-e-Biz fasting days (13–15), Ramadan, Laylatul Qadr & Eid dates.',
    targetTab: 'hijri-calendar',
    searchCorpus: 'hijri islamic calendar month date eid ramadan ashura shab e barat qadr ayyam biz হিজরি ক্যালেন্ডার আরবি তারিখ মাস ঈদ রমজান আশুরা শবে কদর আইয়ামে বীজ',
  },
  {
    id: 'tool-qaza',
    titleBn: 'কাজা নামাজ ও মাসিক সালাত ট্র্যাকার',
    titleEn: 'Lifetime Qaza & Prayer Consistency Tracker',
    badgeBn: 'ট্র্যাকার',
    badgeEn: 'Tracker',
    summaryBn: 'দৈনিক ৫ ওয়াক্ত নামাজ রেকর্ড, মাসিক সাফল্য ও বিগত বছরের কাজা নামাজের বছর/মাসভিত্তিক হিসাব।',
    summaryEn: 'Log daily 5 prayers and track lifetime/historical missed Qaza backlog by Waqt.',
    targetTab: 'prayer',
    searchCorpus: 'qaza qada missed prayer tracker namaz count umri কাজা নামাজ কাজা-এ-উমরী ট্র্যাকার হিসাব',
  },
  {
    id: 'tool-qibla',
    titleBn: 'কিবলা কম্পাস (লাইভ কাবা দিক)',
    titleEn: 'Qibla Compass (Live Kaaba Direction)',
    badgeBn: 'কম্পাস',
    badgeEn: 'Compass',
    summaryBn: 'আপনার অবস্থান থেকে পবিত্র মক্কা ও কাবা শরীফের নির্ভুল দিক ও দূরত্ব।',
    summaryEn: 'Real-time Qibla direction compass and distance to Kaaba from your district.',
    targetTab: 'qibla',
    searchCorpus: 'qibla kebla kibla compass kaaba direction কিবলা কেবলা কম্পাস দিক',
  },
  {
    id: 'tool-tasbeeh',
    titleBn: 'ডিজিটাল তাসবীহ ও জিকির কাউন্টার',
    titleEn: 'Digital 3D Tasbeeh & Dhikr Counter',
    badgeBn: 'তাসবীহ',
    badgeEn: 'Tasbeeh',
    summaryBn: 'বাস্তবিক ৩ডি দানা, আজীবন জিকিরের সংখ্যা ও কাস্টম তাসবীহ যুক্ত করার সুবিধা।',
    summaryEn: 'Realistic 3D bead Tasbeeh counter with lifetime Dhikr logs and custom counters.',
    targetTab: 'tasbeeh',
    searchCorpus: 'tasbeeh tasbih dhikr zikir counter তাসবীহ তসবি জিকির কাউন্টার',
  },
];

export const GlobalSearch: React.FC<GlobalSearchProps> = ({ language, onNavigate }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<SearchCategory>('all');
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('noor_quran_recent_searches');
      return saved ? JSON.parse(saved) : ['আল-কাহফ', 'আয়াতুল কুরসি', 'রুকইয়াহ', 'তাহাজ্জুদ'];
    } catch {
      return ['আল-কাহফ', 'আয়াতুল কুরসি', 'রুকইয়াহ', 'তাহাজ্জুদ'];
    }
  });

  const saveToRecent = (q: string) => {
    const clean = q.trim();
    if (!clean) return;
    setRecentSearches((prev) => {
      const filtered = prev.filter((item) => item.toLowerCase() !== clean.toLowerCase());
      const next = [clean, ...filtered].slice(0, 8);
      try {
        localStorage.setItem('noor_quran_recent_searches', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const clearRecent = () => {
    triggerHaptic(10);
    setRecentSearches([]);
    try {
      localStorage.removeItem('noor_quran_recent_searches');
    } catch {
      // ignore
    }
  };

  const popularSearches = [
    { labelBn: 'সূরা আল-কাহফ', labelEn: 'Surah Al-Kahf', query: 'সূরা আল-কাহফ', queryEn: 'Surah Al-Kahf' },
    { labelBn: 'সূরা ইয়াসিন', labelEn: 'Surah Yaseen', query: 'সূরা ইয়াসিন', queryEn: 'Surah Yaseen' },
    { labelBn: 'আয়াতুল কুরসি', labelEn: 'Ayatul Kursi', query: 'আয়াতুল কুরসি', queryEn: 'Ayatul Kursi' },
    { labelBn: 'তাহাজ্জুদ নামাজ', labelEn: 'Tahajjud Prayer', query: 'তাহাজ্জুদ নামাজ', queryEn: 'Tahajjud Prayer' },
    { labelBn: 'যাকাত ও ফিতরা', labelEn: 'Zakat Calculator', query: 'যাকাত', queryEn: 'Zakat' },
    { labelBn: 'হিজরি ক্যালেন্ডার', labelEn: 'Hijri Calendar', query: 'হিজরি ক্যালেন্ডার', queryEn: 'Hijri Calendar' },
    { labelBn: 'ইফতারের দোয়া', labelEn: 'Iftar Dua', query: 'ইফতারের দোয়া', queryEn: 'Iftar Dua' },
    { labelBn: 'পারা ৩০ (আমপারা)', labelEn: 'Juz 30 (Amma)', query: 'পারা ৩০ (আমপারা)', queryEn: 'Juz 30 (Amma)' },
  ];

  // Build searchable Prayer & Nafl index (Tahajjud, Istikharah, Ishraq, Chasht, Witr, Jumuah, Wudu, Ghusl)
  const prayerGuidesList: SearchablePrayerItem[] = useMemo(() => {
    const todayTimes = calculatePrayerTimes(new Date(), {
      name: 'Dhaka',
      nameBn: 'ঢাকা',
      nameAr: 'دكا',
      lat: 23.8103,
      lng: 90.4125,
      country: 'Bangladesh',
    });
    const naflList = getNaflPrayersList(todayTimes, new Date(), language);

    const naflItems: SearchablePrayerItem[] = naflList.map((n) => ({
      id: `nafl-${n.id}`,
      titleBn: n.nameBn,
      titleEn: n.nameEn || n.nameBn,
      badgeBn: n.rakatBn,
      badgeEn: n.rakatEn || n.rakatBn,
      summaryBn: `${n.importanceBn} · ${n.howToPrayBn}`,
      summaryEn: `${n.importanceEn || n.importanceBn} · ${n.howToPrayEn || n.howToPrayBn}`,
      referenceBn: n.hadithReferenceBn,
      referenceEn: n.hadithReferenceEn,
      targetTab: 'prayer',
      searchCorpus: [
        n.id,
        n.nameBn,
        n.nameEn || '',
        n.nameAr,
        n.rakatBn,
        n.rakatEn || '',
        n.importanceBn,
        n.importanceEn || '',
        n.virtueBn,
        n.virtueEn || '',
        n.howToPrayBn,
        n.howToPrayEn || '',
        n.hadithReferenceBn,
        n.hadithReferenceEn || '',
        n.id === 'tahajjud' ? 'tahajjud prayer night prayer qiyamul lail তাহাজ্জুদ নামাজ কিয়ামুল লাইল' : '',
        n.id === 'salat_istikharah' ? 'istikharah istikhara prayer dua decision ইস্তিখারা ইস্তিখারাহ নামাজ দোয়া' : '',
        n.id === 'salat_tasbeeh' ? 'tasbeeh tasbih তাসবীহ নামাজ' : '',
      ].join(' '),
    }));

    const waqtItems: SearchablePrayerItem[] = SALAH_RAKAT_TABLE.map((w) => ({
      id: `waqt-${w.waqtEn.toLowerCase()}`,
      titleBn: `${w.waqtBn} নামাজের রাকাত ও নিয়ম (${toBn(w.total)} রাকাত)`,
      titleEn: `${w.waqtEn} Prayer Rakats (${w.total} Rakats)`,
      badgeBn: `${toBn(w.total)} রাকাত`,
      badgeEn: `${w.total} Rakats`,
      summaryBn: w.breakdown.map((b) => `${b.label}: ${toBn(b.rakat)}`).join(' · '),
      summaryEn: w.breakdown.map((b) => `${b.label} (${b.rakat})`).join(' · '),
      targetTab: 'salah-guide',
      searchCorpus: `${w.waqtBn} ${w.waqtEn} ${w.total} ${toBn(w.total)} rakat রাকাত নামাজ শিক্ষা salah guide ${w.breakdown.map((b) => b.label).join(' ')}`,
    }));

    const purificationItems: SearchablePrayerItem[] = [
      {
        id: 'guide-wudu',
        titleBn: 'অজু করার সঠিক নিয়ম, ফরজ ও সুন্নত',
        titleEn: 'How to Perform Wudu (Ablution Rules & Breakers)',
        badgeBn: `${toBn(WUDU_RULES.fardCount)} ফরজ`,
        badgeEn: `${WUDU_RULES.fardCount} Fard`,
        summaryBn: WUDU_RULES.fardList.join(' '),
        summaryEn: 'Washing face, arms to elbows, wiping head, and washing feet to ankles.',
        targetTab: 'salah-guide',
        searchCorpus: `অজু ওযু ওজু ভঙ্গের কারণ পবিত্রতা wudu ablution fard sunnah ${WUDU_RULES.fardList.join(' ')} ${WUDU_RULES.breakers.join(' ')}`,
      },
      {
        id: 'guide-ghusl',
        titleBn: 'ফরজ গোসলের নিয়ম ও ৩টি ফরজ কাজ',
        titleEn: 'Fard Ghusl Rules (Purification Bath)',
        badgeBn: `${toBn(GHUSL_RULES.fardCount)} ফরজ`,
        badgeEn: `${GHUSL_RULES.fardCount} Fard`,
        summaryBn: GHUSL_RULES.fardList.join(' '),
        summaryEn: 'Rinsing mouth thoroughly, rinsing nostrils, and pouring water over the entire body.',
        targetTab: 'salah-guide',
        searchCorpus: `গোসল ফরজ গোসল পবিত্রতা ghusl bath purification ${GHUSL_RULES.fardList.join(' ')}`,
      },
    ];

    return [...naflItems, ...waqtItems, ...purificationItems];
  }, [language]);

  // Normalized search query
  const trimmed = searchQuery.trim();

  // Search results
  const results = useMemo(() => {
    if (!trimmed) {
      return {
        tools: [],
        quran: [],
        prayers: [],
        hadiths: [],
        duas: [],
        ruqyah: [],
        masalas: [],
        total: 0,
      };
    }

    const matchedTools = ISLAMIC_TOOLS_INDEX.filter((tool) =>
      matchesSearchQuery(tool.searchCorpus, trimmed)
    );

    // 1. Quran Ayahs, Surahs and Juz
    const matchedAyahs = FEATURED_AYAHS.filter((a) =>
      matchesSearchQuery(`${a.titleBn} ${a.titleEn} ${a.subtitleBn} ${a.subtitleEn} ${a.arabic} ${a.keywords}`, trimmed)
    );

    const matchedSurahs = SURAH_LIST.filter((s) => {
      const alias = SURAH_SEARCH_ALIASES[s.number] || '';
      const corpus = [
        s.number.toString(),
        toBn(s.number),
        `surah ${s.nameEnglish}`,
        `সূরা ${s.nameBangla}`,
        s.nameBangla,
        s.nameEnglish,
        s.nameArabic,
        s.englishTranslation,
        s.revelationType,
        s.revelationTypeBn,
        alias,
      ].join(' ');
      return matchesSearchQuery(corpus, trimmed);
    });

    const matchedJuz = JUZ_LIST.filter((j) => {
      const extraAlias =
        j.number === 30
          ? 'আমপারা ampara আম্মা amma juz 30 para 30 পারা ৩০'
          : '';
      const corpus = [
        j.number.toString(),
        toBn(j.number),
        `juz ${j.number}`,
        `para ${j.number}`,
        `পারা ${j.number}`,
        `পারা ${toBn(j.number)}`,
        j.nameBangla,
        j.nameEnglish,
        j.nameArabic,
        extraAlias,
      ].join(' ');
      return matchesSearchQuery(corpus, trimmed);
    });

    // 2. Prayers, Nafl & Salah Guides
    const matchedPrayers = prayerGuidesList.filter((p) =>
      matchesSearchQuery(p.searchCorpus, trimmed)
    );

    // 3. Hadiths
    const matchedHadiths = HADITHS_LIST.filter((h) => {
      const corpus = [
        h.titleBn,
        h.categoryBn,
        h.category,
        h.translationBn,
        h.translationEn || '',
        h.explanationBn || '',
        h.narratorBn || '',
        h.sourceBn || '',
        h.source || '',
        h.arabic || '',
      ].join(' ');
      return matchesSearchQuery(corpus, trimmed);
    });

    // 4. Duas & Azkar
    const matchedDuas = DUAS_LIST.filter((d) => {
      const corpus = [
        d.titleBn,
        d.title || '',
        d.transliterationBn || '',
        d.translationBn,
        d.translationEn || '',
        d.benefitsBn || '',
        d.categoryBn || '',
        d.category || '',
        d.referenceBn || '',
        d.reference || '',
        d.arabic || '',
      ].join(' ');
      return matchesSearchQuery(corpus, trimmed);
    });

    // 5. Masala & Fiqh
    const matchedMasalas = MASALAS_LIST.filter((m) => {
      const extraCatEn = MASALA_CATEGORY_KEYWORDS_EN[m.category] || '';
      const extraItemEn = MASALA_ITEM_KEYWORDS_EN[m.id] || '';
      const corpus = [
        m.questionBn,
        m.answerBn,
        m.categoryBn,
        m.category,
        m.references.join(' '),
        m.madhabNote || '',
        extraCatEn,
        extraItemEn,
      ].join(' ');
      return matchesSearchQuery(corpus, trimmed);
    });

    // 6. Ruqyah Shar'iyyah
    const matchedRuqyah = RUQYAH_ITEMS.filter((r) => {
      const extraKeywords = RUQYAH_EXTRA_KEYWORDS[r.id] || '';
      const corpus = [
        r.titleBn || '',
        r.transliterationBn || '',
        r.translationBn || '',
        r.purposeBn || '',
        r.source || '',
        r.arabic || '',
        'ruqyah healing protection black magic evil eye রুকইয়াহ',
        extraKeywords,
      ].join(' ');
      return matchesSearchQuery(corpus, trimmed);
    });

    const quranCombined = [
      ...matchedAyahs.map((a) => ({ type: 'ayah' as const, data: a })),
      ...matchedSurahs.map((s) => ({ type: 'surah' as const, data: s })),
      ...matchedJuz.map((j) => ({ type: 'juz' as const, data: j })),
    ];

    const total =
      matchedTools.length +
      quranCombined.length +
      matchedPrayers.length +
      matchedHadiths.length +
      matchedDuas.length +
      matchedRuqyah.length +
      matchedMasalas.length;

    return {
      tools: matchedTools,
      quran: quranCombined,
      prayers: matchedPrayers,
      hadiths: matchedHadiths,
      duas: matchedDuas,
      ruqyah: matchedRuqyah,
      masalas: matchedMasalas,
      total,
    };
  }, [trimmed, prayerGuidesList]);

  const visibleTotal = useMemo(() => {
    switch (selectedCategory) {
      case 'quran':
        return results.quran.length;
      case 'prayer':
        return results.prayers.length;
      case 'hadith':
        return results.hadiths.length;
      case 'dua':
        return results.duas.length;
      case 'ruqyah':
        return results.ruqyah.length;
      case 'masala':
        return results.masalas.length;
      default:
        return results.total;
    }
  }, [selectedCategory, results]);

  return (
    <div className="pb-32 pt-2 px-3 sm:px-4 max-w-2xl mx-auto space-y-4 text-[#123234] dark:text-slate-100">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold tracking-tight text-[#083B40] dark:text-white flex items-center gap-2">
          <Search className="w-5 h-5 text-[#0F5F62] dark:text-[#B9E2DD]" />
          <span>{language === 'bn' ? 'সমন্বিত ইসলামিক অনুসন্ধান' : 'Unified Islamic Search'}</span>
        </h2>
        <p className="text-xs text-[#4A6B6D] dark:text-slate-400 mt-0.5">
          {language === 'bn'
            ? 'কুরআনের ১১৪ সূরা, ৩০ পারা, নামাজ, সহীহ হাদিস, দোআ ও মাসআলা খুঁজুন'
            : 'Search across 114 Surahs, 30 Juz, Prayers, Hadiths, Duas, and Fiqh'}
        </p>
      </div>

      {/* Search Input Bar */}
      <div className="relative">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD] absolute left-3.5 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              language === 'bn'
                ? 'সূরা, পারা, নামাজ, হাদিস, দোআ বা মাসআলা লিখুন...'
                : 'Search Surah, Juz, Prayer, Hadith, Dua, or Masala...'
            }
            className="w-full pl-10 pr-10 py-3 rounded-2xl bg-white dark:bg-[#083B40]/60 border border-[#CBE5E2] dark:border-[#13545A] shadow-xs text-xs sm:text-sm text-[#083B40] dark:text-white placeholder-[#4A6B6D]/70 dark:placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F5F62] transition-all"
            autoFocus
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                setSearchQuery('');
              }}
              aria-label={language === 'bn' ? 'অনুসন্ধান মুছুন' : 'Clear search'}
              className="absolute right-3 w-6 h-6 rounded-full bg-[#F3FAF9] dark:bg-[#0C454B] flex items-center justify-center text-[#4A6B6D] hover:text-[#083B40] dark:text-slate-300 dark:hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            setSelectedCategory('all');
          }}
          className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 cursor-pointer ${
            selectedCategory === 'all'
              ? 'bg-[#0F5F62] text-white shadow-xs'
              : 'bg-[#F3FAF9] dark:bg-[#083B40] text-[#123234] dark:text-slate-200 border border-[#B9E2DD]/60 dark:border-[#0F5F62]/60'
          }`}
        >
          {language === 'bn' ? 'সকল বিষয়' : 'All Topics'}
          {trimmed ? ` (${language === 'bn' ? toBn(results.total) : results.total})` : ''}
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            setSelectedCategory('quran');
          }}
          className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 cursor-pointer ${
            selectedCategory === 'quran'
              ? 'bg-[#0F5F62] text-white shadow-xs'
              : 'bg-[#F3FAF9] dark:bg-[#083B40] text-[#123234] dark:text-slate-200 border border-[#B9E2DD]/60 dark:border-[#0F5F62]/60'
          }`}
        >
          {language === 'bn' ? 'কুরআন' : 'Quran'}
          <span className="opacity-80 text-[10px] ml-1">
            {trimmed
              ? `(${language === 'bn' ? toBn(results.quran.length) : results.quran.length})`
              : `(${language === 'bn' ? toBn(SURAH_LIST.length) : SURAH_LIST.length})`}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            setSelectedCategory('prayer');
          }}
          className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 cursor-pointer ${
            selectedCategory === 'prayer'
              ? 'bg-[#0F5F62] text-white shadow-xs'
              : 'bg-[#F3FAF9] dark:bg-[#083B40] text-[#123234] dark:text-slate-200 border border-[#B9E2DD]/60 dark:border-[#0F5F62]/60'
          }`}
        >
          {language === 'bn' ? 'নামাজ ও নফল' : 'Prayer & Nafl'}
          <span className="opacity-80 text-[10px] ml-1">
            {trimmed
              ? `(${language === 'bn' ? toBn(results.prayers.length) : results.prayers.length})`
              : `(${language === 'bn' ? toBn(prayerGuidesList.length) : prayerGuidesList.length})`}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            setSelectedCategory('dua');
          }}
          className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 cursor-pointer ${
            selectedCategory === 'dua'
              ? 'bg-[#0F5F62] text-white shadow-xs'
              : 'bg-[#F3FAF9] dark:bg-[#083B40] text-[#123234] dark:text-slate-200 border border-[#B9E2DD]/60 dark:border-[#0F5F62]/60'
          }`}
        >
          {language === 'bn' ? 'দোআ ও জিকির' : 'Dua & Azkar'}
          <span className="opacity-80 text-[10px] ml-1">
            {trimmed
              ? `(${language === 'bn' ? toBn(results.duas.length) : results.duas.length})`
              : `(${language === 'bn' ? toBn(DUAS_LIST.length) : DUAS_LIST.length})`}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            setSelectedCategory('hadith');
          }}
          className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 cursor-pointer ${
            selectedCategory === 'hadith'
              ? 'bg-[#0F5F62] text-white shadow-xs'
              : 'bg-[#F3FAF9] dark:bg-[#083B40] text-[#123234] dark:text-slate-200 border border-[#B9E2DD]/60 dark:border-[#0F5F62]/60'
          }`}
        >
          {language === 'bn' ? 'হাদিস' : 'Hadith'}
          <span className="opacity-80 text-[10px] ml-1">
            {trimmed
              ? `(${language === 'bn' ? toBn(results.hadiths.length) : results.hadiths.length})`
              : `(${language === 'bn' ? toBn(HADITHS_LIST.length) : HADITHS_LIST.length})`}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            setSelectedCategory('ruqyah');
          }}
          className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 cursor-pointer ${
            selectedCategory === 'ruqyah'
              ? 'bg-[#0F5F62] text-white shadow-xs'
              : 'bg-[#F3FAF9] dark:bg-[#083B40] text-[#123234] dark:text-slate-200 border border-[#B9E2DD]/60 dark:border-[#0F5F62]/60'
          }`}
        >
          {language === 'bn' ? 'রুকইয়াহ' : 'Ruqyah'}
          <span className="opacity-80 text-[10px] ml-1">
            {trimmed
              ? `(${language === 'bn' ? toBn(results.ruqyah.length) : results.ruqyah.length})`
              : `(${language === 'bn' ? toBn(RUQYAH_ITEMS.length) : RUQYAH_ITEMS.length})`}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            setSelectedCategory('masala');
          }}
          className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 cursor-pointer ${
            selectedCategory === 'masala'
              ? 'bg-[#0F5F62] text-white shadow-xs'
              : 'bg-[#F3FAF9] dark:bg-[#083B40] text-[#123234] dark:text-slate-200 border border-[#B9E2DD]/60 dark:border-[#0F5F62]/60'
          }`}
        >
          {language === 'bn' ? 'জরুরি মাসআলা' : 'Masala & Fiqh'}
          <span className="opacity-80 text-[10px] ml-1">
            {trimmed
              ? `(${language === 'bn' ? toBn(results.masalas.length) : results.masalas.length})`
              : `(${language === 'bn' ? toBn(MASALAS_LIST.length) : MASALAS_LIST.length})`}
          </span>
        </button>
      </div>

      {/* Category Content when not searching */}
      {!trimmed && (
        <div className="space-y-4 pt-1">
          {/* Recent Searches */}
          {recentSearches.length > 0 && selectedCategory === 'all' && (
            <div className="space-y-2 p-3 rounded-2xl bg-white dark:bg-[#083B40]/40 border border-[#B9E2DD]/60 dark:border-[#0F5F62]/60">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#123234] dark:text-white flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-[#0F5F62] dark:text-[#B9E2DD]" />
                  <span>{language === 'bn' ? 'সাম্প্রতিক অনুসন্ধান' : 'Recent Searches'}</span>
                </span>
                <button
                  type="button"
                  onClick={clearRecent}
                  className="text-[10px] text-slate-400 hover:text-red-500 transition-colors cursor-pointer"
                >
                  {language === 'bn' ? 'মুছে ফেলুন' : 'Clear'}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {recentSearches.map((term, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      setSearchQuery(term);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#F3FAF9] dark:bg-[#083B40] text-xs font-medium text-[#123234] dark:text-slate-200 hover:bg-[#B9E2DD]/30 transition-colors cursor-pointer border border-[#B9E2DD]/50"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ALL TOPICS VIEW */}
          {selectedCategory === 'all' && (
            <div className="space-y-3">
              <span className="text-xs font-bold text-[#123234] dark:text-slate-300 block">
                {language === 'bn' ? 'জনপ্রিয় অনুসন্ধানসমূহ:' : 'Popular Searches:'}
              </span>
              <div className="flex flex-wrap gap-2">
                {popularSearches.map((p, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      const q = language === 'bn' ? p.query : p.queryEn;
                      setSearchQuery(q);
                      saveToRecent(q);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#083B40]/40 border border-[#B9E2DD]/60 dark:border-[#0F5F62]/60 text-xs font-medium text-[#123234] dark:text-[#B9E2DD] hover:border-[#0F5F62] hover:bg-[#F3FAF9] transition-all flex items-center gap-1 cursor-pointer shadow-2xs"
                  >
                    <span>{language === 'bn' ? p.labelBn : p.labelEn}</span>
                    <ArrowUpRight className="w-3 h-3 text-slate-400" />
                  </button>
                ))}
              </div>

              {/* Quick Category Gateway Cards */}
              <div className="pt-3 grid grid-cols-2 gap-2.5">
                <div
                  onClick={() => {
                    triggerHaptic(15);
                    setSelectedCategory('quran');
                  }}
                  className="p-3.5 rounded-2xl bg-white dark:bg-[#083B40]/50 border border-[#CBE5E2] dark:border-[#13545A] hover:border-[#0F5F62] transition-all cursor-pointer group shadow-2xs"
                >
                  <div className="w-8 h-8 rounded-xl bg-[#F3FAF9] dark:bg-[#0C454B] text-[#0F5F62] dark:text-[#B9E2DD] flex items-center justify-center mb-2">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <h4 className="text-xs font-bold text-[#083B40] dark:text-white group-hover:text-[#0F5F62] transition-colors">
                    {language === 'bn' ? 'কুরআনুল কারীম' : 'Holy Quran'}
                  </h4>
                  <p className="text-[10px] text-[#4A6B6D] dark:text-slate-400 mt-0.5">
                    {language === 'bn' ? '১১৪ সূরা ও ৩০ পারা' : '114 Surahs & 30 Juz'}
                  </p>
                </div>

                <div
                  onClick={() => {
                    triggerHaptic(15);
                    setSelectedCategory('prayer');
                  }}
                  className="p-3.5 rounded-2xl bg-white dark:bg-[#083B40]/50 border border-[#CBE5E2] dark:border-[#13545A] hover:border-[#0F5F62] transition-all cursor-pointer group shadow-2xs"
                >
                  <div className="w-8 h-8 rounded-xl bg-[#F3FAF9] dark:bg-[#0C454B] text-[#0F5F62] dark:text-[#B9E2DD] flex items-center justify-center mb-2">
                    <Clock className="w-4 h-4" />
                  </div>
                  <h4 className="text-xs font-bold text-[#083B40] dark:text-white group-hover:text-[#0F5F62] transition-colors">
                    {language === 'bn' ? 'নামাজ ও নফল সালাত' : 'Prayer & Nafl Guide'}
                  </h4>
                  <p className="text-[10px] text-[#4A6B6D] dark:text-slate-400 mt-0.5">
                    {language === 'bn' ? 'তাহাজ্জুদ, ইস্তিখারা ও রাকাত' : 'Tahajjud, Istikharah & Rakats'}
                  </p>
                </div>

                <div
                  onClick={() => {
                    triggerHaptic(15);
                    setSelectedCategory('dua');
                  }}
                  className="p-3.5 rounded-2xl bg-white dark:bg-[#083B40]/50 border border-[#CBE5E2] dark:border-[#13545A] hover:border-[#0F5F62] transition-all cursor-pointer group shadow-2xs"
                >
                  <div className="w-8 h-8 rounded-xl bg-[#F3FAF9] dark:bg-[#0C454B] text-[#0F5F62] dark:text-[#B9E2DD] flex items-center justify-center mb-2">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <h4 className="text-xs font-bold text-[#083B40] dark:text-white group-hover:text-[#0F5F62] transition-colors">
                    {language === 'bn' ? 'দৈনন্দিন মাসনূন দোআ' : 'Masnoon Duas'}
                  </h4>
                  <p className="text-[10px] text-[#4A6B6D] dark:text-slate-400 mt-0.5">
                    {language === 'bn' ? 'ইফতার, ইস্তিখারা ও আজকার' : 'Iftar, Istikharah & Azkar'}
                  </p>
                </div>

                <div
                  onClick={() => {
                    triggerHaptic(15);
                    setSelectedCategory('masala');
                  }}
                  className="p-3.5 rounded-2xl bg-white dark:bg-[#083B40]/50 border border-[#CBE5E2] dark:border-[#13545A] hover:border-[#0F5F62] transition-all cursor-pointer group shadow-2xs"
                >
                  <div className="w-8 h-8 rounded-xl bg-[#F3FAF9] dark:bg-[#0C454B] text-[#0F5F62] dark:text-[#B9E2DD] flex items-center justify-center mb-2">
                    <HelpCircle className="w-4 h-4" />
                  </div>
                  <h4 className="text-xs font-bold text-[#083B40] dark:text-white group-hover:text-[#0F5F62] transition-colors">
                    {language === 'bn' ? 'প্রয়োজনীয় ফিকহি মাসআলা' : 'Fiqh Masala'}
                  </h4>
                  <p className="text-[10px] text-[#4A6B6D] dark:text-slate-400 mt-0.5">
                    {language === 'bn' ? 'সালাত, রোজা ও যাকাতের বিধান' : 'Verified Islamic rulings'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* QURAN BROWSE VIEW */}
          {selectedCategory === 'quran' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#083B40] dark:text-white flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD]" />
                  <span>{language === 'bn' ? 'পবিত্র কুরআনুল কারীম (১১৪টি সূরা)' : 'Holy Quran (114 Surahs)'}</span>
                </h3>
                <span className="text-[11px] text-[#4A6B6D] dark:text-slate-400">
                  {language === 'bn' ? 'যেকোনো সূরা ক্লিক করে পড়ুন' : 'Tap any Surah to read'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 max-h-[65vh] overflow-y-auto pr-1">
                {SURAH_LIST.map((s) => (
                  <div
                    key={`browse-surah-${s.number}`}
                    onClick={() => {
                      triggerHaptic(15);
                      onNavigate('quran', { surah: s.number, ayah: 1, page: s.pageStart });
                    }}
                    className="p-3 rounded-2xl bg-white dark:bg-[#083B40]/50 border border-[#CBE5E2] dark:border-[#13545A] hover:border-[#0F5F62] transition-all cursor-pointer flex items-center justify-between shadow-2xs group"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-xl bg-[#F3FAF9] dark:bg-[#0C454B] text-[#0F5F62] dark:text-[#B9E2DD] flex items-center justify-center font-mono font-bold text-xs shrink-0">
                        {language === 'bn' ? toBn(s.number) : s.number}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs sm:text-sm font-bold text-[#083B40] dark:text-white group-hover:text-[#0F5F62] transition-colors">
                            {language === 'bn' ? `সূরা ${s.nameBangla}` : `Surah ${s.nameEnglish}`}
                          </h4>
                          <span className="text-[10px] px-1.5 py-0.2 rounded-md bg-[#F3FAF9] dark:bg-[#0C454B] text-[#0F5F62] dark:text-[#B9E2DD] font-semibold">
                            {s.revelationType === 'Meccan'
                              ? (language === 'bn' ? 'মাক্কী' : 'Meccan')
                              : (language === 'bn' ? 'মাদানী' : 'Medinan')}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#4A6B6D] dark:text-slate-400 mt-0.5">
                          {language === 'bn'
                            ? `${toBn(s.numberOfAyahs)} আয়াত · পৃষ্ঠা ${toBn(s.pageStart)} · পারা ${toBn(s.juzStart)}`
                            : `${s.numberOfAyahs} verses · Page ${s.pageStart} · Juz ${s.juzStart}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-arabic text-base font-bold text-[#0F5F62] dark:text-[#B9E2DD]" dir="rtl">
                        {s.nameArabic}
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#4A6B6D] group-hover:translate-x-1 transition-transform" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* PRAYER & NAFL BROWSE VIEW */}
          {selectedCategory === 'prayer' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#083B40] dark:text-white flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD]" />
                  <span>{language === 'bn' ? 'নামাজ ও নফল সালাতের নিয়মাবলি' : 'Prayer & Nafl Salah Guides'}</span>
                </h3>
                <span className="text-[11px] text-[#4A6B6D] dark:text-slate-400">
                  {language === 'bn' ? `${toBn(prayerGuidesList.length)}টি বিষয়` : `${prayerGuidesList.length} guides`}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 max-h-[65vh] overflow-y-auto pr-1">
                {prayerGuidesList.map((p) => (
                  <div
                    key={`browse-${p.id}`}
                    onClick={() => {
                      triggerHaptic(15);
                      onNavigate(p.targetTab);
                    }}
                    className="p-3.5 rounded-2xl bg-white dark:bg-[#083B40]/50 border border-[#CBE5E2] dark:border-[#13545A] hover:border-[#0F5F62] transition-all cursor-pointer space-y-1.5 shadow-2xs group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs sm:text-sm font-bold text-[#083B40] dark:text-white group-hover:text-[#0F5F62] transition-colors">
                        {language === 'bn' ? p.titleBn : p.titleEn}
                      </h4>
                      <span className="text-[10px] px-2 py-0.5 rounded-lg bg-[#F3FAF9] dark:bg-[#0C454B] text-[#0F5F62] dark:text-[#B9E2DD] font-bold shrink-0">
                        {language === 'bn' ? p.badgeBn : p.badgeEn}
                      </span>
                    </div>
                    <p className="text-xs text-[#4A6B6D] dark:text-slate-300 leading-relaxed line-clamp-2">
                      {language === 'bn' ? p.summaryBn : p.summaryEn}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* HADITH BROWSE VIEW */}
          {selectedCategory === 'hadith' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#083B40] dark:text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD]" />
                  <span>{language === 'bn' ? 'সহীহ হাদিস সম্ভার' : 'Authentic Hadith Collection'}</span>
                </h3>
                <span className="text-[11px] text-[#4A6B6D] dark:text-slate-400">
                  {language === 'bn' ? `${toBn(HADITHS_LIST.length)}টি হাদিস` : `${HADITHS_LIST.length} hadiths`}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 max-h-[65vh] overflow-y-auto pr-1">
                {HADITHS_LIST.map((h) => (
                  <div
                    key={`browse-hadith-${h.id}`}
                    onClick={() => {
                      triggerHaptic(15);
                      onNavigate('hadith');
                    }}
                    className="p-3.5 rounded-2xl bg-white dark:bg-[#083B40]/50 border border-[#CBE5E2] dark:border-[#13545A] hover:border-[#0F5F62] transition-all cursor-pointer space-y-2 shadow-2xs group"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-[#0F5F62] dark:text-[#B9E2DD]">
                        {language === 'bn' ? h.sourceBn : (h.source || h.sourceBn)}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold text-[10px]">
                        {language === 'bn' ? (h.gradeBn || 'সহিহ') : (h.grade || 'Sahih')}
                      </span>
                    </div>
                    {h.arabic && (
                      <p className="font-arabic text-sm text-[#083B40] dark:text-slate-100 text-right leading-loose" dir="rtl">
                        {normalizeQuranArabic(h.arabic)}
                      </p>
                    )}
                    <p className="text-xs text-[#123234] dark:text-slate-200 leading-relaxed">
                      "{language === 'bn' ? h.translationBn : (h.translationEn || h.translationBn)}"
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* DUA BROWSE VIEW */}
          {selectedCategory === 'dua' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#083B40] dark:text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD]" />
                  <span>{language === 'bn' ? 'দৈনন্দিন মাসনূন দোআ ও জিকির' : 'Masnoon Duas & Daily Azkar'}</span>
                </h3>
                <span className="text-[11px] text-[#4A6B6D] dark:text-slate-400">
                  {language === 'bn' ? `${toBn(DUAS_LIST.length)}টি দোআ` : `${DUAS_LIST.length} duas`}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 max-h-[65vh] overflow-y-auto pr-1">
                {DUAS_LIST.map((d) => (
                  <div
                    key={`browse-dua-${d.id}`}
                    onClick={() => {
                      triggerHaptic(15);
                      onNavigate('dua');
                    }}
                    className="p-3.5 rounded-2xl bg-white dark:bg-[#083B40]/50 border border-[#CBE5E2] dark:border-[#13545A] hover:border-[#0F5F62] transition-all cursor-pointer space-y-1.5 shadow-2xs group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs sm:text-sm font-bold text-[#083B40] dark:text-white group-hover:text-[#0F5F62] transition-colors">
                        {language === 'bn' ? d.titleBn : (d.title || d.titleBn)}
                      </h4>
                      <span className="text-[10px] text-[#4A6B6D] dark:text-slate-400 shrink-0">
                        {language === 'bn' ? d.referenceBn : d.reference}
                      </span>
                    </div>

                    <p className="font-uthmani text-sm text-[#0F5F62] dark:text-[#B9E2DD] font-normal text-right py-1 leading-relaxed" dir="rtl">
                      {normalizeQuranArabic(d.arabic)}
                    </p>

                    <p className="text-xs text-[#4A6B6D] dark:text-slate-300">
                      {language === 'bn' ? d.translationBn : (d.translationEn || d.translationBn)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* RUQYAH BROWSE VIEW */}
          {selectedCategory === 'ruqyah' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#083B40] dark:text-white flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD]" />
                  <span>{language === 'bn' ? 'রুকইয়াহ শারইয়াহ' : 'Ruqyah Shar’iyyah'}</span>
                </h3>
                <span className="text-[11px] text-[#4A6B6D] dark:text-slate-400">
                  {language === 'bn' ? `${toBn(RUQYAH_ITEMS.length)}টি পাঠ` : `${RUQYAH_ITEMS.length} items`}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 max-h-[65vh] overflow-y-auto pr-1">
                {RUQYAH_ITEMS.map((r) => (
                  <div
                    key={`browse-ruqyah-${r.id}`}
                    onClick={() => {
                      triggerHaptic(15);
                      onNavigate('ruqyah');
                    }}
                    className="p-3.5 rounded-2xl bg-white dark:bg-[#083B40]/50 border border-[#CBE5E2] dark:border-[#13545A] hover:border-[#0F5F62] transition-all cursor-pointer space-y-1.5 shadow-2xs group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs sm:text-sm font-bold text-[#083B40] dark:text-white group-hover:text-[#0F5F62] transition-colors">
                        {r.titleBn}
                      </h4>
                      <span className="text-[10px] text-[#4A6B6D] dark:text-slate-400 shrink-0">
                        {r.source}
                      </span>
                    </div>
                    <p className="font-uthmani text-sm text-[#0F5F62] dark:text-[#B9E2DD] font-normal text-right line-clamp-1" dir="rtl">
                      {normalizeQuranArabic(r.arabic)}
                    </p>
                    <p className="text-xs text-[#4A6B6D] dark:text-slate-300 line-clamp-2">
                      {r.translationBn}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* MASALA BROWSE VIEW */}
          {selectedCategory === 'masala' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#083B40] dark:text-white flex items-center gap-1.5">
                  <HelpCircle className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD]" />
                  <span>{language === 'bn' ? 'প্রয়োজনীয় ফিকহি মাসআলা' : 'Fiqh Masala & Rulings'}</span>
                </h3>
                <span className="text-[11px] text-[#4A6B6D] dark:text-slate-400">
                  {language === 'bn' ? `${toBn(MASALAS_LIST.length)}টি মাসআলা` : `${MASALAS_LIST.length} masalas`}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 max-h-[65vh] overflow-y-auto pr-1">
                {MASALAS_LIST.map((m) => (
                  <div
                    key={`browse-masala-${m.id}`}
                    onClick={() => {
                      triggerHaptic(15);
                      onNavigate('masala');
                    }}
                    className="p-3.5 rounded-2xl bg-white dark:bg-[#083B40]/50 border border-[#CBE5E2] dark:border-[#13545A] hover:border-[#0F5F62] transition-all cursor-pointer space-y-1.5 shadow-2xs group"
                  >
                    <h4 className="text-xs sm:text-sm font-bold text-[#083B40] dark:text-white group-hover:text-[#0F5F62] transition-colors">
                      {m.questionBn}
                    </h4>
                    <p className="text-xs text-[#4A6B6D] dark:text-slate-300 leading-relaxed">
                      {m.answerBn}
                    </p>
                    <span className="text-[10px] text-[#0F5F62] dark:text-[#B9E2DD] font-semibold block pt-0.5">
                      {language === 'bn' ? `দলিল: ${m.references.join(', ')}` : `Reference: ${m.references.join(', ')}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Search Results Display */}
      {trimmed && (
        <div className="space-y-4 pt-1">
          {visibleTotal === 0 ? (
            <div className="py-14 text-center space-y-3">
              <div className="w-10 h-10 rounded-2xl bg-[#F3FAF9] dark:bg-[#0C454B] text-[#0F5F62] dark:text-[#B9E2DD] flex items-center justify-center mx-auto">
                <Search className="w-5 h-5" />
              </div>
              <p className="text-sm font-bold text-[#083B40] dark:text-white">
                {language === 'bn'
                  ? `"${searchQuery}" সংক্রান্ত কিছু পাওয়া যায়নি`
                  : `No results found for "${searchQuery}"`}
              </p>
              <p className="text-xs text-[#4A6B6D] dark:text-slate-400">
                {selectedCategory !== 'all' && results.total > 0
                  ? language === 'bn'
                    ? `এই বিভাগে কোনো ফলাফল নেই, তবে অন্যান্য বিভাগে ${toBn(results.total)}টি ফলাফল রয়েছে।`
                    : `No matches in this tab, but ${results.total} results exist in All Topics.`
                  : language === 'bn'
                  ? 'বানান পরিবর্তন করে অন্য শব্দ দিয়ে অনুসন্ধান করার চেষ্টা করুন।'
                  : 'Try searching with different keywords or spelling.'}
              </p>
              {selectedCategory !== 'all' && results.total > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className="px-4 py-1.5 rounded-xl bg-[#0F5F62] text-white text-xs font-bold cursor-pointer"
                >
                  {language === 'bn' ? 'সকল বিষয়ে দেখুন' : 'View All Topics'}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* 0. Islamic Tools & Calculators Results */}
              {selectedCategory === 'all' && results.tools.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-[#083B40] dark:text-slate-200">
                    <span className="flex items-center gap-1.5">
                      <Calculator className="w-3.5 h-3.5 text-[#0F5F62] dark:text-[#B9E2DD]" />
                      <span>{language === 'bn' ? 'ইসলামিক টুলস ও ক্যালকুলেটর' : 'Islamic Tools & Utilities'}</span>
                    </span>
                    <span className="text-[#4A6B6D] dark:text-slate-400 text-[11px]">
                      {language === 'bn'
                        ? `${toBn(results.tools.length)}টি ফলাফল`
                        : `${results.tools.length} results`}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    {results.tools.map((tool) => (
                      <div
                        key={tool.id}
                        onClick={() => {
                          triggerHaptic(15);
                          saveToRecent(searchQuery);
                          onNavigate(tool.targetTab);
                        }}
                        className="p-3.5 rounded-2xl bg-[#F3FAF9] dark:bg-[#083B40]/70 border border-[#0F5F62]/40 dark:border-[#B9E2DD]/30 hover:border-[#0F5F62] transition-all cursor-pointer flex items-center justify-between gap-2 shadow-2xs group"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-[#0F5F62] text-white flex items-center justify-center shrink-0">
                            {tool.targetTab === 'hijri-calendar' ? (
                              <Calendar className="w-4 h-4" />
                            ) : tool.targetTab === 'zakat' ? (
                              <Calculator className="w-4 h-4" />
                            ) : (
                              <Sparkles className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h4 className="text-xs sm:text-sm font-bold text-[#083B40] dark:text-white group-hover:text-[#0F5F62] transition-colors">
                                {language === 'bn' ? tool.titleBn : tool.titleEn}
                              </h4>
                              <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-white dark:bg-[#0C454B] text-[#0F5F62] dark:text-[#B9E2DD] font-bold">
                                {language === 'bn' ? tool.badgeBn : tool.badgeEn}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#4A6B6D] dark:text-slate-300 line-clamp-1 mt-0.5">
                              {language === 'bn' ? tool.summaryBn : tool.summaryEn}
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#0F5F62] dark:text-[#B9E2DD] shrink-0 group-hover:translate-x-1 transition-transform" />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 1. Quran Results */}
              {(selectedCategory === 'all' || selectedCategory === 'quran') &&
                results.quran.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-[#083B40] dark:text-slate-200">
                      <span className="flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-[#0F5F62] dark:text-[#B9E2DD]" />
                        <span>{language === 'bn' ? 'পবিত্র কুরআন' : 'Holy Quran'}</span>
                      </span>
                      <span className="text-[#4A6B6D] dark:text-slate-400 text-[11px]">
                        {language === 'bn'
                          ? `${toBn(results.quran.length)}টি ফলাফল`
                          : `${results.quran.length} results`}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2">
                      {results.quran.map((item, idx) => {
                        if (item.type === 'ayah') {
                          const a = item.data;
                          return (
                            <div
                              key={`a-${a.id}-${idx}`}
                              onClick={() => {
                                triggerHaptic(15);
                                saveToRecent(searchQuery);
                                onNavigate('quran', { surah: a.surah, ayah: a.ayah, page: a.page });
                              }}
                              className="p-3.5 rounded-2xl bg-white dark:bg-[#083B40]/50 border border-[#CBE5E2] dark:border-[#13545A] hover:border-[#0F5F62] transition-all cursor-pointer flex items-center justify-between shadow-2xs group"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="w-8 h-8 rounded-xl bg-[#0F5F62] text-white flex items-center justify-center font-mono font-bold text-[11px] shrink-0">
                                  {a.surah}:{a.ayah}
                                </span>
                                <div className="min-w-0">
                                  <h4 className="text-xs sm:text-sm font-bold text-[#083B40] dark:text-white group-hover:text-[#0F5F62] transition-colors truncate">
                                    {language === 'bn' ? a.titleBn : a.titleEn}
                                  </h4>
                                  <p className="text-[11px] text-[#4A6B6D] dark:text-slate-400 mt-0.5 line-clamp-1">
                                    {language === 'bn' ? a.subtitleBn : a.subtitleEn}
                                  </p>
                                </div>
                              </div>
                              <ChevronRight className="w-4 h-4 text-[#4A6B6D] shrink-0 group-hover:translate-x-1 transition-transform" />
                            </div>
                          );
                        } else if (item.type === 'surah') {
                          const s = item.data;
                          return (
                            <div
                              key={`s-${s.number}-${idx}`}
                              onClick={() => {
                                triggerHaptic(15);
                                saveToRecent(searchQuery);
                                onNavigate('quran', { surah: s.number, ayah: 1, page: s.pageStart });
                              }}
                              className="p-3.5 rounded-2xl bg-white dark:bg-[#083B40]/50 border border-[#CBE5E2] dark:border-[#13545A] hover:border-[#0F5F62] transition-all cursor-pointer flex items-center justify-between shadow-2xs group"
                            >
                              <div className="flex items-center gap-3">
                                <span className="w-8 h-8 rounded-xl bg-[#F3FAF9] dark:bg-[#0C454B] text-[#0F5F62] dark:text-[#B9E2DD] flex items-center justify-center font-mono font-bold text-xs shrink-0">
                                  {language === 'bn' ? toBn(s.number) : s.number}
                                </span>
                                <div>
                                  <div className="flex items-center gap-2">
                                    <h4 className="text-xs sm:text-sm font-bold text-[#083B40] dark:text-white group-hover:text-[#0F5F62] transition-colors">
                                      {language === 'bn' ? `সূরা ${s.nameBangla}` : `Surah ${s.nameEnglish}`}
                                    </h4>
                                    <span className="text-[10px] px-1.5 py-0.2 rounded-md bg-[#F3FAF9] dark:bg-[#0C454B] text-[#0F5F62] dark:text-[#B9E2DD] font-semibold">
                                      {s.revelationType === 'Meccan'
                                        ? (language === 'bn' ? 'মাক্কী' : 'Meccan')
                                        : (language === 'bn' ? 'মাদানী' : 'Medinan')}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-[#4A6B6D] dark:text-slate-400 mt-0.5">
                                    {language === 'bn'
                                      ? `${toBn(s.numberOfAyahs)} আয়াত · পৃষ্ঠা ${toBn(s.pageStart)} · পারা ${toBn(s.juzStart)}`
                                      : `${s.numberOfAyahs} verses · Page ${s.pageStart} · Juz ${s.juzStart}`}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-arabic text-base sm:text-lg font-bold text-[#0F5F62] dark:text-[#B9E2DD]" dir="rtl">
                                  {s.nameArabic}
                                </span>
                                <ChevronRight className="w-4 h-4 text-[#4A6B6D] group-hover:translate-x-1 transition-transform" />
                              </div>
                            </div>
                          );
                        } else {
                          const j = item.data;
                          return (
                            <div
                              key={`j-${j.number}-${idx}`}
                              onClick={() => {
                                triggerHaptic(15);
                                saveToRecent(searchQuery);
                                onNavigate('quran', { surah: j.startSurah, ayah: j.startAyah, page: j.startPage });
                              }}
                              className="p-3.5 rounded-2xl bg-white dark:bg-[#083B40]/50 border border-[#CBE5E2] dark:border-[#13545A] hover:border-[#0F5F62] transition-all cursor-pointer flex items-center justify-between shadow-2xs group"
                            >
                              <div className="flex items-center gap-3">
                                <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-mono font-bold text-xs shrink-0">
                                  J{j.number}
                                </span>
                                <div>
                                  <h4 className="text-xs sm:text-sm font-bold text-[#083B40] dark:text-white group-hover:text-[#0F5F62] transition-colors">
                                    {language === 'bn' ? j.nameBangla : `Juz ${j.number}: ${j.nameEnglish}`}
                                  </h4>
                                  <p className="text-[11px] text-[#4A6B6D] dark:text-slate-400 mt-0.5">
                                    {language === 'bn'
                                      ? `পৃষ্ঠা ${toBn(j.startPage)} থেকে শুরু`
                                      : `Starts at Page ${j.startPage}`}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-arabic text-sm font-bold text-emerald-700 dark:text-emerald-400" dir="rtl">
                                  {j.nameArabic}
                                </span>
                                <ChevronRight className="w-4 h-4 text-[#4A6B6D] group-hover:translate-x-1 transition-transform" />
                              </div>
                            </div>
                          );
                        }
                      })}
                    </div>
                  </div>
                )}

              {/* 2. Prayer & Nafl Results */}
              {(selectedCategory === 'all' || selectedCategory === 'prayer') &&
                results.prayers.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-[#083B40] dark:text-slate-200">
                      <span className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[#0F5F62] dark:text-[#B9E2DD]" />
                        <span>{language === 'bn' ? 'নামাজ ও নফল সালাত' : 'Prayer & Nafl'}</span>
                      </span>
                      <span className="text-[#4A6B6D] dark:text-slate-400 text-[11px]">
                        {language === 'bn'
                          ? `${toBn(results.prayers.length)}টি ফলাফল`
                          : `${results.prayers.length} results`}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2">
                      {results.prayers.map((p) => (
                        <div
                          key={p.id}
                          onClick={() => {
                            triggerHaptic(15);
                            saveToRecent(searchQuery);
                            onNavigate(p.targetTab);
                          }}
                          className="p-3.5 rounded-2xl bg-white dark:bg-[#083B40]/50 border border-[#CBE5E2] dark:border-[#13545A] hover:border-[#0F5F62] transition-all cursor-pointer space-y-1.5 shadow-2xs group"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-xs sm:text-sm font-bold text-[#083B40] dark:text-white group-hover:text-[#0F5F62] transition-colors">
                              {language === 'bn' ? p.titleBn : p.titleEn}
                            </h4>
                            <span className="text-[10px] px-2 py-0.5 rounded-lg bg-[#F3FAF9] dark:bg-[#0C454B] text-[#0F5F62] dark:text-[#B9E2DD] font-bold shrink-0">
                              {language === 'bn' ? p.badgeBn : p.badgeEn}
                            </span>
                          </div>
                          <p className="text-xs text-[#4A6B6D] dark:text-slate-300 line-clamp-2">
                            {language === 'bn' ? p.summaryBn : p.summaryEn}
                          </p>
                          {(p.referenceBn || p.referenceEn) && (
                            <span className="text-[10px] text-[#0F5F62] dark:text-[#B9E2DD] font-semibold block">
                              {language === 'bn' ? p.referenceBn : (p.referenceEn || p.referenceBn)}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {/* 3. Dua Results */}
              {(selectedCategory === 'all' || selectedCategory === 'dua') &&
                results.duas.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-[#083B40] dark:text-slate-200">
                      <span className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#0F5F62] dark:text-[#B9E2DD]" />
                        <span>{language === 'bn' ? 'দোআ ও জিকির' : 'Dua & Azkar'}</span>
                      </span>
                      <span className="text-[#4A6B6D] dark:text-slate-400 text-[11px]">
                        {language === 'bn'
                          ? `${toBn(results.duas.length)}টি ফলাফল`
                          : `${results.duas.length} results`}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2">
                      {results.duas.map((d) => (
                        <div
                          key={`dua-${d.id}`}
                          onClick={() => {
                            triggerHaptic(15);
                            saveToRecent(searchQuery);
                            onNavigate('dua');
                          }}
                          className="p-3.5 rounded-2xl bg-white dark:bg-[#083B40]/50 border border-[#CBE5E2] dark:border-[#13545A] hover:border-[#0F5F62] transition-all cursor-pointer space-y-1.5 shadow-2xs group"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-xs sm:text-sm font-bold text-[#083B40] dark:text-white group-hover:text-[#0F5F62] transition-colors">
                              {language === 'bn' ? d.titleBn : (d.title || d.titleBn)}
                            </h4>
                            <span className="text-[10px] text-[#4A6B6D] dark:text-slate-400 shrink-0">
                              {language === 'bn' ? d.referenceBn : d.reference}
                            </span>
                          </div>

                          <p className="font-uthmani text-sm text-[#0F5F62] dark:text-[#B9E2DD] font-normal text-right line-clamp-1" dir="rtl">
                            {normalizeQuranArabic(d.arabic)}
                          </p>

                          <p className="text-xs text-[#4A6B6D] dark:text-slate-300 line-clamp-2">
                            {language === 'bn' ? d.translationBn : (d.translationEn || d.translationBn)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {/* 4. Hadith Results */}
              {(selectedCategory === 'all' || selectedCategory === 'hadith') &&
                results.hadiths.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-[#083B40] dark:text-slate-200">
                      <span className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#0F5F62] dark:text-[#B9E2DD]" />
                        <span>{language === 'bn' ? 'সহীহ হাদিস' : 'Authentic Hadith'}</span>
                      </span>
                      <span className="text-[#4A6B6D] dark:text-slate-400 text-[11px]">
                        {language === 'bn'
                          ? `${toBn(results.hadiths.length)}টি ফলাফল`
                          : `${results.hadiths.length} results`}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2">
                      {results.hadiths.map((h) => (
                        <div
                          key={`hadith-${h.id}`}
                          onClick={() => {
                            triggerHaptic(15);
                            saveToRecent(searchQuery);
                            onNavigate('hadith');
                          }}
                          className="p-3.5 rounded-2xl bg-white dark:bg-[#083B40]/50 border border-[#CBE5E2] dark:border-[#13545A] hover:border-[#0F5F62] transition-all cursor-pointer space-y-2 shadow-2xs group"
                        >
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-bold text-[#0F5F62] dark:text-[#B9E2DD]">
                              {language === 'bn' ? h.sourceBn : (h.source || h.sourceBn)}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold text-[10px]">
                              {language === 'bn' ? (h.gradeBn || 'সহিহ') : (h.grade || 'Sahih')}
                            </span>
                          </div>

                          <p className="text-xs text-[#123234] dark:text-slate-200 leading-relaxed line-clamp-2">
                            "{language === 'bn' ? h.translationBn : (h.translationEn || h.translationBn)}"
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {/* 5. Ruqyah Results */}
              {(selectedCategory === 'all' || selectedCategory === 'ruqyah') &&
                results.ruqyah.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-[#083B40] dark:text-slate-200">
                      <span className="flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5 text-[#0F5F62] dark:text-[#B9E2DD]" />
                        <span>{language === 'bn' ? 'রুকইয়াহ শারইয়াহ' : 'Ruqyah Shar’iyyah'}</span>
                      </span>
                      <span className="text-[#4A6B6D] dark:text-slate-400 text-[11px]">
                        {language === 'bn'
                          ? `${toBn(results.ruqyah.length)}টি ফলাফল`
                          : `${results.ruqyah.length} results`}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2">
                      {results.ruqyah.map((r) => (
                        <div
                          key={`ruqyah-${r.id}`}
                          onClick={() => {
                            triggerHaptic(15);
                            saveToRecent(searchQuery);
                            onNavigate('ruqyah');
                          }}
                          className="p-3.5 rounded-2xl bg-white dark:bg-[#083B40]/50 border border-[#CBE5E2] dark:border-[#13545A] hover:border-[#0F5F62] transition-all cursor-pointer space-y-1.5 shadow-2xs group"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-[9px] px-2 py-0.5 rounded-full bg-[#0F5F62]/10 text-[#0F5F62] dark:text-[#B9E2DD] font-bold shrink-0">
                                {language === 'bn' ? 'রুকইয়াহ' : 'Ruqyah'}
                              </span>
                              <h4 className="text-xs sm:text-sm font-bold text-[#083B40] dark:text-white group-hover:text-[#0F5F62] transition-colors truncate">
                                {r.titleBn}
                              </h4>
                            </div>
                            <span className="text-[10px] text-[#4A6B6D] dark:text-slate-400 shrink-0">
                              {r.source}
                            </span>
                          </div>

                          <p className="font-uthmani text-sm text-[#0F5F62] dark:text-[#B9E2DD] font-normal text-right line-clamp-1" dir="rtl">
                            {normalizeQuranArabic(r.arabic)}
                          </p>

                          <p className="text-xs text-[#4A6B6D] dark:text-slate-300 line-clamp-2">
                            {r.translationBn}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {/* 6. Masala Results */}
              {(selectedCategory === 'all' || selectedCategory === 'masala') &&
                results.masalas.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-[#083B40] dark:text-slate-200">
                      <span className="flex items-center gap-1.5">
                        <HelpCircle className="w-3.5 h-3.5 text-[#0F5F62] dark:text-[#B9E2DD]" />
                        <span>{language === 'bn' ? 'জরুরি মাসআলা' : 'Fiqh Masala'}</span>
                      </span>
                      <span className="text-[#4A6B6D] dark:text-slate-400 text-[11px]">
                        {language === 'bn'
                          ? `${toBn(results.masalas.length)}টি ফলাফল`
                          : `${results.masalas.length} results`}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2">
                      {results.masalas.map((m) => (
                        <div
                          key={`masala-${m.id}`}
                          onClick={() => {
                            triggerHaptic(15);
                            saveToRecent(searchQuery);
                            onNavigate('masala');
                          }}
                          className="p-3.5 rounded-2xl bg-white dark:bg-[#083B40]/50 border border-[#CBE5E2] dark:border-[#13545A] hover:border-[#0F5F62] transition-all cursor-pointer space-y-1.5 shadow-2xs group"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-[9px] px-2 py-0.5 rounded-full bg-[#0F5F62]/10 text-[#0F5F62] dark:text-[#B9E2DD] font-bold shrink-0">
                              {language === 'bn' ? 'মাসআলা' : 'Masala'}
                            </span>
                            <h4 className="text-xs sm:text-sm font-bold text-[#083B40] dark:text-white group-hover:text-[#0F5F62] transition-colors">
                              {m.questionBn}
                            </h4>
                          </div>
                          <p className="text-xs text-[#4A6B6D] dark:text-slate-300 line-clamp-2">
                            {m.answerBn}
                          </p>
                          <span className="text-[10px] text-[#0F5F62] dark:text-[#B9E2DD] font-semibold block pt-0.5">
                            {language === 'bn' ? `দলিল: ${m.references.join(', ')}` : `Reference: ${m.references.join(', ')}`}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default GlobalSearch;
