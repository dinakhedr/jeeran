import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronBack } from "./Icons";

/** Title row for inner screens: optional back button, title and subtitle, then actions. */
export function ScreenHeader({
  title,
  subtitle,
  backHref,
  backLabel,
  children,
}: {
  title: string;
  subtitle?: string;
  backHref?: string;
  backLabel?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-2.5">
      {backHref && (
        <Link href={backHref} aria-label={backLabel} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white">
          <ChevronBack color="#2B2D6E" />
        </Link>
      )}
      <div className="flex min-w-0 grow flex-col">
        <h1 className="m-0 truncate text-22 font-bold text-indigo">{title}</h1>
        {subtitle && <span className="truncate text-13 text-muted">{subtitle}</span>}
      </div>
      {children}
    </div>
  );
}
