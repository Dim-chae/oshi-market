"use client";

import { useState } from "react";
import { Card } from "@/components/Card";
import type { BodyGrade, BoxGrade, Product } from "@/lib/types";

const BODY_GRADES: { value: BodyGrade; hint: string }[] = [
  { value: "A", hint: "흠집·변색 없음" },
  { value: "B", hint: "가까이 봐야 보이는 작은 흠" },
  { value: "C", hint: "눈에 띄는 흠·파손" },
];

const BOX_GRADES: { value: BoxGrade; label: string; hint: string }[] = [
  { value: "A", label: "A", hint: "새것 같음" },
  { value: "B", label: "B", hint: "작은 눌림·스크래치" },
  { value: "C", label: "C", hint: "찢어짐·큰 눌림" },
  { value: "none", label: "없음", hint: "박스·포장 없음" },
];

function Choice<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label?: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`flex-1 rounded-xl py-2.5 text-sm ${
            o.value === value ? "bg-accent font-bold text-white" : "bg-chip"
          }`}
        >
          {o.label ?? o.value}
        </button>
      ))}
    </div>
  );
}

export function SellForm({ products }: { products: Product[] }) {
  const [productId, setProductId] = useState("");
  const [bodyGrade, setBodyGrade] = useState<BodyGrade>("A");
  const [boxGrade, setBoxGrade] = useState<BoxGrade>("A");
  const [sealed, setSealed] = useState(false);
  const [price, setPrice] = useState("");
  const [memo, setMemo] = useState("");
  const [openChatUrl, setOpenChatUrl] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const needsDefectPhoto = bodyGrade !== "A" || boxGrade === "B" || boxGrade === "C";
  const canSubmit = productId && Number(price) > 0 && openChatUrl.startsWith("https://open.kakao.com/");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setSubmitted(true);
      }}
      className="pb-4"
    >
      <Card>
        <h2 className="mb-3 font-display text-[17px]">어떤 상품이에요?</h2>
        <select
          value={productId}
          onChange={(e) => setProductId(e.target.value)}
          className="h-11 w-full rounded-xl border border-line bg-card px-3 text-sm"
        >
          <option value="">상품 고르기</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Card>

      <Card>
        <h2 className="mb-3 font-display text-[17px]">상태 등급</h2>
        <p className="mb-2 text-[13px] font-bold">본체</p>
        <Choice options={BODY_GRADES} value={bodyGrade} onChange={setBodyGrade} />
        <p className="mt-1.5 text-xs text-sub">{BODY_GRADES.find((g) => g.value === bodyGrade)?.hint}</p>
        <p className="mt-4 mb-2 text-[13px] font-bold">박스·포장</p>
        <Choice options={BOX_GRADES} value={boxGrade} onChange={setBoxGrade} />
        <p className="mt-1.5 text-xs text-sub">{BOX_GRADES.find((g) => g.value === boxGrade)?.hint}</p>
        <label className="mt-4 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={sealed} onChange={(e) => setSealed(e.target.checked)} />
          미개봉
        </label>
      </Card>

      <Card>
        <h2 className="mb-3 font-display text-[17px]">사진</h2>
        <input type="file" accept="image/*" multiple className="text-sm" />
        <p className="mt-2 text-xs text-sub">
          앞·뒤·전체 사진은 꼭 올려주세요{needsDefectPhoto && ". 하자가 보이는 사진도 한 장 필요해요"}
        </p>
      </Card>

      <Card>
        <h2 className="mb-3 font-display text-[17px]">가격·연락</h2>
        <input
          inputMode="numeric"
          value={price}
          onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))}
          placeholder="가격 (원)"
          className="h-11 w-full rounded-xl border border-line px-3 text-sm"
        />
        <textarea
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
          placeholder="한 줄 메모 (선택)"
          rows={2}
          className="mt-2 w-full rounded-xl border border-line px-3 py-2 text-sm"
        />
        <input
          value={openChatUrl}
          onChange={(e) => setOpenChatUrl(e.target.value)}
          placeholder="오픈채팅 링크 (https://open.kakao.com/...)"
          className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm"
        />
      </Card>

      <div className="px-4 pt-4">
        <button
          disabled={!canSubmit}
          className="h-13 w-full rounded-2xl bg-accent font-bold text-white disabled:opacity-40"
        >
          등록하기
        </button>
        {submitted && (
          <p className="mt-2 text-center text-xs text-sub">DB를 아직 안 붙여서 저장은 안 돼요. 화면 확인용이에요</p>
        )}
      </div>
    </form>
  );
}
