import { amount } from "@/lib/format";

/** A number with its currency right beside it, never on its own line. */
export function Money({
  value,
  currency,
  className = "",
  currencyClassName = "",
}: {
  value: number;
  currency: string;
  className?: string;
  currencyClassName?: string;
}) {
  return (
    <span className="inline-flex items-baseline gap-1 whitespace-nowrap">
      <span className={className}>{amount(value)}</span>
      <span className={currencyClassName}>{currency}</span>
    </span>
  );
}
