import { PACKAGE_LABEL, type Listing } from "@/lib/types";

const TONE = {
  A: "bg-good-soft text-good",
  B: "bg-chip text-sub",
  C: "bg-warn-soft text-warn",
};

function Chip({ label, tone, comfortable }: { label: string; tone: string; comfortable?: boolean }) {
  return (
    <span className={`rounded ${comfortable ? "px-2 py-1 text-xs" : "px-1.5 py-0.5 text-[11px]"} ${tone}`}>{label}</span>
  );
}

export function GradeChips({
  listing,
  comfortable = false,
}: {
  listing: Pick<Listing, "bodyGrade" | "boxGrade" | "sealed" | "goodsType">;
  comfortable?: boolean;
}) {
  const { bodyGrade, boxGrade, sealed, goodsType } = listing;
  const pack = PACKAGE_LABEL[goodsType];
  return (
    <div className="flex flex-wrap gap-1">
      {sealed ? (
        <Chip comfortable={comfortable} label="미개봉" tone={TONE.A} />
      ) : (
        <Chip comfortable={comfortable} label={`본체 ${bodyGrade}`} tone={TONE[bodyGrade]} />
      )}
      <Chip
        comfortable={comfortable}
        label={boxGrade === "none" ? `${pack} 없음` : `${pack} ${boxGrade}`}
        tone={boxGrade === "none" ? "bg-chip text-sub" : TONE[boxGrade]}
      />
    </div>
  );
}
