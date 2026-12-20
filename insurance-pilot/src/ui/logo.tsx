/** Logo bouclier. `hat` : petit bonnet de Noël posé de travers (voir isChristmasSeason). */
export function Logo({ className = "h-9 w-9", hat = false }: { className?: string; hat?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={className} overflow="visible" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="var(--p)" />
      <path d="M32 13l15 6v11c0 10-6.4 17.6-15 21-8.6-3.4-15-11-15-21V19l15-6z" fill="#fff" />
      <path d="M25 32l5 5 9-10" fill="none" stroke="var(--p)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      {hat && (
        <g transform="rotate(18 52 6)">
          {/* bonnet */}
          <path d="M34 8 C40 -10 58 -16 70 -6 C64 -6 60 -2 58 8 Z" fill="#E11D48" />
          <path d="M58 8 C60 -2 64 -6 70 -6 C66 -2 64 2 63 8 Z" fill="#9F1239" opacity=".55" />
          {/* bordure de fourrure */}
          <rect x="30" y="4" width="36" height="10" rx="5" fill="#fff" />
          <rect x="30" y="10" width="36" height="4" rx="2" fill="#DCE8F6" />
          {/* pompon */}
          <circle cx="71" cy="-6" r="6" fill="#fff" />
          <circle cx="73" cy="-4" r="3" fill="#DCE8F6" />
        </g>
      )}
    </svg>
  );
}
