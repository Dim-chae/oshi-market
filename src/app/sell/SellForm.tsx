"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card } from "@/components/Card";
import { NamePicker, SuggestInput, type NameOption } from "@/components/NamePicker";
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
              className="rounded-full bg-accent px-3 py-1.5 text-sm font-bold text-white"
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
  const [franchise, setFranchise] = useState(
    initial?.franchiseName ?? franchises[0]?.name ?? "",
  );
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
  const [defaultFees, setDefaultFees] = useState<Record<ShipMethod, number>>({ normal: 3800, gs: 2000, cu: 1800, seven: 1980 });
  const [shipFees, setShipFees] = useState<Partial<Record<ShipMethod, string>>>(
    Object.fromEntries(
      Object.entries(initial?.shipFees ?? {}).map(([k, v]) => [k, String(v)]),
    ),
  );
  const sealed = packState === "sealed";
  const boxGrade: BoxGrade = packState === "none" ? "none" : packGrade;
  const [price, setPrice] = useState(initial ? String(initial.price) : "");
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
  const [editingFees, setEditingFees] = useState(Object.keys(initial?.shipFees ?? {}).length > 0);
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
      setError("사진을 올리지 못했어요. 잠시 뒤 다시 해주세요");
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
      ship_methods: shipMethods,
      ship_fees: Object.fromEntries(
        SHIP_METHODS.flatMap((m) => (feeToSave(m) === null ? [] : [[m, feeToSave(m)]])),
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
    if (!id) setError("저장하지 못했어요. 잠시 뒤 다시 해주세요");
    else {
      router.push(`/listings/${id}`);
      router.refresh();
    }
  }

  if (user === undefined) return null;
  if (user === null) {
    return (
      <Card className="text-center">
        <p className="mb-3 text-sm">판매하려면 로그인이 필요해요</p>
        <Link
          href="/login?next=/sell"
          className="inline-block rounded-2xl bg-accent px-6 py-3 font-bold text-white"
        >
          로그인하기
        </Link>
      </Card>
    );
  }

  const input =
    "h-11 w-full rounded-xl border border-line bg-card px-3 text-sm";

  return (
    <form onSubmit={submit} className="pb-4">
      <Card>
        <h2 className="mb-3 font-display text-[17px]">어떤 굿즈예요?</h2>
        <div className="mb-4">
          <Choice
            options={[
              { value: "single", label: "낱개" },
              { value: "set", label: "세트·일괄" },
            ]}
            value={isSet ? "set" : "single"}
            onChange={(v) => setIsSet(v === "set")}
          />
        </div>
        {isSet ? (
          <>
            <p className="mb-1.5 text-[13px] font-bold">
              장르{" "}
            </p>
            <MultiNamePicker
              options={suggestions.franchises}
              values={setFranchises}
              onChange={setSetFranchises}
              placeholder="예: 치이카와, 먼작귀, ㅊㅇ"
            />
            <p className="mt-3 mb-1.5 text-[13px] font-bold">
              들어 있는 캐릭터{" "}
              <span className="font-normal text-sub">(선택)</span>
            </p>
            <MultiNamePicker
              options={setFranchises.flatMap(
                (f) => suggestions.characters[f] ?? [],
              )}
              values={setCharacters}
              onChange={setSetCharacters}
              placeholder="예: 우사기, 토끼, ㅇㅅ"
            />
            <p className="mt-4 mb-1.5 text-[13px] font-bold">세트 이름</p>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 치이카와 마스코트 5종 일괄"
              className={input}
            />
          </>
        ) : (
          <>
            <p className="mb-1.5 text-[13px] font-bold">장르</p>
            <NamePicker
              options={suggestions.franchises}
              value={franchise}
              onChange={(name) => {
                setFranchise(name);
                setCharacter("");
                setProductId("");
              }}
              placeholder="예: 치이카와, 먼작귀, ㅊㅇ"
            />
            <p className="mt-3 mb-1.5 text-[13px] font-bold">
              캐릭터{" "}
              <span className="font-normal text-sub">(여럿이면 비워두기)</span>
            </p>
            <NamePicker
              options={suggestions.characters[franchise] ?? []}
              value={character}
              onChange={(name) => {
                setCharacter(name);
                setProductId("");
              }}
              placeholder="예: 우사기, 토끼, ㅇㅅ"
            />

            <p className="mt-3 mb-1.5 text-[13px] font-bold">종류</p>
            <div className="flex flex-wrap gap-1.5">
              {GOODS_TYPES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => {
                    setGoodsType(t.value);
                    setProductId("");
                  }}
                  className={`rounded-full px-3.5 py-2 text-sm ${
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
              <>
                <p className="mt-4 mb-1.5 text-[13px] font-bold">
                  이 중에 있나요?
                </p>
                <div className="flex flex-col gap-1.5">
                  {candidates.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setProductId(p.id)}
                      className={`rounded-xl px-3 py-2.5 text-left text-sm ${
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
                    className={`rounded-xl px-3 py-2.5 text-left text-sm ${
                      productId === "free"
                        ? "bg-accent font-bold text-white"
                        : "bg-chip text-sub"
                    }`}
                  >
                    목록에 없어요
                  </button>
                </div>
              </>
            )}

            {isFree && (
              <>
                <p className="mt-4 mb-1.5 text-[13px] font-bold">상품 이름</p>
                <SuggestInput
                  suggestions={suggestions.titles
                    .filter(
                      (t) =>
                        t.franchise === franchise &&
                        t.goodsType === goodsType &&
                        (!character || !t.character || t.character === character),
                    )
                    .map((t) => t.title)}
                  value={title}
                  onChange={setTitle}
                  placeholder="예: 우사기 쿠지 A상 인형"
                />
              </>
            )}
          </>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 font-display text-[17px]">상태 등급</h2>
        <Choice
          options={packStates(pack)}
          value={packState}
          onChange={setPackState}
        />
        {packState !== "none" && (
          <>
            <p className="mt-4 mb-2 text-[13px] font-bold">{pack} 상태</p>
            <Choice
              options={BOX_GRADES}
              value={packGrade}
              onChange={setPackGrade}
            />
            <p className="mt-1.5 text-xs text-sub">
              {BOX_GRADES.find((g) => g.value === packGrade)?.hint}
            </p>
          </>
        )}
        {!sealed && (
          <>
            <p className="mt-4 mb-2 text-[13px] font-bold">본체 상태</p>
            <Choice
              options={BODY_GRADES}
              value={bodyGrade}
              onChange={setBodyGrade}
            />
            <p className="mt-1.5 text-xs text-sub">
              {BODY_GRADES.find((g) => g.value === bodyGrade)?.hint}
            </p>
          </>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 font-display text-[17px]">사진</h2>
        <div className="flex flex-wrap gap-2">
          {photos.map((p, i) => (
            <div key={p.preview} className="relative size-[72px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.preview}
                alt=""
                className="size-full rounded-xl object-cover"
              />
              {i === 0 && (
                <span className="absolute bottom-1 left-1 rounded-md bg-ink/70 px-1 text-[10px] text-white">
                  대표
                </span>
              )}
              <button
                type="button"
                aria-label="사진 빼기"
                onClick={() => setPhotos((prev) => prev.filter((x) => x !== p))}
                className="absolute -top-1.5 -right-1.5 size-5 rounded-full bg-ink text-xs leading-none text-white"
              >
                ×
              </button>
            </div>
          ))}
          {photos.length < MAX_PHOTOS && (
            <label className="flex size-[72px] cursor-pointer flex-col items-center justify-center rounded-xl border-[1.5px] border-dashed border-line text-sub">
              <span className="text-xl leading-none">+</span>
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
        </div>
        <p className="mt-2 text-xs text-sub">
          앞·뒤·전체 사진은 꼭 올려주세요
          {needsDefectPhoto && ". 하자가 보이는 사진도 한 장 필요해요"}
        </p>
      </Card>

      <Card>
        <h2 className="mb-3 font-display text-[17px]">가격</h2>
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
        <p className="mt-4 mb-2 text-[13px] font-bold">
          배송 방법
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {SHIP_METHODS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() =>
                setShipMethods((prev) =>
                  prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m],
                )
              }
              className={`flex flex-col items-center rounded-xl py-2 text-sm ${
                shipMethods.includes(m)
                  ? "bg-accent font-bold text-white"
                  : "bg-chip"
              }`}
            >
              {SHIP_METHOD_LABEL[m]}
              <span className="text-xs font-normal opacity-80">
                {Number(feeInput(m)).toLocaleString("ko-KR")}원
              </span>
            </button>
          ))}
        </div>
        {/* 택배비는 MY 기본값. 이 매물만 다르게 받을 때만 펼쳐서 고친다 */}
        {editingFees ? (
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {SHIP_METHODS.filter((m) => shipMethods.includes(m)).map((m) => (
              <label key={m} className="flex min-w-0 items-center gap-1 rounded-xl border border-line px-2 text-xs">
                <span className="shrink-0 text-sub">{SHIP_METHOD_LABEL[m].split(" ")[0]}</span>
                <input
                  inputMode="numeric"
                  value={feeInput(m)}
                  onChange={(e) =>
                    setShipFees((prev) => ({ ...prev, [m]: e.target.value.replace(/\D/g, "") }))
                  }
                  className="h-9 w-0 grow text-right text-sm outline-none"
                />
                <span className="text-sub">원</span>
              </label>
            ))}
          </div>
        ) : (
          <button type="button" onClick={() => setEditingFees(true)} className="mt-2 text-xs text-sub underline">
            이 매물만 택배비 다르게
          </button>
        )}
      </Card>

      <div className="px-4 pt-4">
        <button
          disabled={!canSubmit || busy}
          className="h-13 w-full rounded-2xl bg-accent font-bold text-white disabled:opacity-40"
        >
          {initial ? "수정하기" : "등록하기"}
        </button>
        {busy && (
          <p className="mt-2 text-center text-xs text-sub">사진 올리는 중…</p>
        )}
        {error && (
          <p className="mt-2 text-center text-xs text-accent">{error}</p>
        )}
      </div>
    </form>
  );
}
