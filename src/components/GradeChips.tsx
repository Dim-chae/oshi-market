import type { BodyGrade, BoxGrade } from "@/lib/types";

const TONE = {
  A: "bg-good-soft text-good",
  B: "bg-chip text-sub",
  C: "bg-warn-soft text-warn",
};

function Chip({ label, tone }: { label: string; tone: string }) {
  return <span className={`rounded-full px-2 py-0.5 text-[11px] ${tone}`}>{label}</span>;
}

export function GradeChips({
  bodyGrade,
  boxGrade,
  sealed,
}: {
  bodyGrade: BodyGrade;
  boxGrade: BoxGrade;
  sealed?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-1">
      <Chip label={`본체 ${bodyGrade}`} tone={TONE[bodyGrade]} />
      <Chip
        label={boxGrade === "none" ? "박스 없음" : `박스 ${boxGrade}`}
        tone={boxGrade === "none" ? "bg-chip text-sub" : TONE[boxGrade]}
      />
      {sealed && <Chip label="미개봉" tone="bg-chip text-sub" />}
    </div>
  );
}
