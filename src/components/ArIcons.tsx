export function FingerCountIcon({
  count,
  size = 20,
}: {
  count: 1 | 2 | 3 | 4;
  size?: number;
}) {
  if (count === 1) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 12V4.5a1.5 1.5 0 0 1 3 0V11" />
        <path d="M13 11a1.5 1.5 0 0 1 3 0v1.5" />
        <path d="M16 12a1.5 1.5 0 0 1 3 0v3a6 6 0 0 1-6 6h-1.5a5.5 5.5 0 0 1-5-3.2L5 14.5a1.5 1.5 0 0 1 2.4-1.7L10 15" />
      </svg>
    );
  }
  if (count === 2) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9.5 12V4.5a1.5 1.5 0 0 1 3 0V11" />
        <path d="M12.5 11V4a1.5 1.5 0 0 1 3 0v8" />
        <path d="M15.5 12a1.5 1.5 0 0 1 3 0v3a6 6 0 0 1-6 6h-1.2a5.5 5.5 0 0 1-4.8-2.9L5.2 15a1.5 1.5 0 0 1 2.3-1.8L9.5 15" />
      </svg>
    );
  }
  if (count === 3) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M8 12V5a1.4 1.4 0 0 1 2.8 0v6" />
        <path d="M10.8 11V4a1.4 1.4 0 0 1 2.8 0v7" />
        <path d="M13.6 11V5.2a1.4 1.4 0 0 1 2.8 0v7.3" />
        <path d="M16.4 12.2a1.4 1.4 0 0 1 2.6.8v2.5a6 6 0 0 1-6 6h-1a5.5 5.5 0 0 1-5-3.2L5.5 15a1.4 1.4 0 0 1 2.2-1.6" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6.8 13V6.2a1.3 1.3 0 0 1 2.6 0V11" />
      <path d="M9.4 11V4.5a1.3 1.3 0 0 1 2.6 0V11" />
      <path d="M12 11V4.2a1.3 1.3 0 0 1 2.6 0V11" />
      <path d="M14.6 11V6a1.3 1.3 0 0 1 2.6 0v7" />
      <path d="M17.2 13v2.5a6 6 0 0 1-6 6h-1a5.5 5.5 0 0 1-5-3.3L4.4 15.5a1.4 1.4 0 0 1 2.4-1.4" />
    </svg>
  );
}

export function KickDrumIcon({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="17" cy="18" r="10.5" />
      <circle cx="17" cy="18" r="6.5" strokeOpacity="0.55" />
      <path d="M24.5 10.5L28 13v10l-3.5 2.5" />
      <path d="M10 27.5L7.5 31M24 27.5L26.5 31" />
      <path d="M17 7.5v2M17 26.5v2M6.5 18h2M25.5 18h2" strokeOpacity="0.6" />
    </svg>
  );
}

export function SnareDrumIcon({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="18" cy="16" rx="11" ry="4" />
      <path d="M7 16v9c0 2.2 4.9 4 11 4s11-1.8 11-4v-9" />
      <path d="M11 19.5v8.5M18 20v9M25 19.5v8.5" strokeOpacity="0.6" />
      <path d="M10 8l7 6M26 8l-7 6" />
    </svg>
  );
}

export function HiHatIcon({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 6v25" />
      <path d="M6 17c4-3.2 8-4.5 12-4.5s8 1.3 12 4.5H6Z" />
      <path d="M7 19.8h22c-3.5 2.2-7.2 3.2-11 3.2s-7.5-1-11-3.2Z" />
      <path d="M13 31h10" />
    </svg>
  );
}

export function ClapIcon({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 28l-5.2-5.2a3.5 3.5 0 0 1 0-5l6.8-6.8a1.5 1.5 0 0 1 2.1 2.1l-3.5 3.5" />
      <path d="M18.2 13.6l3.4-3.4a1.5 1.5 0 0 1 2.1 2.1l-4.5 4.5" />
      <path d="M21.5 14.5l3.2-3.2a1.5 1.5 0 0 1 2.1 2.1l-5 5" />
      <path d="M23.5 17.8l2.2-2.2a1.5 1.5 0 0 1 2.1 2.1l-6.2 6.2a5.5 5.5 0 0 1-7.8 0" />
      <path d="M11 8l1.2 2.4M16 6l.2 2.6M7.5 12.5l2.4.8" strokeOpacity="0.8" />
    </svg>
  );
}

export function BassWaveIcon({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 18h4l3-9 4.5 18 4.5-14 3.5 10 3-5h5.5" />
    </svg>
  );
}

export function MelodyChordIcon({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M13 25V10l14-3v15" />
      <circle cx="10" cy="25" r="3" />
      <circle cx="24" cy="22" r="3" />
    </svg>
  );
}

export function FxDialIcon({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="18" cy="18" r="10" />
      <path d="M18 18l5.5-5.5" />
      <path d="M18 4v2M18 30v2M4 18h2M30 18h2" strokeOpacity="0.6" />
    </svg>
  );
}
