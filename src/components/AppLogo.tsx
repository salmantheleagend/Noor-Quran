import React from 'react';

interface AppLogoProps {
  size?: number;
  className?: string;
}

/**
 * Minimal geometric brand emblem for Deen Day:
 * Clean deep-teal rounded square framing a balanced crescent and dawn star.
 */
export const AppLogo: React.FC<AppLogoProps> = ({ size = 36, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 rounded-[28%] ${className}`}
      aria-label="Deen Day Logo"
    >
      <rect width="64" height="64" rx="18" fill="#083B40" />
      <rect
        x="1"
        y="1"
        width="62"
        height="62"
        rx="17"
        stroke="#B9E2DD"
        strokeOpacity="0.22"
        strokeWidth="1.5"
      />
      {/* Minimal Crescent */}
      <path
        d="M36.5 18.5C28.2 18.5 21.5 25.2 21.5 33.5C21.5 41.8 28.2 48.5 36.5 48.5C40.1 48.5 43.4 47.2 46 45C44.1 45.6 42.1 45.9 40 45.9C32.5 45.9 26.5 39.9 26.5 32.4C26.5 25.8 31.2 20.3 37.5 19.1C37.2 18.7 36.8 18.5 36.5 18.5Z"
        fill="#F3FAF9"
      />
      {/* Subtle Dawn Point */}
      <circle cx="42.5" cy="23.5" r="2.75" fill="#B9E2DD" />
    </svg>
  );
};

export default AppLogo;
