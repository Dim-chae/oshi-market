"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card } from "@/components/Card";
import {
  NamePicker,
  SuggestInput,
  type NameOption,
} from "@/components/NamePicker";
import { useAuth } from "@/components/useAuth";
import type { TitleOption } from "@/lib/data";
import { uploadListingPhotos } from "@/lib/photos";
import { supabase } from "@/lib/supabase";
import {
  GOODS_TYPE_LABEL,
  PACKAGE_LABEL,
  SHIP_METHOD_LABEL,
  SHIP_METHODS,
  type BodyGrade,
  type BoxGrade,
  type Franchise,
  type GoodsType,
  type Listing,
  type Product,
  type ShipMethod,
} from "@/lib/types";

const MAX_PHOTOS = 8;

const BODY_GRADES: { value: BodyGrade; hint: string }[] = [
  { value: "A", hint: "흠집·변색 없음" },
  { value: "B", hint: "가까이 봐야 보이는 작은 흠" },
  { value: "C", hint: "눈에 띄는 흠·파손" },
];

const BOX_GRADES: { value: Exclude<BoxGrade, "none">; hint: string }[] = [
  { value: "A", hint: "새것 같음" },
  { value: "B", hint: "작은 눌림·구김·스크래치" },
  { value: "C", hint: "찢어짐·큰 눌림" },
];

// 미개봉이면 본체는 묻지 않는다
type PackState = "sealed" | "opened" | "none";
const packStates = (pack: string): { value: PackState; label: string }[] => [
  { value: "sealed", label: "미개봉" },
  { value: "opened", label: `개봉, ${pack} 있음` },
  { value: "none", label: `${pack} 없음` },
];

const GOODS_TYPES = (Object.keys(GOODS_TYPE_LABEL) as GoodsType[]).map(
  (value) => ({
    value,
    label: GOODS_TYPE_LABEL[value],
  }),
);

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
          className={`flex-1 rounded py-2 text-[13px] ${
            o.value === value ? "bg-accent font-bold text-white" : "bg-chip"
          }`}
        >
          {o.label ?? o.value}
        </button>
      ))}
    </div>
  );
}

// 등급 한 줄: 이름 | A B C, 아래에 고른 등급 설명
function GradeRow<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; hint: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="w-8 shrink-0 pt-2 text-[13px] font-bold">{label}</span>
      <div className="grow">
        <Choice options={options} value={value} onChange={onChange} />
        <p className="mt-1 text-xs text-sub">
          {options.find((o) => o.value === value)?.hint}
        </p>
      </div>
    </div>
  );
}

// 여러 개 고르기: 고른 건 칩으로, 더 고를 땐 같은 검색 칸
function MultiNamePicker({
  options,
  values,
  onChange,
  placeholder,
}: {
  options: NameOption[];
  values: string[];
  onChange: (values: string[]) => void;
  placeholder: string;
}) {
  return (
    <>
      {values.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {values.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => onChange(values.filter((x) => x !== v))}
              className="rounded bg-accent px-3 py-1.5 text-sm font-bold text-white"
            >
              {v} ×
            </button>
          ))}
        </div>
      )}
      <NamePicker
        options={options.filter((o) => !values.includes(o.name))}
        value=""
        onChange={(name) => name && onChange([...values, name])}
        placeholder={placeholder}
      />
    </>
  );
}

export function SellForm({
  products,
  franchises,
  suggestions,
  initial,
}: {
  products: Product[];
  franchises: Franchise[];
  suggestions: {
    franchises: NameOption[];
    characters: Record<string, NameOption[]>;
    titles: TitleOption[];
  };
  // 있으면 수정 모드
  initial?: Listing;
}) {
  const user = useAuth();
  const router = useRouter();
  const [isSet, setIsSet] = useState(initial?.isSet ?? false);
  const [setFranchises, setSetFranchises] = useState<string[]>(
    initial?.setFranchises ?? [],
  );
  const [setCharacters, setSetCharacters] = useState<string[]>(
    initial?.setCharacters ?? [],
  );
  const [franchise, setFranchise] = useState(initial?.franchiseName ?? "");
  const [character, setCharacter] = useState(initial?.character ?? "");
  const [goodsType, setGoodsType] = useState<GoodsType>(
    initial?.goodsType ?? "plush",
  );
  // "" = 아직 안 고름, "free" = 목록에 없어서 제목 직접 입력
  const [productId, setProductId] = useState(
    initial ? (initial.productId ?? "free") : "",
  );
  const [title, setTitle] = useState(initial?.title ?? "");
  const [bodyGrade, setBodyGrade] = useState<BodyGrade>(
    initial?.bodyGrade ?? "A",
  );
  const [packState, setPackState] = useState<PackState>(
    !initial || initial.sealed
      ? "sealed"
      : initial.boxGrade === "none"
        ? "none"
        : "opened",
  );
  const [packGrade, setPackGrade] = useState<Exclude<BoxGrade, "none">>(
    initial && initial.boxGrade !== "none" ? initial.boxGrade : "A",
  );
  const [shipMethods, setShipMethods] = useState<ShipMethod[]>(
    initial?.shipMethods ?? ["normal"],
  );
  // 판매자 기본 택배비. 매물 택배비가 이것과 같으면 비워서 저장 (기본값 바꾸면 같이 따라감)
  const [defaultFees, setDefaultFees] = useState<Record<ShipMethod, number>>({
    normal: 3800,
    half: 2000,
  });
  const [shipFees, setShipFees] = useState<Partial<Record<ShipMethod, string>>>(
    Object.fromEntries(
      Object.entries(initial?.shipFees ?? {}).map(([k, v]) => [k, String(v)]),
    ),
  );
  const sealed = packState === "sealed";
  const boxGrade: BoxGrade = packState === "none" ? "none" : packGrade;
  const [price, setPrice] = useState(initial ? String(initial.price) : "");
  const [quantity, setQuantity] = useState(initial?.quantity ?? 1);
  const [memo, setMemo] = useState(initial?.memo ?? "");
  // 이미 올라간 사진은 file 없이 preview(URL)만
  const [photos, setPhotos] = useState<{ file?: File; preview: string }[]>(
    initial?.photos.map((preview) => ({ preview })) ?? [],
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("sellers")
      .select("ship_fees")
      .eq("user_id", user.id)
      .single()
      .then(({ data }) => {
        if (data) setDefaultFees(data.ship_fees);
      });
  }, [user]);
  const [editingFees, setEditingFees] = useState(
    Object.keys(initial?.shipFees ?? {}).length > 0,
  );
  const feeInput = (m: ShipMethod) => shipFees[m] ?? String(defaultFees[m]);
  const feeToSave = (m: ShipMethod) => {
    const v = Number(feeInput(m));
    return shipMethods.includes(m) && v !== defaultFees[m] ? v : null;
  };
  const [error, setError] = useState("");

  const franchiseIdByName = new Map(franchises.map((f) => [f.name, f.id]));
  const candidates = products.filter(
    (p) =>
      p.franchiseId === franchiseIdByName.get(franchise.trim()) &&
      p.type === goodsType &&
      (!character.trim() || p.character === character.trim()),
  );
  const pack = isSet ? "포장" : PACKAGE_LABEL[goodsType];
  const isFree = isSet || productId === "free" || candidates.length === 0;
  const needsDefectPhoto =
    (!sealed && bodyGrade !== "A") || boxGrade === "B" || boxGrade === "C";
  const canSubmit =
    (isSet ? setFranchises.length > 0 : franchise.trim()) &&
    (isFree ? title.trim() : candidates.some((p) => p.id === productId)) &&
    Number(price) > 0 &&
    photos.length > 0 &&
    shipMethods.length > 0;

  function addPhotos(files: FileList | null) {
    if (!files) return;
    const added = [...files].map((file) => ({
      file,
      preview: URL.createObjectURL(file),
    }));
    setPhotos((prev) => [...prev, ...added].slice(0, MAX_PHOTOS));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setError("");
    let photoUrls: string[];
    try {
      const uploaded = await uploadListingPhotos(
        user.id,
        photos.flatMap((p) => (p.file ? [p.file] : [])),
      );
      photoUrls = photos.map((p) => (p.file ? uploaded.shift()! : p.preview));
    } catch {
      setBusy(false);
      setError("사진 업로드 실패");
      return;
    }
    const product = isFree
      ? undefined
      : products.find((p) => p.id === productId);
    const fields = {
      product_id: product?.id ?? null,
      title: product ? null : title.trim(),
      franchise_name: isSet ? setFranchises[0] : franchise.trim(),
      character: isSet
        ? null
        : (product?.character ?? character.trim()) || null,
      goods_type: isSet ? "etc" : goodsType,
      is_set: isSet,
      set_franchises: isSet ? setFranchises : [],
      set_characters: isSet ? setCharacters : [],
      price: Number(price),
      box_grade: boxGrade,
      body_grade: sealed ? "A" : bodyGrade,
      sealed,
      memo: memo.trim() || null,
      photos: photoUrls,
      quantity,
      ship_methods: shipMethods,
      ship_fees: Object.fromEntries(
        SHIP_METHODS.flatMap((m) =>
          feeToSave(m) === null ? [] : [[m, feeToSave(m)]],
        ),
      ),
    };
    let id = initial?.id;
    if (initial) {
      const { error } = await supabase
        .from("listings")
        .update(fields)
        .eq("id", initial.id);
      if (error) id = undefined;
    } else {
      const { data: seller } = await supabase
        .from("sellers")
        .select("id")
        .eq("user_id", user.id)
        .single();
      const { data } = await supabase
        .from("listings")
        .insert({ ...fields, seller_id: seller?.id })
        .select("id")
        .single();
      id = data?.id;
    }
    setBusy(false);
    if (!id) setError("저장 실패");
    else {
      router.push(`/listings/${id}`);
      router.refresh();
    }
  }

  if (user === undefined) return null;
  if (user === null) {
    return (
      <Card className="text-center">
        <p className="mb-3 text-sm">로그인이 필요합니다</p>
        <Link
          href="/login?next=/sell"
          className="inline-block rounded bg-accent px-6 py-3 font-bold text-white"
        >
          로그인하기
        </Link>
      </Card>
    );
  }

  const input = "h-11 w-full rounded border border-line bg-card px-3 text-sm";
  const label = "mb-1.5 text-[13px] font-bold";

  return (
    <form onSubmit={submit} className="md:mx-auto md:w-full md:max-w-xl">
      <Card>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {photos.length < MAX_PHOTOS && (
            <label className="flex size-[72px] shrink-0 cursor-pointer flex-col items-center justify-center rounded border border-line text-sub">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.6}
                className="size-6"
                aria-hidden="true"
              >
                <rect x="3" y="6" width="18" height="14" rx="2" />
                <circle cx="12" cy="13" r="3.5" />
                <path d="M9 6l1.5-2h3L15 6" />
              </svg>
              <span className="text-[11px]">
                {photos.length}/{MAX_PHOTOS}
              </span>
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  addPhotos(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
          )}
          {photos.map((p, i) => (
            <div key={p.preview} className="relative size-[72px] shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.preview}
                alt=""
                className="size-full rounded object-cover"
              />
              {i === 0 && (
                <span className="absolute bottom-1 left-1 rounded bg-ink/70 px-1 text-[10px] text-white">
                  대표
                </span>
              )}
              <button
                type="button"
                aria-label="사진 빼기"
                onClick={() => setPhotos((prev) => prev.filter((x) => x !== p))}
                className="absolute top-1 right-1 size-5 rounded-full bg-ink/70 text-xs leading-none text-white"
              >
                ×
              </button>
            </div>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-sub">
          앞·뒤·전체 사진 필수
          {needsDefectPhoto && " · 하자 부위 사진 1장"}
        </p>
      </Card>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[15px] font-bold">
            {isSet ? "세트·일괄" : "상품"}
          </h2>
          <button
            type="button"
            onClick={() => setIsSet(!isSet)}
            className="text-xs text-sub underline"
          >
            {isSet ? "낱개로 올리기" : "세트·일괄로 올리기"}
          </button>
        </div>
        {isSet ? (
          <>
            <p className={label}>장르</p>
            <MultiNamePicker
              options={suggestions.franchises}
              values={setFranchises}
              onChange={setSetFranchises}
              placeholder=""
            />
            <p className={`mt-3 ${label}`}>
              캐릭터 <span className="font-normal text-sub">(선택)</span>
            </p>
            <MultiNamePicker
              options={setFranchises.flatMap(
                (f) => suggestions.characters[f] ?? [],
              )}
              values={setCharacters}
              onChange={setSetCharacters}
              placeholder=""
            />
            <p className={`mt-3 ${label}`}>세트 이름</p>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={input}
            />
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className={label}>장르</p>
                <NamePicker
                  options={suggestions.franchises}
                  value={franchise}
                  onChange={(name) => {
                    setFranchise(name);
                    setCharacter("");
                    setProductId("");
                  }}
                  placeholder=""
                />
              </div>
              <div>
                <p className={label}>
                  캐릭터 <span className="font-normal text-sub">(선택)</span>
                </p>
                <NamePicker
                  options={suggestions.characters[franchise] ?? []}
                  value={character}
                  onChange={(name) => {
                    setCharacter(name);
                    setProductId("");
                  }}
                  placeholder=""
                />
              </div>
            </div>

            <div className="mt-3 flex gap-1.5 overflow-x-auto">
              {GOODS_TYPES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => {
                    setGoodsType(t.value);
                    setProductId("");
                  }}
                  className={`shrink-0 rounded px-3 py-1.5 text-[13px] ${
                    t.value === goodsType
                      ? "bg-accent font-bold text-white"
                      : "bg-chip"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {candidates.length > 0 && (
              <div className="mt-3 flex flex-col gap-1.5">
                {candidates.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setProductId(p.id)}
                    className={`rounded px-3 py-2 text-left text-sm ${
                      p.id === productId
                        ? "bg-accent font-bold text-white"
                        : "bg-chip"
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setProductId("free")}
                  className={`rounded px-3 py-2 text-left text-sm ${
                    productId === "free"
                      ? "bg-accent font-bold text-white"
                      : "bg-chip text-sub"
                  }`}
                >
                  직접 입력
                </button>
              </div>
            )}

            {isFree && (
              <div className="mt-3">
                <p className={label}>상품 이름</p>
                <SuggestInput
                  suggestions={suggestions.titles
                    .filter(
                      (t) =>
                        t.franchise === franchise &&
                        t.goodsType === goodsType &&
                        (!character ||
                          !t.character ||
                          t.character === character),
                    )
                    .map((t) => t.title)}
                  value={title}
                  onChange={setTitle}
                  placeholder=""
                />
              </div>
            )}
          </>
        )}
      </Card>

      <Card className="flex flex-col gap-2.5">
        <h2 className="text-[15px] font-bold">상태</h2>
        <Choice
          options={packStates(pack)}
          value={packState}
          onChange={setPackState}
        />
        {packState !== "none" && (
          <GradeRow
            label={pack}
            options={BOX_GRADES}
            value={packGrade}
            onChange={setPackGrade}
          />
        )}
        {!sealed && (
          <GradeRow
            label="본체"
            options={BODY_GRADES}
            value={bodyGrade}
            onChange={setBodyGrade}
          />
        )}
      </Card>

      <Card>
        <div className="flex items-center gap-2">
          <input
            inputMode="numeric"
            value={price}
            onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))}
            placeholder="가격"
            className="h-11 w-0 grow rounded border border-line px-3 text-sm"
          />
          <span className="text-sm">원</span>
          <div className="ml-2 flex h-11 shrink-0 items-center rounded border border-line">
            <button
              type="button"
              aria-label="수량 줄이기"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="h-full px-3 text-sub"
            >
              −
            </button>
            <span className="w-10 text-center text-sm">{quantity}개</span>
            <button
              type="button"
              aria-label="수량 늘리기"
              onClick={() => setQuantity((q) => Math.min(99, q + 1))}
              className="h-full px-3 text-sub"
            >
              +
            </button>
          </div>
        </div>
        <input
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
          placeholder="메모 (선택)"
          className={`mt-2 ${input}`}
        />
        <div className="mt-3 grid grid-cols-2 gap-1.5">
          {SHIP_METHODS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() =>
                setShipMethods((prev) =>
                  prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m],
                )
              }
              className={`rounded py-2 text-[13px] ${
                shipMethods.includes(m)
                  ? "bg-accent font-bold text-white"
                  : "bg-chip"
              }`}
            >
              {SHIP_METHOD_LABEL[m]}{" "}
              <span className="font-normal opacity-80">
                {Number(feeInput(m)).toLocaleString("ko-KR")}원
              </span>
            </button>
          ))}
        </div>
        {/* 택배비는 MY 기본값. 이 매물만 다르게 받을 때만 펼쳐서 고친다 */}
        {editingFees ? (
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            {SHIP_METHODS.filter((m) => shipMethods.includes(m)).map((m) => (
              <label
                key={m}
                className="flex min-w-0 items-center gap-1 rounded border border-line px-2 text-xs"
              >
                <span className="shrink-0 text-sub">
                  {SHIP_METHOD_LABEL[m]}
                </span>
                <input
                  inputMode="numeric"
                  value={feeInput(m)}
                  onChange={(e) =>
                    setShipFees((prev) => ({
                      ...prev,
                      [m]: e.target.value.replace(/\D/g, ""),
                    }))
                  }
                  className="h-9 w-0 grow text-right text-sm outline-none"
                />
                <span className="text-sub">원</span>
              </label>
            ))}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setEditingFees(true)}
            className="mt-2 text-xs text-sub underline"
          >
            이 매물만 택배비 다르게
          </button>
        )}
      </Card>

      <div className="sticky bottom-0 mt-2 border-t border-line bg-card px-4 py-3">
        {error && (
          <p className="mb-2 text-center text-xs text-point">{error}</p>
        )}
        <button
          disabled={!canSubmit || busy}
          className="h-12 w-full rounded bg-accent font-bold text-white disabled:opacity-40"
        >
          {busy ? "사진 올리는 중…" : initial ? "수정하기" : "등록하기"}
        </button>
      </div>
    </form>
  );
}
