import React, { useId } from 'react';

interface KamweflexSaveIconProps {
  saved?: boolean;
  className?: string;
}

/**
 * Branded Kamweflex Save / Bookmark icon.
 * Combines a clear, recognizable bookmark ribbon silhouette with
 * the Spotify Green (#1DB954) & KM Coin gold/amber (#FFD000 -> #FFA42B) accent.
 */
export const KamweflexSaveIcon: React.FC<KamweflexSaveIconProps> = ({
  saved = false,
  className = 'w-4 h-4',
}) => {
  const uid = useId().replace(/:/g, '');
  const fillGradId = `kfx-save-fill-${uid}`;
  const accentGradId = `kfx-save-accent-${uid}`;

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={fillGradId} x1="4" y1="2" x2="20" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1DB954" />
          <stop offset="65%" stopColor="#1ED760" />
          <stop offset="100%" stopColor="#FFD000" />
        </linearGradient>
        <linearGradient id={accentGradId} x1="7" y1="9" x2="17" y2="14" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFD000" />
          <stop offset="100%" stopColor="#FFA42B" />
        </linearGradient>
      </defs>

      {saved ? (
        <>
          <path
            d="M6.25 3.25C5.42 3.25 4.75 3.92 4.75 4.75V20.55C4.75 21.17 5.45 21.53 5.95 21.16L12 16.72L18.05 21.16C18.55 21.53 19.25 21.17 19.25 20.55V4.75C19.25 3.92 18.58 3.25 17.75 3.25H6.25Z"
            fill={`url(#${fillGradId})`}
            stroke="#1DB954"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path
            d="M8.8 10.6L11.05 12.8L15.4 8.2"
            stroke="#050505"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          <path
            d="M6.5 3.5C5.67 3.5 5 4.17 5 5V20.35C5 20.93 5.65 21.27 6.13 20.92L12 16.65L17.87 20.92C18.35 21.27 19 20.93 19 20.35V5C19 4.17 18.33 3.5 17.5 3.5H6.5Z"
            stroke="currentColor"
            strokeWidth="1.85"
            strokeLinejoin="round"
          />
          <path
            d="M8.75 8.5H15.25"
            stroke={`url(#${accentGradId})`}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
};
