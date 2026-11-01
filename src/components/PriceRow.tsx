import { won } from "@/lib/format";

export function PriceRow({
  label,
  value,
  tone,
  strong,
}: {
  label: string;
  value: number | string;
  tone?: string;
  strong?: boolean;
}) {
  return (
    <div
      className={`flex justify-between ${strong ? "text-[15px] font-bold text-ink" : "text-[13px] text-sub"}`}
    >
      <span>{label}</span>
      <span className={tone}>
        {typeof value === "number" ? won(value) : value}
      </span>
    </div>
  );
}
