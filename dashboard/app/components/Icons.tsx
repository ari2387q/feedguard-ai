import React from 'react';

interface IconProps {
  size?: number;
  color?: string;
}

export const ShieldLogo: React.FC<IconProps> = ({ size = 26 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="fg-nav-shield" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#818cf8" />
        <stop offset="100%" stopColor="#6366f1" />
      </linearGradient>
    </defs>
    <path
      d="M12 2.5L4 5.8v5.7c0 5.1 3.4 9.7 8 11 4.6-1.3 8-5.9 8-11V5.8L12 2.5z"
      fill="url(#fg-nav-shield)"
      fillOpacity="0.18"
      stroke="url(#fg-nav-shield)"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path
      d="M9 12.2l2 2 4.2-4.4"
      stroke="#a5b4fc"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const ToxicIcon: React.FC<IconProps> = ({ size = 18, color = '#ef4444' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M12 3.2L2.8 19.5a1.2 1.2 0 001.04 1.8h16.32a1.2 1.2 0 001.04-1.8L12 3.2z"
      fill={color}
      fillOpacity="0.14"
      stroke={color}
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path d="M12 9.5v4.5" stroke={color} strokeWidth="2" strokeLinecap="round" />
    <circle cx="12" cy="17.2" r="1.1" fill={color} />
  </svg>
);

export const SpamIcon: React.FC<IconProps> = ({ size = 18, color = '#f59e0b' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle
      cx="12"
      cy="12"
      r="9"
      fill={color}
      fillOpacity="0.14"
      stroke={color}
      strokeWidth="1.8"
    />
    <path d="M7.5 16.5l9-9" stroke={color} strokeWidth="1.9" strokeLinecap="round" />
  </svg>
);

export const SearchGlassIcon: React.FC<IconProps> = ({ size = 18, color = '#60a5fa' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle
      cx="11"
      cy="11"
      r="7"
      fill={color}
      fillOpacity="0.14"
      stroke={color}
      strokeWidth="1.8"
    />
    <path d="M16.2 16.2L20.5 20.5" stroke={color} strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const ClockIcon: React.FC<IconProps> = ({ size = 18, color = '#a78bfa' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle
      cx="12"
      cy="12"
      r="9"
      fill={color}
      fillOpacity="0.14"
      stroke={color}
      strokeWidth="1.8"
    />
    <path d="M12 7v5l3.2 2" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
