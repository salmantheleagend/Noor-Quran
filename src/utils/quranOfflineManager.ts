import { fetchSurahAyahs, SURAH_LIST } from '../data/quranData';
import { getAyahAudioUrl } from './audioPlayer';

export const OFFLINE_AUDIO_CACHE_NAME = 'noor-quran-audio-v1';
const DOWNLOADED_META_KEY = 'noor_quran_offline_surahs_v1';

export interface OfflineSurahRecord {
  surahNumber: number;
  textCached: boolean;
  audioCached: boolean;
  reciterId: string;
  ayahCount: number;
  updatedAt: number;
}

export function getOfflineSurahsMap(): Record<number, OfflineSurahRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(DOWNLOADED_META_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveOfflineSurahsMap(map: Record<number, OfflineSurahRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(DOWNLOADED_META_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota limits
  }
}

export function isSurahTextCached(surahNumber: number): boolean {
  if (typeof window === 'undefined') return false;
  if (surahNumber === 1) return true;
  try {
    const key = `noor_quran_surah_cache_v14_${surahNumber}`;
    if (localStorage.getItem(key)) return true;
    const map = getOfflineSurahsMap();
    return !!map[surahNumber]?.textCached;
  } catch {
    return false;
  }
}

export function getOfflineSurahStatus(surahNumber: number): OfflineSurahRecord | null {
  const map = getOfflineSurahsMap();
  if (map[surahNumber]) return map[surahNumber];
  if (isSurahTextCached(surahNumber)) {
    const meta = SURAH_LIST.find((s) => s.number === surahNumber);
    return {
      surahNumber,
      textCached: true,
      audioCached: false,
      reciterId: 'alafasy',
      ayahCount: meta?.numberOfAyahs || 0,
      updatedAt: Date.now(),
    };
  }
  return null;
}

export async function downloadSurahForOffline(
  surahNumber: number,
  reciterId: string,
  includeAudio: boolean,
  onProgress?: (completed: number, total: number) => void
): Promise<{ success: boolean; audioCached: boolean }> {
  const meta = SURAH_LIST.find((s) => s.number === surahNumber);
  const totalAyahs = meta?.numberOfAyahs || 7;
  const totalSteps = includeAudio ? totalAyahs + 1 : 1;

  onProgress?.(0, totalSteps);

  // 1. Download and cache full Surah Arabic + Bengali + English text
  const ayahs = await fetchSurahAyahs(surahNumber);
  if (!ayahs || ayahs.length === 0) {
    return { success: false, audioCached: false };
  }

  let completed = 1;
  onProgress?.(completed, totalSteps);

  let audioCached = false;
  // 2. Cache individual Ayah MP3 files in browser Cache Storage if requested
  if (includeAudio && typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await caches.open(OFFLINE_AUDIO_CACHE_NAME);
      let cachedOkCount = 0;

      // Batch requests sequentially in small groups of 4 to stay gentle on bandwidth
      const batchSize = 4;
      for (let i = 0; i < ayahs.length; i += batchSize) {
        const batch = ayahs.slice(i, i + batchSize);
        await Promise.all(
          batch.map(async (ayah) => {
            const url = getAyahAudioUrl(surahNumber, ayah.numberInSurah, reciterId);
            try {
              const existing = await cache.match(url);
              if (!existing) {
                const resp = await fetch(url, { mode: 'cors' });
                if (resp.ok) {
                  await cache.put(url, resp);
                }
              }
              cachedOkCount++;
            } catch {
              // ignore individual track error so rest can cache
            } finally {
              completed++;
              onProgress?.(completed, totalSteps);
            }
          })
        );
      }

      audioCached = cachedOkCount >= Math.min(ayahs.length, 1);
    } catch {
      audioCached = false;
    }
  }

  const map = getOfflineSurahsMap();
  map[surahNumber] = {
    surahNumber,
    textCached: true,
    audioCached: audioCached || !!map[surahNumber]?.audioCached,
    reciterId,
    ayahCount: ayahs.length,
    updatedAt: Date.now(),
  };
  saveOfflineSurahsMap(map);

  return { success: true, audioCached };
}

export async function removeOfflineSurah(surahNumber: number): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(`noor_quran_surah_cache_v14_${surahNumber}`);
  } catch {
    // ignore
  }

  const map = getOfflineSurahsMap();
  delete map[surahNumber];
  saveOfflineSurahsMap(map);

  if ('caches' in window) {
    try {
      const cache = await caches.open(OFFLINE_AUDIO_CACHE_NAME);
      const keys = await cache.keys();
      const prefix = `/${surahNumber.toString().padStart(3, '0')}`;
      await Promise.all(
        keys
          .filter((req) => req.url.includes(prefix))
          .map((req) => cache.delete(req))
      );
    } catch {
      // ignore
    }
  }
}

export async function resolveCachedAudioUrl(remoteUrl: string): Promise<{ src: string; revoke?: () => void }> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return { src: remoteUrl };
  }
  try {
    const cache = await caches.open(OFFLINE_AUDIO_CACHE_NAME);
    const match = await cache.match(remoteUrl);
    if (match) {
      const blob = await match.blob();
      const objUrl = URL.createObjectURL(blob);
      return {
        src: objUrl,
        revoke: () => URL.revokeObjectURL(objUrl),
      };
    }
  } catch {
    // fallback to remote
  }
  return { src: remoteUrl };
}
