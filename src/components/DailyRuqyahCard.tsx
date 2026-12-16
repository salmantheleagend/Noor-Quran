import React, { useState, useRef, useEffect } from 'react';
import { AppLanguage } from '../types';
import {
  Shield,
  Play,
  Pause,
  ChevronRight,
  CheckCircle2,
  SkipBack,
  SkipForward,
  Volume2,
  X,
} from 'lucide-react';
import { triggerHaptic } from '../utils/audioPlayer';
import { ruqyahManager } from '../services/RuqyahManager';

interface DailyRuqyahCardProps {
  language: AppLanguage;
  onNavigate: (tab: string, extra?: unknown) => void;
}

interface RuqyahReciterOption {
  id: 'ghamadi' | 'alafasy';
  folder: string;
  nameBn: string;
  nameEn: string;
}

const RUQYAH_RECITERS: RuqyahReciterOption[] = [
  { id: 'ghamadi', folder: 'Ghamadi_40kbps', nameBn: 'সাআদ আল-গামদি', nameEn: 'Saad Al-Ghamdi' },
  { id: 'alafasy', folder: 'Alafasy_128kbps', nameBn: 'মিশারি আল-আফাসি', nameEn: 'Mishary Alafasy' },
];

interface DailyRuqyahTrack {
  code: string;
  labelBn: string;
  labelEn: string;
}

// Complete 35-Ayah Masnoon Ruqyah Shar'iyyah sequence:
// Al-Fatihah (1:1-7), Ayatul Kursi (2:255), Al-Baqarah (2:285-286),
// Al-A'raf (7:117-119), Yunus (10:81-82), Ta-Ha (20:69),
// Al-Hashr (59:21-24), 3 Quls (112, 113, 114)
const DAILY_RUQYAH_TRACKS: DailyRuqyahTrack[] = [
  ...Array.from({ length: 7 }, (_, i) => ({
    code: `00100${i + 1}`,
    labelBn: `সূরা আল-ফাতিহা · আয়াত ${i + 1}`,
    labelEn: `Surah Al-Fatihah · Ayah ${i + 1}`,
  })),
  { code: '002255', labelBn: 'আয়াতুল কুরসি (২:২৫৫)', labelEn: 'Ayatul Kursi (2:255)' },
  { code: '002285', labelBn: 'সূরা বাকারাহ · আয়াত ২৮৫', labelEn: 'Al-Baqarah · Ayah 285' },
  { code: '002286', labelBn: 'সূরা বাকারাহ · আয়াত ২৮৬', labelEn: 'Al-Baqarah · Ayah 286' },
  { code: '007117', labelBn: 'সূরা আল-আ’রাফ · আয়াত ১১৭', labelEn: "Al-A'raf · Ayah 117" },
  { code: '007118', labelBn: 'সূরা আল-আ’রাফ · আয়াত ১১৮', labelEn: "Al-A'raf · Ayah 118" },
  { code: '007119', labelBn: 'সূরা আল-আ’রাফ · আয়াত ১১৯', labelEn: "Al-A'raf · Ayah 119" },
  { code: '010081', labelBn: 'সূরা ইউনুস · আয়াত ৮১', labelEn: 'Yunus · Ayah 81' },
  { code: '010082', labelBn: 'সূরা ইউনুস · আয়াত ৮২', labelEn: 'Yunus · Ayah 82' },
  { code: '020069', labelBn: 'সূরা ত্বা-হা · আয়াত ৬৯', labelEn: 'Ta-Ha · Ayah 69' },
  { code: '059021', labelBn: 'সূরা আল-হাশর · আয়াত ২১', labelEn: 'Al-Hashr · Ayah 21' },
  { code: '059022', labelBn: 'সূরা আল-হাশর · আয়াত ২২', labelEn: 'Al-Hashr · Ayah 22' },
  { code: '059023', labelBn: 'সূরা আল-হাশর · আয়াত ২৩', labelEn: 'Al-Hashr · Ayah 23' },
  { code: '059024', labelBn: 'সূরা আল-হাশর · আয়াত ২৪', labelEn: 'Al-Hashr · Ayah 24' },
  ...Array.from({ length: 4 }, (_, i) => ({
    code: `11200${i + 1}`,
    labelBn: `সূরা আল-ইখলাস · আয়াত ${i + 1}`,
    labelEn: `Surah Al-Ikhlas · Ayah ${i + 1}`,
  })),
  ...Array.from({ length: 5 }, (_, i) => ({
    code: `11300${i + 1}`,
    labelBn: `সূরা আল-ফালাক্ব · আয়াত ${i + 1}`,
    labelEn: `Surah Al-Falaq · Ayah ${i + 1}`,
  })),
  ...Array.from({ length: 6 }, (_, i) => ({
    code: `11400${i + 1}`,
    labelBn: `সূরা আন-নাস · আয়াত ${i + 1}`,
    labelEn: `Surah An-Nas · Ayah ${i + 1}`,
  })),
];

export const DailyRuqyahCard: React.FC<DailyRuqyahCardProps> = ({
  language,
  onNavigate,
}) => {
  const isBn = language === 'bn';
  const routineStatus = ruqyahManager.getDailyRoutineStatus();

  const [showPlayer, setShowPlayer] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [trackIndex, setTrackIndex] = useState(0);
  const [reciterId, setReciterId] = useState<'ghamadi' | 'alafasy'>('ghamadi');
  const [progress, setProgress] = useState(0);
  const [timeDisplay, setTimeDisplay] = useState('00:00');
  const [audioError, setAudioError] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preloadAudioRef = useRef<HTMLAudioElement | null>(null);
  const trackIndexRef = useRef(trackIndex);
  trackIndexRef.current = trackIndex;
  const reciterIdRef = useRef<'ghamadi' | 'alafasy'>(reciterId);
  reciterIdRef.current = reciterId;
  const playRequestIdRef = useRef(0);
  const retryStateRef = useRef<{ attempt: number; usedAlt: boolean }>({ attempt: 0, usedAlt: false });
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentReciter = RUQYAH_RECITERS.find((r) => r.id === reciterId) || RUQYAH_RECITERS[0];
  const currentTrack = DAILY_RUQYAH_TRACKS[trackIndex] || DAILY_RUQYAH_TRACKS[0];

  useEffect(() => {
    if (audioRef.current) {
      try {
        audioRef.current.setAttribute('referrerpolicy', 'no-referrer');
      } catch {
        // ignore
      }
    }
    if (preloadAudioRef.current) {
      try {
        preloadAudioRef.current.setAttribute('referrerpolicy', 'no-referrer');
      } catch {
        // ignore
      }
    }
    return () => {
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      if (audioRef.current) {
        try {
          audioRef.current.pause();
          audioRef.current.removeAttribute('src');
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const buildTrackUrl = (idx: number, recId: 'ghamadi' | 'alafasy'): string => {
    const rec = RUQYAH_RECITERS.find((r) => r.id === recId) || RUQYAH_RECITERS[0];
    const tr = DAILY_RUQYAH_TRACKS[idx] || DAILY_RUQYAH_TRACKS[0];
    return `https://everyayah.com/data/${rec.folder}/${tr.code}.mp3`;
  };

  const preloadNextTrack = (idx: number, recId: 'ghamadi' | 'alafasy') => {
    const nextIdx = idx + 1;
    if (nextIdx >= DAILY_RUQYAH_TRACKS.length || !preloadAudioRef.current) return;
    try {
      preloadAudioRef.current.src = buildTrackUrl(nextIdx, recId);
      preloadAudioRef.current.load();
    } catch {
      // ignore
    }
  };

  const updateMediaSession = (idx: number, recId: 'ghamadi' | 'alafasy') => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      const tr = DAILY_RUQYAH_TRACKS[idx] || DAILY_RUQYAH_TRACKS[0];
      const rec = RUQYAH_RECITERS.find((r) => r.id === recId) || RUQYAH_RECITERS[0];
      navigator.mediaSession.metadata = new MediaMetadata({
        title: isBn ? tr.labelBn : tr.labelEn,
        artist: isBn ? rec.nameBn : rec.nameEn,
        album: isBn ? 'দৈনিক মাসনূন রুকইয়াহ শারইয়াহ' : "Daily Ruqyah Shar'iyyah",
      });
      navigator.mediaSession.setActionHandler('play', () => {
        audioRef.current?.play().then(() => setIsPlaying(true)).catch(() => {});
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        audioRef.current?.pause();
        setIsPlaying(false);
      });
      navigator.mediaSession.setActionHandler('previoustrack', () => {
        playTrackAt(Math.max(0, trackIndexRef.current - 1), reciterIdRef.current);
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        const nxt = trackIndexRef.current + 1;
        if (nxt < DAILY_RUQYAH_TRACKS.length) {
          playTrackAt(nxt, reciterIdRef.current);
        }
      });
    } catch {
      // ignore
    }
  };

  const playTrackAt = (
    idx: number,
    recId: 'ghamadi' | 'alafasy' = reciterIdRef.current,
    attempt = 0,
    usedAlt = false
  ) => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }

    const audio = audioRef.current;
    if (!audio) return;

    const reqId = ++playRequestIdRef.current;
    retryStateRef.current = { attempt, usedAlt };

    setAudioError(false);
    setTrackIndex(idx);
    trackIndexRef.current = idx;
    setShowPlayer(true);
    setProgress(0);
    setTimeDisplay('00:00');

    const url = buildTrackUrl(idx, recId);
    audio.src = url;
    audio.load();
    preloadNextTrack(idx, recId);
    updateMediaSession(idx, recId);

    const playPromise = audio.play();
    if (playPromise) {
      playPromise
        .then(() => {
          if (playRequestIdRef.current !== reqId) return;
          setIsPlaying(true);
          setAudioError(false);
        })
        .catch((err: unknown) => {
          if (playRequestIdRef.current !== reqId) return;
          const errName = (err as { name?: string })?.name;
          if (errName === 'NotAllowedError') {
            setIsPlaying(false);
            return;
          }
          handleTrackFailure(idx, recId, reqId);
        });
    }
  };

  const handleTrackFailure = (
    idx: number,
    activeRecId: 'ghamadi' | 'alafasy',
    reqId: number
  ) => {
    if (playRequestIdRef.current !== reqId) return;
    const { attempt, usedAlt } = retryStateRef.current;

    if (attempt < 1) {
      retryTimerRef.current = setTimeout(() => {
        if (playRequestIdRef.current !== reqId) return;
        playTrackAt(idx, activeRecId, attempt + 1, usedAlt);
      }, 450);
      return;
    }

    if (!usedAlt) {
      const altRecId: 'ghamadi' | 'alafasy' = activeRecId === 'ghamadi' ? 'alafasy' : 'ghamadi';
      playTrackAt(idx, altRecId, 0, true);
      return;
    }

    // Never stall full Ruqyah on one unreachable segment: advance to next ayah
    if (idx + 1 < DAILY_RUQYAH_TRACKS.length) {
      playTrackAt(idx + 1, reciterIdRef.current, 0, false);
    } else {
      setAudioError(true);
      setIsPlaying(false);
    }
  };

  const handleAudioEnded = () => {
    const nextIdx = trackIndexRef.current + 1;
    if (nextIdx < DAILY_RUQYAH_TRACKS.length) {
      playTrackAt(nextIdx, reciterIdRef.current);
    } else {
      setIsPlaying(false);
      setProgress(100);
    }
  };

  const handleAudioTimeUpdate = () => {
    const audio = audioRef.current;
    if (!audio) return;
    const cur = audio.currentTime || 0;
    const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 1;
    setProgress(Math.min(100, (cur / dur) * 100));
    const m = Math.floor(cur / 60);
    const s = Math.floor(cur % 60);
    setTimeDisplay(`${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`);
  };

  const handleTogglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    triggerHaptic(20);
    if (!showPlayer) {
      playTrackAt(0, reciterId);
      return;
    }
    if (isPlaying && audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else if (audioRef.current && audioRef.current.src) {
      audioRef.current
        .play()
        .then(() => {
          setIsPlaying(true);
          setAudioError(false);
        })
        .catch(() => playTrackAt(trackIndex, reciterId));
    } else {
      playTrackAt(trackIndex, reciterId);
    }
  };

  const handleStopPlayer = (e: React.MouseEvent) => {
    e.stopPropagation();
    triggerHaptic(15);
    playRequestIdRef.current += 1;
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
    }
    setIsPlaying(false);
    setShowPlayer(false);
  };

  const handleSelectReciter = (newReciterId: 'ghamadi' | 'alafasy', e: React.MouseEvent) => {
    e.stopPropagation();
    triggerHaptic(12);
    setReciterId(newReciterId);
    reciterIdRef.current = newReciterId;
    if (isPlaying || showPlayer) {
      playTrackAt(trackIndex, newReciterId);
    }
  };

  const overallPercent = Math.round(
    ((trackIndex + progress / 100) / DAILY_RUQYAH_TRACKS.length) * 100
  );

  return (
    <div
      onClick={() => {
        triggerHaptic(15);
        onNavigate('ruqyah');
      }}
      className="relative overflow-hidden rounded-3xl bg-linear-to-br from-[#083B40] via-[#0F5F62] to-[#083B40] text-white p-4 sm:p-5 border border-[#13545A] shadow-xs hover:shadow-md transition-all cursor-pointer group"
    >
      {/* Attached DOM Audio Elements for Reliable Mobile Sequential Playback & Next-Track Preload */}
      <audio
        ref={audioRef}
        playsInline
        preload="auto"
        onEnded={handleAudioEnded}
        onTimeUpdate={handleAudioTimeUpdate}
        onError={() =>
          handleTrackFailure(trackIndexRef.current, reciterIdRef.current, playRequestIdRef.current)
        }
        className="hidden"
      />
      <audio ref={preloadAudioRef} preload="auto" muted className="hidden" />

      {/* Background subtle geometric glow */}
      <div className="absolute -right-8 -bottom-8 w-36 h-36 rounded-full bg-[#B9E2DD]/10 blur-2xl pointer-events-none" />

      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[#B9E2DD]/15 text-[#B9E2DD] flex items-center justify-center shrink-0 border border-[#B9E2DD]/30 shadow-2xs group-hover:scale-105 transition-transform">
            <Shield className="w-5 h-5 stroke-[2.2]" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#B9E2DD]">
                {isBn ? 'দৈনিক আত্মিক সুরক্ষা' : 'Daily Spiritual Protection'}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-bold text-white border border-white/20">
                {isBn ? 'সুললিত তিলাওয়াত' : 'Melodious Recitation'}
              </span>
            </div>

            <h4 className="text-sm sm:text-base font-bold text-white truncate mt-0.5">
              {isBn ? 'দৈনিক মাসনূন রুকইয়াহ রুটিন' : 'Daily Masnoon Ruqyah Routine'}
            </h4>

            <p className="text-xs text-[#B9E2DD]/85 truncate mt-0.5">
              {isBn
                ? 'সম্পূর্ণ রুকইয়াহ শারইয়াহ · ফাতিহা, কুরসি, হাশর ও ৩ কুল (৩৫ আয়াত)'
                : "Complete Ruqyah Shar'iyyah · Fatihah, Kursi, Hashr & 3 Quls (35 Ayahs)"}
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <button
            type="button"
            onClick={handleTogglePlay}
            className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-[#B9E2DD] hover:bg-white text-[#083B40] text-xs font-bold transition-all shadow-xs active:scale-95 cursor-pointer"
            title={isBn ? 'রুকইয়াহ শুনুন' : 'Play Ruqyah'}
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-current" />
                <span>{isBn ? 'বিরতি' : 'Pause'}</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{isBn ? 'রুকইয়াহ শুনুন' : 'Play Ruqyah'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              triggerHaptic(15);
              onNavigate('ruqyah');
            }}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
            title={isBn ? 'পূর্ণ রুকইয়াহ বিভাগ' : 'Open Full Ruqyah'}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* VISIBLE INLINE RUQYAH MINI-PLAYER */}
      {showPlayer && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative z-10 mt-3.5 p-3 rounded-2xl bg-[#042428]/90 border border-[#B9E2DD]/30 space-y-2.5 shadow-inner cursor-default"
        >
          {/* Active Verse & Overall Sequence Progress */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-[#B9E2DD]/15 text-[#B9E2DD] flex items-center justify-center shrink-0">
                <Volume2 className={`w-4 h-4 ${isPlaying ? 'animate-pulse' : ''}`} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">
                  {isBn ? currentTrack.labelBn : currentTrack.labelEn}
                </p>
                <p className="text-[10px] text-[#B9E2DD]/85 truncate">
                  {isBn ? `ক্বারী: ${currentReciter.nameBn}` : `Qari: ${currentReciter.nameEn}`} ·{' '}
                  {trackIndex + 1}/{DAILY_RUQYAH_TRACKS.length} · {timeDisplay}
                </p>
              </div>
            </div>

            {/* Playback Controls */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerHaptic(12);
                  const prevIdx = Math.max(0, trackIndex - 1);
                  playTrackAt(prevIdx, reciterId);
                }}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                aria-label="Previous Ayah"
              >
                <SkipBack className="w-3.5 h-3.5 fill-current" />
              </button>
              <button
                type="button"
                onClick={handleTogglePlay}
                className="w-9 h-9 rounded-full bg-[#B9E2DD] text-[#083B40] flex items-center justify-center shadow-sm cursor-pointer active:scale-95"
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                )}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerHaptic(12);
                  const nextIdx = (trackIndex + 1) % DAILY_RUQYAH_TRACKS.length;
                  playTrackAt(nextIdx, reciterId);
                }}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                aria-label="Next Ayah"
              >
                <SkipForward className="w-3.5 h-3.5 fill-current" />
              </button>
              <button
                type="button"
                onClick={handleStopPlayer}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-rose-500/30 text-white/80 hover:text-white flex items-center justify-center cursor-pointer"
                aria-label="Close Player"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="space-y-1">
            <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#B9E2DD] transition-all duration-300"
                style={{ width: `${Math.max(4, overallPercent)}%` }}
              />
            </div>
          </div>

          {/* Strictly 2 Reciters: Saad Al-Ghamdi & Mishary Alafasy */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
            {RUQYAH_RECITERS.map((rec) => {
              const active = rec.id === reciterId;
              return (
                <button
                  key={rec.id}
                  type="button"
                  onClick={(e) => handleSelectReciter(rec.id, e)}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#B9E2DD] text-[#083B40] border-[#B9E2DD]'
                      : 'bg-white/10 text-[#E6F3F2] border-white/15 hover:bg-white/20'
                  }`}
                >
                  {isBn ? rec.nameBn : rec.nameEn}
                </button>
              );
            })}
          </div>

          {audioError && (
            <p className="text-[10px] text-amber-200 leading-tight">
              {isBn
                ? 'অডিও লোড করতে ইন্টারনেট সংযোগ নিশ্চিত করুন বা অন্য ক্বারী নির্বাচন করুন।'
                : 'Check internet connection or try switching reciter voice.'}
            </p>
          )}
        </div>
      )}

      {/* Routine completion indicator */}
      {routineStatus.completedCount > 0 && (
        <div className="mt-3 pt-2.5 border-t border-white/15 flex items-center justify-between text-[11px] text-[#B9E2DD]">
          <span className="flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
            <span>{isBn ? 'আজকের সুরক্ষা আমল সম্পন্ন:' : "Today's protective routine:"}</span>
          </span>
          <span className="font-mono font-bold text-white">
            {routineStatus.completedCount} / {routineStatus.total} ({routineStatus.percentage}%)
          </span>
        </div>
      )}
    </div>
  );
};
