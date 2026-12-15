"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavIcon } from "./Icons";

type Item = { href: string; label: string; icon: "home" | "flats" | "payments" | "expenses" | "more" | "projects"; exact?: boolean };

export function BottomNav({ items }: { items: Item[] }) {
  const path = usePathname();
  return (
    <nav className="sticky bottom-0 z-10 flex border-t border-[#DCDBEA] bg-white px-2 pt-1 pb-[max(14px,env(safe-area-inset-bottom))]">
      {items.map((it) => {
        const active = it.href === "/" || it.exact ? path === it.href : path.startsWith(it.href);
        const color = active ? "#2B2D6E" : "#7A7C9A";
        return (
          <Link
            key={it.href}
            href={it.href}
            className={`flex flex-1 flex-col items-center gap-[3px] py-2 text-11 no-underline ${active ? "font-bold text-indigo" : "font-medium text-faint"}`}
            aria-current={active ? "page" : undefined}
          >
            <NavIcon name={it.icon} color={color} />
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}
