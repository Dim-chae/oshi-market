import { PACKAGE_LABEL, type Listing } from "@/lib/types";

// 상태 등급은 배지 없이 글자로. A는 초록, C는 주황으로 의미만 구분한다.
const TONE = { A: "text-good", B: "text-ink", C: "text-warn" };

export function GradeChips({
  listing,
}: {
  listing: Pick<Listing, "bodyGrade" | "boxGrade" | "sealed" | "goodsType">;
}) {
  const { bodyGrade, boxGrade, sealed, goodsType } = listing;
  const pack = PACKAGE_LABEL[goodsType];
  return (
    <div data-grade className="flex flex-wrap gap-x-3 text-xs">
      {sealed ? <span className={TONE.A}>미개봉</span> : <span className={TONE[bodyGrade]}>본체 {bodyGrade}</span>}
      <span className={boxGrade === "none" ? "text-sub" : TONE[boxGrade]}>
        {boxGrade === "none" ? `${pack} 없음` : `${pack} ${boxGrade}`}
      </span>
    </div>
  );
}
