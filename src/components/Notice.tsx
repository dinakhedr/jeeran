import { CheckIcon } from "./Icons";

/** Green "Saved" line shown after a form sends you back. */
export function SavedNotice({ text }: { text: string }) {
  return (
    <p role="status" className="m-0 flex items-center gap-2 rounded-xl bg-green-soft px-3.5 py-2.5 text-14 font-semibold text-green-ink">
      <CheckIcon size={16} />
      <span className="truncate">{text}</span>
    </p>
  );
}
