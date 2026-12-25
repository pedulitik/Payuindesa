import React from 'react';

export const RiceTerraceDivider: React.FC<{ className?: string }> = ({
  className = '',
}) => (
  <div
    aria-hidden="true"
    className={`w-full overflow-hidden pointer-events-none select-none ${className}`}
  >
    <svg
      viewBox="0 0 1200 44"
      fill="none"
      preserveAspectRatio="none"
      className="w-full h-9 text-[#D3DDD0]"
    >
      <path
        d="M0 32C180 8 340 8 520 26C700 44 920 12 1200 22"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <path
        d="M0 38C210 18 390 16 580 32C770 46 960 22 1200 30"
        stroke="currentColor"
        strokeWidth="0.9"
        strokeOpacity="0.65"
      />
      <path
        d="M0 24C160 4 360 12 560 18C760 24 980 6 1200 14"
        stroke="currentColor"
        strokeWidth="0.7"
        strokeOpacity="0.4"
      />
    </svg>
  </div>
);

export const WovenBambooPattern: React.FC<{ className?: string }> = ({
  className = '',
}) => (
  <svg
    aria-hidden="true"
    className={`pointer-events-none select-none ${className}`}
    width="100%"
    height="100%"
  >
    <defs>
      <pattern
        id="payuin-anyaman-grid"
        width="36"
        height="36"
        patternUnits="userSpaceOnUse"
      >
        <path
          d="M0 18H18M18 0V18M18 18H36M18 18V36"
          stroke="currentColor"
          strokeWidth="0.75"
          strokeOpacity="0.22"
        />
        <path
          d="M6 6L12 12M24 24L30 30M24 12L30 6M6 30L12 24"
          stroke="currentColor"
          strokeWidth="0.6"
          strokeOpacity="0.14"
        />
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill="url(#payuin-anyaman-grid)" />
  </svg>
);

export const RiceStalkArt: React.FC<{ className?: string }> = ({
  className = '',
}) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 180 180"
    fill="none"
    className={`pointer-events-none select-none ${className}`}
  >
    <path
      d="M36 168C44 114 78 62 146 22"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    <path
      d="M72 114C62 102 60 88 66 74C76 82 82 96 72 114Z"
      stroke="currentColor"
      strokeWidth="1.2"
    />
    <path
      d="M94 86C84 74 84 58 92 46C102 54 106 70 94 86Z"
      stroke="currentColor"
      strokeWidth="1.2"
    />
    <path
      d="M118 58C110 48 112 34 122 24C130 32 130 46 118 58Z"
      stroke="currentColor"
      strokeWidth="1.2"
    />
    <path
      d="M84 104C98 100 112 104 122 114C108 120 94 118 84 104Z"
      stroke="currentColor"
      strokeWidth="1.2"
    />
    <path
      d="M106 76C120 72 134 76 144 86C130 92 116 90 106 76Z"
      stroke="currentColor"
      strokeWidth="1.2"
    />
    <circle cx="150" cy="20" r="3" fill="currentColor" fillOpacity="0.55" />
  </svg>
);
