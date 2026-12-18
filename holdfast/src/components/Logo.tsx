export function LogoMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="#ff6a13" />
      <path d="M9 7v18M23 7v18M9 16h14" stroke="#1a1a1a" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2 font-display text-2xl font-bold tracking-wide">
      <LogoMark />
      Holdfast
    </span>
  );
}
