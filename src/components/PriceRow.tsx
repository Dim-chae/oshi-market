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
      className={`flex justify-between ${strong ? "text-md font-bold text-ink" : "text-meta text-sub"}`}
    >
      <span>{label}</span>
      <span className={tone}>
        {typeof value === "number" ? won(value) : value}
      </span>
    </div>
  );
}
