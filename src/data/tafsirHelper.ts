import { AppLanguage } from '../types';
import { SURAH_LIST } from './quranData';

export interface AyahTafsirEntry {
  surahNumber: number;
  ayahNumber: number;
  sourceLabelBn: string;
  sourceLabelEn: string;
  summaryBn: string;
  summaryEn: string;
  fromCache?: boolean;
}

const TAFSIR_CACHE_KEY = 'noor_quran_tafsir_cache_v1';

const CURATED_AYAH_TAFSIR: Record<string, { bn: string; en: string; srcBn: string; srcEn: string }> = {
  '1_1': {
    bn: 'কুরআনের প্রতিটি কল্যাণকর কাজ আল্লাহর নামে শুরু করার শিক্ষা এখানে দেওয়া হয়েছে। “আর-রাহমান” অর্থ সমগ্র সৃষ্টির প্রতি অসীম দয়ালু এবং “আর-রাহীম” অর্থ বিশেষভাবে মুমিন বান্দাদের প্রতি করুণাময়।',
    en: 'Every righteous act begins with Allah’s name. Ar-Rahman denotes His all-encompassing mercy to all creation, while Ar-Rahim signifies His special mercy for the believers.',
    srcBn: 'তাফসীর ইবনে কাসীর ও আবু বকর যাকারিয়া (সংক্ষিপ্ত)',
    srcEn: 'Tafsir Ibn Kathir (Concise)',
  },
  '1_2': {
    bn: 'সকল প্রশংসা ও কৃতজ্ঞতা একমাত্র আল্লাহরই জন্য—যিনি সমগ্র জগতসমূহের সৃষ্টিকর্তা, পালনকর্তা ও প্রতিপালক। মানুষ তাঁর নেয়ামত স্মরণ করে কৃতজ্ঞতা প্রকাশ করবে।',
    en: 'All praise and gratitude belong solely to Allah, the Creator, Sustainer, and Lord of all worlds—seen and unseen.',
    srcBn: 'তাফসীর ইবনে কাসীর (সংক্ষিপ্ত)',
    srcEn: 'Tafsir Ibn Kathir (Concise)',
  },
  '1_5': {
    bn: 'এই আয়াতে ইসলামের মূল তাওহীদ ও বন্দেগির সারকথা নিহিত: ইবাদত ও চূড়ান্ত সাহায্য প্রার্থনা কেবল এক আল্লাহরই নিকট করতে হবে, কোনো মাধ্যম বা শরীকের কাছে নয়।',
    en: 'This verse encapsulates pure monotheism: worship belongs exclusively to Allah, and ultimate help and reliance are sought from Him alone.',
    srcBn: 'তাফসীর ইবনে কাসীর (সংক্ষিপ্ত)',
    srcEn: 'Tafsir Ibn Kathir (Concise)',
  },
  '1_6': {
    bn: 'মুমিন প্রতিদিন সালাতে আল্লাহর কাছে “সিরাতুল মুস্তাকীম”—অর্থাৎ কুরআন ও সুন্নাহর সরল-সঠিক পথের হেদায়াত ও অবিচল থাকার তাওফীক কামনা করে।',
    en: 'Believers ask Allah in every prayer for guidance upon the Straight Path—the path of truth, revelation, and steadfastness.',
    srcBn: 'তাফসীর ইবনে কাসীর (সংক্ষিপ্ত)',
    srcEn: 'Tafsir Ibn Kathir (Concise)',
  },
  '2_255': {
    bn: 'এটি কুরআনের সর্বশ্রেষ্ঠ আয়াত (আয়াতুল কুরসি)। এতে আল্লাহর একত্ববাদ, চিরঞ্জীব সত্তা (আল-হাইয়্যু), সমগ্র বিশ্বচরাচরের ধারক ও নিয়ন্ত্রক (আল-ক্বাইয়্যূম), নিদ্রা-তন্দ্রাহীনতা এবং অসীম জ্ঞানের পরিপূর্ণ বিবরণ এসেছে।',
    en: 'Ayatul Kursi is the greatest verse of the Quran. It affirms Allah’s absolute sovereignty, eternal life, self-subsistence, freedom from slumber, and total knowledge.',
    srcBn: 'তাফসীর ইবনে কাসীর (আয়াতুল কুরসি)',
    srcEn: 'Tafsir Ibn Kathir (Ayatul Kursi)',
  },
  '112_1': {
    bn: 'তাওহীদের বিশুদ্ধ ঘোষণা: আল্লাহ সত্তাগত ও গুণগতভাবে এক ও অদ্বিতীয়। তাঁর কোনো সমকক্ষ, অংশীদার বা সদৃশ নেই।',
    en: 'Pure declaration of Tawhid: Allah is uniquely One in His essence and attributes, with none comparable to Him.',
    srcBn: 'তাফসীর ইবনে কাসীর (সূরা ইখলাস)',
    srcEn: 'Tafsir Ibn Kathir (Al-Ikhlas)',
  },
};

function stripHtmlClean(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function loadTafsirCache(): Record<string, AyahTafsirEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(TAFSIR_CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveTafsirToCache(key: string, entry: AyahTafsirEntry): void {
  if (typeof window === 'undefined') return;
  try {
    const cache = loadTafsirCache();
    // Limit cache size cleanly to 250 recent ayahs
    const keys = Object.keys(cache);
    if (keys.length > 250) {
      delete cache[keys[0]];
    }
    cache[key] = entry;
    localStorage.setItem(TAFSIR_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore quota issues
  }
}

function buildSurahContextFallback(surahNumber: number, ayahNumber: number, translationBn: string, translationEn: string): AyahTafsirEntry {
  const sMeta = SURAH_LIST.find((s) => s.number === surahNumber);
  const revBn = sMeta?.revelationType === 'Meccan' ? 'মাক্কী' : 'মাদানী';
  const revEn = sMeta?.revelationType || 'Meccan';

  return {
    surahNumber,
    ayahNumber,
    sourceLabelBn: `আয়াত প্রেক্ষাপট · সূরা ${sMeta?.nameBangla || surahNumber}`,
    sourceLabelEn: `Contextual Summary · Surah ${sMeta?.nameEnglish || surahNumber}`,
    summaryBn: translationBn
      ? `সূরা ${sMeta?.nameBangla || surahNumber} (${revBn}) এর এই ${ayahNumber}নং আয়াতে মূল বার্তা হলো: "${translationBn}" — এই আয়াত আমাদেরকে আল্লাহর নির্দেশনা গভীরভাবে অনুধাবন ও বাস্তব জীবনে আমল করার প্রতি আহ্বান জানায়।`
      : `সূরা ${sMeta?.nameBangla || surahNumber} (${revBn} সূরা)-এর আয়াত ${ayahNumber}। সংক্ষিপ্ত মূল তাফসীর দেখতে ইন্টারনেট সংযোগ চালু করুন।`,
    summaryEn: translationEn
      ? `In Surah ${sMeta?.nameEnglish || surahNumber} (${revEn}, Ayah ${ayahNumber}), Allah guides believers to reflect upon and practice: "${translationEn}"`
      : `Surah ${sMeta?.nameEnglish || surahNumber} (${revEn}), Verse ${ayahNumber}. Connect online to fetch full classical tafsir commentary.`,
  };
}

export async function fetchConciseAyahTafsir(
  surahNumber: number,
  ayahNumber: number,
  translationBn: string = '',
  translationEn: string = '',
  preferredLang: AppLanguage = 'bn'
): Promise<AyahTafsirEntry> {
  const key = `${surahNumber}_${ayahNumber}`;

  // 1. Curated immediate entries
  const curated = CURATED_AYAH_TAFSIR[key];
  if (curated) {
    return {
      surahNumber,
      ayahNumber,
      sourceLabelBn: curated.srcBn,
      sourceLabelEn: curated.srcEn,
      summaryBn: curated.bn,
      summaryEn: curated.en,
      fromCache: true,
    };
  }

  // 2. LocalStorage cache
  const cache = loadTafsirCache();
  if (cache[key]) {
    return { ...cache[key], fromCache: true };
  }

  // 3. Live Quran.com Tafsir API (164 = Tafsir Ibn Kathir Bengali, 169 = Ibn Kathir English)
  if (typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);

      const verseKey = `${surahNumber}:${ayahNumber}`;
      const [bnResp, enResp] = await Promise.all([
        fetch(`https://api.quran.com/api/v4/tafsirs/164/by_ayah/${verseKey}`, { signal: controller.signal }).catch(() => null),
        preferredLang === 'en'
          ? fetch(`https://api.quran.com/api/v4/tafsirs/169/by_ayah/${verseKey}`, { signal: controller.signal }).catch(() => null)
          : Promise.resolve(null),
      ]);
      clearTimeout(timer);

      let bnText = '';
      let enText = '';

      if (bnResp && bnResp.ok) {
        const json = await bnResp.json();
        bnText = stripHtmlClean(json?.tafsir?.text || '');
      }
      if (enResp && enResp.ok) {
        const json = await enResp.json();
        enText = stripHtmlClean(json?.tafsir?.text || '');
      }

      if (bnText || enText) {
        const entry: AyahTafsirEntry = {
          surahNumber,
          ayahNumber,
          sourceLabelBn: 'তাফসীর ইবনে কাসীর (বাংলা)',
          sourceLabelEn: 'Tafsir Ibn Kathir',
          summaryBn: bnText || buildSurahContextFallback(surahNumber, ayahNumber, translationBn, translationEn).summaryBn,
          summaryEn: enText || buildSurahContextFallback(surahNumber, ayahNumber, translationBn, translationEn).summaryEn,
        };
        saveTafsirToCache(key, entry);
        return entry;
      }
    } catch {
      // fall through cleanly
    }
  }

  // 4. Clean contextual fallback (never empty)
  return buildSurahContextFallback(surahNumber, ayahNumber, translationBn, translationEn);
}
