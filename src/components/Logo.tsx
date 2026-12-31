/** Folio mark: an F whose middle arm is a play button. Mirrors public/favicon.svg and the extension's icons. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
      <rect width="64" height="64" rx="16" fill="#E3A857" />
      <path d="M19 12H45A3 3 0 0 1 48 15V17A3 3 0 0 1 45 20H24V49A3 3 0 0 1 21 52H19A3 3 0 0 1 16 49V15A3 3 0 0 1 19 12Z" fill="#1C150E" />
      <path d="M30 28V42L42.5 35Z" fill="#1C150E" stroke="#1C150E" strokeWidth="4" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ size = 32, className = '' }: { size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark size={size} />
      <span className="font-display font-bold tracking-tight" style={{ fontSize: size * 0.75 }}>Folio</span>
    </span>
  );
}
