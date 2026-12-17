// Shared class names. Kept out of "use client" files so server pages can use them too.
export const inputCls =
  "h-12 w-full min-w-0 rounded-xl border-[1.5px] border-lilac-2 bg-white px-3.5 text-16 font-semibold text-ink outline-none focus:border-indigo";

/** Banner colours a fee type can pick: background, title and subtitle classes, and the swatch. */
export const feeBanner: Record<string, { bg: string; fg: string; sub: string; swatch: string }> = {
  indigo: { bg: "bg-indigo", fg: "text-white", sub: "text-lilac-2", swatch: "#2B2D6E" },
  violet: { bg: "bg-indigo-2", fg: "text-white", sub: "text-lilac", swatch: "#5B5E9E" },
  amber: { bg: "bg-amber", fg: "text-ink", sub: "text-amber-ink", swatch: "#F5B83D" },
  green: { bg: "bg-green-ink", fg: "text-white", sub: "text-green-badge", swatch: "#0B5E4E" },
  orange: { bg: "bg-late", fg: "text-white", sub: "text-amber-soft", swatch: "#C2410C" },
};
