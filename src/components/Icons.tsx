// Small stroke icons from the mockups. Direction arrows flip in Arabic.
type P = { size?: number; className?: string; color?: string };

export function LogoMark({ size = 36, className }: P) {
  const W = "#E9E8F2";
  const A = "#F5B83D";
  const win = (x: number, y: number, c = W) => <rect key={`${x}-${y}`} x={x} y={y} width="10" height="10" rx="2" fill={c} />;
  return (
    <svg role="img" aria-label="Jeeran" width={size} height={size} viewBox="0 0 120 120" className={className}>
      <rect x="16" y="30" width="40" height="78" rx="5" fill="#2B2D6E" />
      <rect x="64" y="12" width="40" height="96" rx="5" fill="#5B5E9E" />
      {win(24, 42)}
      {win(40, 42, A)}
      {win(24, 60)}
      {win(40, 60)}
      {win(24, 78)}
      {win(40, 78)}
      {win(72, 24)}
      {win(88, 24)}
      {win(72, 42, A)}
      {win(88, 42)}
      {win(72, 60)}
      {win(88, 60)}
      {win(72, 78)}
      {win(88, 78)}
      <rect x="30" y="94" width="12" height="14" rx="2" fill={W} />
    </svg>
  );
}

const base = (size: number, color: string, sw = 2.5) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: color,
  strokeWidth: sw,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
});

/** Points "forward": right in English, left in Arabic. */
export function ChevronForward({ size = 18, color = "currentColor", className = "" }: P) {
  return (
    <svg {...base(size, color)} className={`rtl:-scale-x-100 ${className}`}>
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

export function ChevronBack({ size = 18, color = "currentColor", className = "" }: P) {
  return (
    <svg {...base(size, color)} className={`rtl:-scale-x-100 ${className}`}>
      <path d="M15 6l-6 6 6 6" />
    </svg>
  );
}

export function ChevronDown({ size = 16, color = "currentColor", className = "" }: P) {
  return (
    <svg {...base(size, color)} className={className}>
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

export function PhoneIcon({ size = 18, color = "#2B2D6E" }: P) {
  return (
    <svg {...base(size, color, 2)}>
      <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />
    </svg>
  );
}

export function WhatsAppIcon({ size = 18, color = "#0B5E4E" }: P) {
  return (
    <svg {...base(size, color, 2)}>
      <path d="M3 21l1.65-3.8A9 9 0 1 1 8 20.5L3 21" />
      <path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1" />
    </svg>
  );
}

export function HouseIcon({ size = 12, color = "#FFFFFF" }: P) {
  return (
    <svg {...base(size, color, 2.5)}>
      <path d="M4 11l8-7 8 7v9h-16z" />
    </svg>
  );
}

export function KeyIcon({ size = 12, color = "#FFFFFF" }: P) {
  return (
    <svg {...base(size, color, 2.5)}>
      <circle cx="8" cy="15" r="4" />
      <path d="M11 12l9-9M17 6l3 3" />
    </svg>
  );
}

export function NavIcon({ name, color }: { name: "home" | "flats" | "payments" | "expenses" | "more" | "projects"; color: string }) {
  const p = { ...base(24, color, 2) };
  switch (name) {
    case "home":
      return <svg {...p}><path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z" /></svg>;
    case "flats":
      return <svg {...p}><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 7h2M14 7h2M8 11h2M14 11h2M10 21v-4h4v4" /></svg>;
    case "payments":
      return <svg {...p}><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18M7 15h4" /></svg>;
    case "expenses":
      return <svg {...p}><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></svg>;
    case "projects":
      return <svg {...p}><path d="M3 21h18M5 21V9l7-5 7 5v12" /><path d="M9 21v-6h6v6" /></svg>;
    case "more":
      return <svg {...p}><circle cx="5" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="19" cy="12" r="1.5" /></svg>;
  }
}

export function GoogleG({ size = 20 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export function PlusIcon({ size = 16, color = "currentColor" }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" aria-hidden>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function CheckIcon({ size = 16, color = "currentColor" }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

export function CalendarIcon({ size = 18, color = "currentColor" }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </svg>
  );
}

export function PencilIcon({ size = 16, color = "currentColor" }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 20h4L19 9l-4-4L4 16v4z" />
      <path d="M13.5 6.5l4 4" />
    </svg>
  );
}

export function TrashIcon({ size = 18, color = "currentColor" }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13M9 7V4h6v3" />
    </svg>
  );
}

export function CloseIcon({ size = 16, color = "currentColor" }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={3.5} strokeLinecap="round" aria-hidden>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}
