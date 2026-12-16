import React, { useState, useEffect } from 'react';
import { AppLogo } from './AppLogo';
import { AppLanguage } from '../types';

interface SplashScreenProps {
  onFinish: () => void;
  language?: AppLanguage;
  appName?: string;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  onFinish,
  language = 'bn',
  appName = 'Deen Day',
}) => {
  const [isExiting, setIsExiting] = useState(false);

  const handleExit = () => {
    if (isExiting) return;
    setIsExiting(true);
    setTimeout(() => {
      onFinish();
    }, 140);
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      handleExit();
    }, 520);
    return () => clearTimeout(timer);
  }, []);

  const subtitle =
    language === 'bn'
      ? 'কুরআন · নামাজ · দৈনিক সুন্নাহ'
      : language === 'ar'
      ? 'القرآن · الصلاة · الأذكار اليومية'
      : 'Quran · Prayer · Daily Sunnah';

  return (
    <div
      onClick={handleExit}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center px-6 select-none cursor-pointer bg-[#F3FAF9] dark:bg-[#0E1416] text-[#123234] dark:text-[#EAF2F1] transition-opacity duration-150 ${
        isExiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      aria-label="Deen Day"
    >
      <div className="flex flex-col items-center text-center">
        <AppLogo size={64} />
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#083B40] dark:text-white">
          {appName}
        </h1>
        <p className="mt-1 text-xs font-medium text-[#5E7475] dark:text-[#9AB2B0] tracking-wide">
          {subtitle}
        </p>
      </div>
    </div>
  );
};

export default SplashScreen;
