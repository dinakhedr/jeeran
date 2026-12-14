"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

// Form building blocks that match the mockups: white cards, label on top,
// lilac borders, indigo selected state. Nothing here may wrap to two lines.

export const inputCls =
  "h-12 w-full min-w-0 rounded-xl border-[1.5px] border-lilac-2 bg-white px-3.5 text-16 font-semibold text-ink outline-none focus:border-indigo";

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-center justify-between gap-2 text-13 font-semibold text-muted">
        <span className="truncate">{label}</span>
        {hint}
      </span>
      {children}
    </label>
  );
}

/** Two to four options side by side, like the InstaPay / Cash switch. */
export function Segmented<T extends string>({
  name,
  value,
  options,
  onChange,
}: {
  name: string;
  value: T;
  options: { value: T; label: string }[];
  onChange?: (v: T) => void;
}) {
  return (
    <div className="flex gap-1 rounded-xl bg-lilac p-1" role="radiogroup">
      {options.map((o) => (
        <label
          key={o.value}
          className={`flex h-10 min-w-0 grow basis-0 cursor-pointer items-center justify-center rounded-[9px] px-2 text-15 font-semibold ${
            value === o.value ? "bg-indigo text-white" : "text-indigo"
          }`}
        >
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={value === o.value}
            onChange={() => onChange?.(o.value)}
            className="sr-only"
          />
          <span className="truncate">{o.label}</span>
        </label>
      ))}
    </div>
  );
}

export function SubmitButton({ children, pendingText }: { children: ReactNode; pendingText: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="flex h-[52px] w-full items-center justify-center rounded-2xl bg-indigo text-16 font-bold text-white disabled:opacity-60"
    >
      <span className="truncate">{pending ? pendingText : children}</span>
    </button>
  );
}

export function ErrorNote({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <p role="alert" className="m-0 rounded-xl bg-red-soft px-3.5 py-2.5 text-14 font-semibold text-red-ink">
      {text}
    </p>
  );
}
