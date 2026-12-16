import React, { useState, useEffect, useRef } from 'react';
import { AppLanguage } from '../types';
import { Home, BookOpen, Clock, Search, Menu } from 'lucide-react';
import { triggerHaptic } from '../utils/audioPlayer';

export type MainTabType = 'home' | 'quran' | 'prayer' | 'search' | 'more';

interface BottomNavProps {
  currentTab: string;
  onChangeTab: (tab: any) => void;
  language: AppLanguage;
  bottomNavSpacing?: 'auto' | 'compact' | 'standard' | 'extra';
}

interface ViewportMetrics {
  width: number;
  height: number;
  visualHeight: number;
  screenHeight: number;
  safeAreaBottomPx: number;
  isMobile: boolean;
  isSmallScreen: boolean;
  isVeryNarrow: boolean;
  isStandalone: boolean;
  isAndroid: boolean;
  isKeyboardOpen: boolean;
}

function measureSafeAreaBottomPx(): number {
  if (typeof document === 'undefined') return 0;
  try {
    const probe = document.createElement('div');
    probe.style.cssText =
      'position:fixed;bottom:0;left:0;width:0;height:0;padding-bottom:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none;';
    document.body.appendChild(probe);
    const val = parseFloat(window.getComputedStyle(probe).paddingBottom) || 0;
    probe.remove();
    return Number.isFinite(val) ? val : 0;
  } catch {
    return 0;
  }
}

function getViewportMetrics(): ViewportMetrics {
  if (typeof window === 'undefined') {
    return {
      width: 390,
      height: 844,
      visualHeight: 844,
      screenHeight: 844,
      safeAreaBottomPx: 0,
      isMobile: true,
      isSmallScreen: false,
      isVeryNarrow: false,
      isStandalone: false,
      isAndroid: false,
      isKeyboardOpen: false,
    };
  }

  const width = window.innerWidth;
  const height = window.innerHeight;
  const visualHeight = window.visualViewport?.height ?? height;
  const screenHeight = window.screen?.height ?? height;
  const ua = navigator.userAgent || '';
  const isAndroid = /android/i.test(ua);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const isMobile = width < 768 || (hasTouch && width <= 900);
  const isSmallScreen = height < 660;
  const isVeryNarrow = width < 360;
  const safeAreaBottomPx = measureSafeAreaBottomPx();
  const isKeyboardOpen = isMobile && height > 0 && visualHeight < height * 0.72;

  return {
    width,
    height,
    visualHeight,
    screenHeight,
    safeAreaBottomPx,
    isMobile,
    isSmallScreen,
    isVeryNarrow,
    isStandalone,
    isAndroid,
    isKeyboardOpen,
  };
}

export const BottomNav: React.FC<BottomNavProps> = ({
  currentTab,
  onChangeTab,
  language,
  bottomNavSpacing = 'auto',
}) => {
  const navRef = useRef<HTMLElement>(null);
  const [metrics, setMetrics] = useState<ViewportMetrics>(() => getViewportMetrics());

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const updateMetrics = () => {
      setMetrics(getViewportMetrics());
    };

    updateMetrics();
    window.addEventListener('resize', updateMetrics);
    window.addEventListener('orientationchange', updateMetrics);
    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', updateMetrics);
    }
    return () => {
      window.removeEventListener('resize', updateMetrics);
      window.removeEventListener('orientationchange', updateMetrics);
      if (vv) {
        vv.removeEventListener('resize', updateMetrics);
      }
    };
  }, []);

  // Dynamically broadcast exact BottomNav height so <main> always clears it without gaps or overlap
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncHeightVar = () => {
      if (metrics.isKeyboardOpen || !navRef.current) {
        document.documentElement.style.setProperty('--bottom-nav-height', '16px');
        return;
      }
      const navHeight = navRef.current.offsetHeight;
      if (navHeight > 0) {
        document.documentElement.style.setProperty('--bottom-nav-height', `${navHeight + 12}px`);
      }
    };

    syncHeightVar();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && navRef.current) {
      observer = new ResizeObserver(syncHeightVar);
      observer.observe(navRef.current);
    }
    return () => {
      observer?.disconnect();
    };
  }, [metrics]);

  const handleTabClick = (tab: string) => {
    triggerHaptic(15);
    onChangeTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navItems = [
    {
      id: 'home',
      label: language === 'bn' ? 'হোম' : 'Home',
      icon: (
        <Home className="w-[clamp(18px,4.6vw,22px)] h-[clamp(18px,4.6vw,22px)] stroke-[1.9]" />
      ),
    },
    {
      id: 'quran',
      label: language === 'bn' ? 'কুরআন' : 'Quran',
      icon: (
        <BookOpen className="w-[clamp(18px,4.6vw,22px)] h-[clamp(18px,4.6vw,22px)] stroke-[1.9]" />
      ),
    },
    {
      id: 'prayer',
      label: language === 'bn' ? 'নামাজ' : 'Prayer',
      icon: (
        <Clock className="w-[clamp(18px,4.6vw,22px)] h-[clamp(18px,4.6vw,22px)] stroke-[1.9]" />
      ),
    },
    {
      id: 'search',
      label: language === 'bn' ? 'অনুসন্ধান' : 'Search',
      icon: (
        <Search className="w-[clamp(18px,4.6vw,22px)] h-[clamp(18px,4.6vw,22px)] stroke-[1.9]" />
      ),
    },
    {
      id: 'more',
      label: language === 'bn' ? 'মেন্যু' : 'Menu',
      icon: (
        <Menu className="w-[clamp(18px,4.6vw,22px)] h-[clamp(18px,4.6vw,22px)] stroke-[1.9]" />
      ),
    },
  ];

  // Auto-adapt bottom padding for phones with 3-button nav keys, gesture bars, or no nav keys
  const computedBottomPadding = (() => {
    if (!metrics.isMobile) return '0.5rem';

    if (bottomNavSpacing === 'compact') {
      return 'max(calc(env(safe-area-inset-bottom, 0px) + 6px), 10px)';
    }
    if (bottomNavSpacing === 'standard') {
      return 'max(calc(env(safe-area-inset-bottom, 0px) + 14px), 24px)';
    }
    if (bottomNavSpacing === 'extra') {
      return 'max(calc(env(safe-area-inset-bottom, 0px) + 28px), 48px)';
    }

    // AUTO MODE:
    // 1. Device/browser already exposes a real bottom inset (iOS gesture bar, Android edge-to-edge gesture/3-button inset)
    if (metrics.safeAreaBottomPx >= 12) {
      return 'calc(env(safe-area-inset-bottom, 0px) + 6px)';
    }

    // 2. Android edge-to-edge / standalone PWA where env(safe-area-inset-bottom) is 0 and system 3-button keys may overlap
    const screenDiff = Math.max(0, metrics.screenHeight - metrics.height);
    if (metrics.isAndroid && (metrics.isStandalone || screenDiff < 44)) {
      return 'max(calc(env(safe-area-inset-bottom, 0px) + 12px), 40px)';
    }

    // 3. Regular mobile browser where browser UI already clears system 3-button keys above viewport
    if (metrics.isSmallScreen) {
      return 'max(calc(env(safe-area-inset-bottom, 0px) + 6px), 8px)';
    }
    return 'max(calc(env(safe-area-inset-bottom, 0px) + 8px), 10px)';
  })();

  if (metrics.isKeyboardOpen) {
    return null;
  }

  return (
    <nav
      ref={navRef}
      aria-label={language === 'bn' ? 'মূল নেভিগেশন' : 'Primary Navigation'}
      className="fixed bottom-0 left-0 right-0 z-40 bg-white/98 dark:bg-[#0E1416]/98 backdrop-blur-xl border-t border-[#D7E9E7] dark:border-[#22353B] transition-all shadow-[0_-4px_25px_rgba(0,0,0,0.08)] select-none pt-1.5"
      style={{
        paddingBottom: computedBottomPadding,
      }}
    >
      <div className="w-full max-w-lg mx-auto grid grid-cols-5 items-center px-1 xs:px-2 sm:px-3 gap-0.5 xs:gap-1 min-h-[48px] sm:min-h-[54px]">
        {navItems.map((item) => {
          const isActive =
            currentTab === item.id ||
            (item.id === 'more' &&
              (currentTab === 'ruqyah' ||
                currentTab === 'dua' ||
                currentTab === 'tasbeeh' ||
                currentTab === 'tracker' ||
                currentTab === 'masala' ||
                currentTab === 'salahGuide' ||
                currentTab === 'salah-guide' ||
                currentTab === 'zakat' ||
                currentTab === 'hijri-calendar' ||
                currentTab === 'hadith' ||
                currentTab === 'qibla'));

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleTabClick(item.id)}
              className="group flex flex-col items-center justify-center w-full min-h-[46px] py-0.5 cursor-pointer transition-all relative focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2DD4BF] rounded-2xl active:scale-95"
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
            >
              <div
                className={`flex flex-col items-center justify-center w-full max-w-[80px] py-1 px-1 rounded-2xl transition-all duration-200 relative ${
                  isActive
                    ? 'bg-[#EAF5F4] dark:bg-[#16272B] text-[#083B40] dark:text-[#2DD4BF] shadow-2xs border border-[#B9E2DD]/80 dark:border-[#2DD4BF]/30'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#083B40] dark:hover:text-[#2DD4BF] border border-transparent'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="w-5 h-[2.5px] rounded-full bg-[#083B40] dark:bg-[#2DD4BF] mb-0.5"
                  />
                )}

                <div className="transition-transform duration-200 shrink-0">
                  {item.icon}
                </div>

                <span
                  className={`w-full text-center mt-0.5 transition-colors leading-tight tracking-tight font-sans block select-none truncate px-0.5 ${
                    metrics.isVeryNarrow
                      ? 'text-[9.5px]'
                      : 'text-[clamp(10px,2.6vw,12px)]'
                  } ${
                    isActive
                      ? 'font-bold text-[#083B40] dark:text-[#2DD4BF]'
                      : 'font-semibold text-slate-600 dark:text-slate-300 group-hover:text-[#083B40] dark:group-hover:text-[#2DD4BF]'
                  }`}
                >
                  {item.label}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
