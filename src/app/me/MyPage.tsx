"use client";

import { VerifiedBadge } from "@/components/VerifiedBadge";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Card } from "@/components/Card";
import { Thumb } from "@/components/Thumb";
import { useAuth } from "@/components/useAuth";
import { listingName, won } from "@/lib/format";
import { uploadListingPhotos } from "@/lib/photos";
import { WishList } from "./WishList";
import { supabase } from "@/lib/supabase";
import {
  SHIP_METHOD_LABEL,
  SHIP_METHODS,
  STORE_CHAINS,
  STORE_LABEL,
  type GoodsType,
  type Listing,
  type ShipMethod,
  type StoreChain,
} from "@/lib/types";

type SellerForm = {
  verified: boolean;
  id: string;
  nickname: string;
  avatarUrl: string;
  shipFees: Record<ShipMethod, string>;
  storeChains: StoreChain[];
  freeShippingOver: string;
};
type MyListing = {
  id: string;
  title: string | null;
  price: number;
  status: Listing["status"];
  quantity: number;
  photos: string[];
  goods_type: GoodsType;
  products: { name: string } | null;
};

// 상태 바꾸기 + 삭제
type ListingAction = Listing["status"] | "deleted";

const CONFIRM: Record<ListingAction, { title: string; action: string }> = {
  sold: {
    title: "판매완료로 변경할까요?",
    action: "판매완료",
  },
  hidden: { title: "이 매물을 숨길까요?", action: "숨기기" },
  active: { title: "다시 올릴까요?", action: "다시 올리기" },
  reserved: { title: "", action: "" },
  deleted: { title: "이 매물을 삭제할까요?", action: "삭제" },
};

const STATUS_LABEL: Record<Listing["status"], string> = {
  active: "판매 중",
  reserved: "거래 중",
  sold: "판매완료",
  hidden: "숨김",
};

function Row({
  label,
  right,
  onClick,
  href,
}: {
  label: string;
  right?: React.ReactNode;
  onClick?: () => void;
  href?: string;
}) {
  const body = (
    <>
      <span>{label}</span>
      <span className="flex items-center gap-1.5 text-sm text-sub">
        {right}
        <span aria-hidden="true">›</span>
      </span>
    </>
  );
  const cls = "flex w-full items-center justify-between py-3.5 text-[15px]";
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  );
}

function SubHeader({ title }: { title: string }) {
  return (
    <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-line bg-card px-4 md:static md:px-0">
      <Link href="/me" aria-label="뒤로" className="text-2xl leading-none">
        ‹
      </Link>
      <h1 className="text-base font-bold">{title}</h1>
    </header>
  );
}

function SaveButton({
  label,
  disabled,
}: {
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      disabled={disabled}
      className="mt-6 h-12 w-full rounded bg-accent text-sm font-bold text-white disabled:bg-line disabled:text-sub"
    >
      {label}
    </button>
  );
}

function Avatar({ url, className }: { url?: string; className: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt=""
      className={`shrink-0 rounded-full object-cover ${className}`}
    />
  ) : (
    <span className={`shrink-0 rounded-full bg-chip ${className}`} />
  );
}

export function MyPage() {
  const user = useAuth();
  const router = useRouter();
  // 메뉴 화면 → 각 설정은 ?v= 로 한 단계 들어간다 (뒤로가기 그대로 동작)
  const view = useSearchParams().get("v");
  const [listFilter, setListFilter] = useState<Listing["status"]>("active");
  const [seller, setSeller] = useState<SellerForm | null>(null);
  const [listings, setListings] = useState<MyListing[]>([]);
  const [saved, setSaved] = useState(false);
  const [todo, setTodo] = useState(0);
  const [bank, setBank] = useState({ bank: "", account: "", holder: "" });
  const [bankSaved, setBankSaved] = useState(false);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [listError, setListError] = useState("");
  // 상태 바꾸기는 한 번 확인받고
  const [confirming, setConfirming] = useState<{
    id: string;
    status: ListingAction;
  } | null>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: s } = await supabase
        .from("sellers")
        .select("*, seller_verifications(seller_id)")
        .eq("user_id", user.id)
        .single();
      if (!s) return;
      supabase.rpc("is_admin").then(({ data }) => setIsAdmin(!!data));
      setSeller({
        id: s.id,
        nickname: s.nickname,
        verified: !!s.seller_verifications?.seller_id,
        avatarUrl: s.avatar_url ?? "",
        shipFees: Object.fromEntries(
          SHIP_METHODS.map((m) => [m, String(s.ship_fees[m] ?? "")]),
        ) as Record<ShipMethod, string>,
        storeChains: s.store_chains,
        freeShippingOver: s.free_shipping_over
          ? String(s.free_shipping_over)
          : "",
      });
      const { data: rows } = await supabase
        .from("listings")
        .select(
          "id, title, price, status, quantity, photos, goods_type, products(name)",
        )
        .eq("seller_id", s.id)
        .is("removed_at", null)
        .order("created_at", { ascending: false })
        .returns<MyListing[]>();
      setListings(rows ?? []);
      const { count } = await supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("seller_id", s.id)
        .in("status", ["paid", "accepted"]);
      setTodo(count ?? 0);
      const { data: b } = await supabase
        .from("seller_bank")
        .select("bank, account, holder")
        .maybeSingle();
      if (b) setBank(b);
    })();
  }, [user]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!seller) return;
    setError("");
    const { error } = await supabase
      .from("sellers")
      .update({
        nickname: seller.nickname.trim(),
        ship_fees: Object.fromEntries(
          SHIP_METHODS.map((m) => [m, Number(seller.shipFees[m]) || 0]),
        ),
        store_chains: seller.storeChains.length
          ? seller.storeChains
          : STORE_CHAINS,
        free_shipping_over: Number(seller.freeShippingOver) || null,
      })
      .eq("id", seller.id);
    if (error) setError("저장 실패");
    else setSaved(true);
  }

  const editBank = (patch: Partial<typeof bank>) => {
    setBankSaved(false);
    setBank((prev) => ({ ...prev, ...patch }));
  };

  async function saveBank(e: React.FormEvent) {
    e.preventDefault();
    if (!seller) return;
    const { error } = await supabase
      .from("seller_bank")
      .upsert({ seller_id: seller.id, ...bank });
    if (!error) setBankSaved(true);
  }

  async function setStatus(id: string, status: Listing["status"]) {
    const { error } = await supabase
      .from("listings")
      .update({ status })
      .eq("id", id);
    if (!error)
      setListings((prev) =>
        prev.map((l) => (l.id === id ? { ...l, status } : l)),
      );
  }

  async function remove(id: string) {
    const { error } = await supabase.from("listings").delete().eq("id", id);
    setListError(error ? "주문 이력이 있는 매물은 삭제할 수 없습니다" : "");
    if (!error) setListings((prev) => prev.filter((l) => l.id !== id));
  }

  if (user === undefined) return null;
  if (user === null) {
    return (
      <Card className="text-center">
        <p className="mb-3 text-sm">로그인이 필요합니다</p>
        <Link
          href="/login?next=/me"
          className="inline-block rounded bg-accent px-6 py-3 font-bold text-white"
        >
          로그인하기
        </Link>
      </Card>
    );
  }

  const input =
    "h-12 w-full border-b border-line bg-transparent text-[15px] outline-none placeholder:text-sub focus:border-ink";
  const edit = (patch: Partial<SellerForm>) => {
    setSaved(false);
    setSeller((prev) => (prev ? { ...prev, ...patch } : prev));
  };
  const go = (v: string) => router.push(`/me?v=${v}`);
  const confirmSheet = confirming && (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center"
      onClick={() => setConfirming(null)}
    >
      <div
        className="w-full max-w-[480px] rounded-t-lg bg-card p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-base font-bold">
          {CONFIRM[confirming.status].title}
        </h2>
        <div className="mt-4 flex gap-2">
          <button
            onClick={() => setConfirming(null)}
            className="h-12 flex-1 rounded bg-chip text-sm"
          >
            취소
          </button>
          <button
            onClick={() => {
              if (confirming.status === "deleted") remove(confirming.id);
              else setStatus(confirming.id, confirming.status);
              setConfirming(null);
            }}
            className="h-12 flex-1 rounded bg-accent text-sm font-bold text-white"
          >
            {CONFIRM[confirming.status].action}
          </button>
        </div>
      </div>
    </div>
  );
  const activeCount = listings.filter((l) => l.status === "active").length;

  if (view === "profile" && seller)
    return (
      <div className="flex grow flex-col bg-card">
        <SubHeader title="프로필" />
        <form onSubmit={saveProfile} className="px-4 py-4 md:px-0">
          {/* 사진은 고르는 즉시 올리고 저장 */}
          <label className="mx-auto mb-4 block w-fit cursor-pointer">
            <Avatar url={seller.avatarUrl} className="size-24" />
            <span className="mt-2 block text-center text-xs text-sub">
              {uploading ? "올리는 중…" : "사진 변경"}
            </span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file || !user) return;
                setUploading(true);
                try {
                  const [url] = await uploadListingPhotos(user.id, [file]);
                  await supabase
                    .from("sellers")
                    .update({ avatar_url: url })
                    .eq("id", seller.id);
                  setSeller((prev) =>
                    prev ? { ...prev, avatarUrl: url } : prev,
                  );
                } catch {
                  setError("사진 업로드 실패");
                }
                setUploading(false);
              }}
            />
          </label>
          <input
            value={seller.nickname}
            onChange={(e) => edit({ nickname: e.target.value })}
            placeholder="닉네임"
            className={input}
          />
          <SaveButton
            label={saved ? "저장됨" : "저장"}
            disabled={!seller.nickname.trim()}
          />
          {error && (
            <p className="mt-2 text-center text-xs text-point">{error}</p>
          )}
        </form>
        <Link href="/me/withdraw" className="mx-4 mt-auto self-start py-5 text-xs text-sub underline underline-offset-2 md:mx-0">회원 탈퇴</Link>
      </div>
    );

  if (view === "shipping" && seller)
    return (
      <div className="flex grow flex-col bg-card">
        <SubHeader title="배송비 설정" />
        <form onSubmit={saveProfile} className="px-4 py-2 md:px-0">
          {SHIP_METHODS.map((m) => (
            <label
              key={m}
              className="flex items-center justify-between border-b border-line py-3.5 text-[15px]"
            >
              {SHIP_METHOD_LABEL[m]}
              <span className="flex items-center gap-1">
                <input
                  inputMode="numeric"
                  value={
                    seller.shipFees[m]
                      ? Number(seller.shipFees[m]).toLocaleString("ko-KR")
                      : ""
                  }
                  onChange={(e) =>
                    edit({
                      shipFees: {
                        ...seller.shipFees,
                        [m]: e.target.value.replace(/\D/g, ""),
                      },
                    })
                  }
                  className="w-20 text-right outline-none"
                />
                원
              </span>
            </label>
          ))}
          <div className="border-b border-line py-2">
            <p className="py-1.5 text-[13px] text-sub">
              반값택배 보낼 수 있는 편의점
            </p>
            {STORE_CHAINS.map((m) => {
              const on = seller.storeChains.includes(m);
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() =>
                    edit({
                      storeChains: on
                        ? seller.storeChains.filter((x) => x !== m)
                        : [...seller.storeChains, m],
                    })
                  }
                  className="flex w-full items-center gap-2.5 py-2.5 text-left text-[15px]"
                >
                  <span
                    aria-hidden="true"
                    className={`flex size-5 items-center justify-center rounded-sm border text-[11px] ${
                      on ? "border-ink bg-ink text-white" : "border-line"
                    }`}
                  >
                    {on && "✓"}
                  </span>
                  <span className={on ? "" : "text-sub"}>{STORE_LABEL[m]}</span>
                </button>
              );
            })}
          </div>
          <label className="flex items-center justify-between py-3.5 text-[15px]">
            무료배송 기준
            <span className="flex items-center gap-1">
              <input
                inputMode="numeric"
                value={
                  seller.freeShippingOver
                    ? Number(seller.freeShippingOver).toLocaleString("ko-KR")
                    : ""
                }
                onChange={(e) =>
                  edit({ freeShippingOver: e.target.value.replace(/\D/g, "") })
                }
                placeholder="없음"
                className="w-24 text-right outline-none placeholder:text-sub"
              />
              원 이상
            </span>
          </label>
          <SaveButton label={saved ? "저장됨" : "저장"} />
          {error && (
            <p className="mt-2 text-center text-xs text-point">{error}</p>
          )}
        </form>
      </div>
    );

  if (view === "bank" && seller)
    return (
      <div className="flex grow flex-col bg-card">
        <SubHeader title="정산 계좌" />
        <form onSubmit={saveBank} className="px-4 py-2 md:px-0">
          <input
            value={bank.bank}
            onChange={(e) => editBank({ bank: e.target.value })}
            placeholder="은행"
            className={input}
          />
          <input
            value={bank.account}
            onChange={(e) => editBank({ account: e.target.value })}
            placeholder="계좌번호"
            inputMode="numeric"
            className={input}
          />
          <input
            value={bank.holder}
            onChange={(e) => editBank({ holder: e.target.value })}
            placeholder="예금주"
            className={input}
          />
          <SaveButton
            label={bankSaved ? "저장됨" : "저장"}
            disabled={
              !bank.bank.trim() || !bank.account.trim() || !bank.holder.trim()
            }
          />
        </form>
      </div>
    );

  if (view === "wish" && user)
    return (
      <div className="flex grow flex-col bg-card">
        <SubHeader title="위시리스트" />
        <WishList userId={user.id} />
      </div>
    );

  if (view === "listings") {
    const shown = listings.filter((l) => l.status === listFilter);
    const btn = "h-9 flex-1 rounded bg-chip text-[13px]";
    return (
      <div className="flex grow flex-col bg-bg md:bg-card">
        <SubHeader title="내 매물" />
        <div className="flex gap-1.5 overflow-x-auto bg-card px-4 py-3 md:px-0">
          {(["active", "reserved", "sold", "hidden"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setListFilter(st)}
              className={`shrink-0 rounded px-3 py-1.5 text-[13px] ${
                st === listFilter ? "bg-ink font-bold text-white" : "bg-chip"
              }`}
            >
              {STATUS_LABEL[st]}{" "}
              {listings.filter((l) => l.status === st).length}
            </button>
          ))}
        </div>
        {listError && (
          <p className="bg-card px-4 pb-2 text-xs text-point">{listError}</p>
        )}
        {shown.length === 0 && (
          <p className="bg-card py-12 text-center text-sm text-sub">
            매물 없음
          </p>
        )}
        {shown.map((l) => (
          <div
            key={l.id}
            className="mt-2 bg-card px-4 py-4 md:mt-0 md:border-b md:border-line md:px-0"
          >
            <Link
              href={`/listings/${l.id}`}
              className="flex items-center gap-3"
            >
              <Thumb
                src={l.photos[0]}
                type={l.goods_type}
                className="size-20 shrink-0 rounded"
              />
              <span className="flex min-w-0 flex-col gap-1">
                <span className="truncate text-[15px]">
                  {listingName(
                    { title: l.title ?? undefined },
                    l.products ?? undefined,
                  )}
                </span>
                <span className="text-base font-bold">{won(l.price)}</span>
                {l.quantity > 1 && (
                  <span className="text-xs text-sub">{l.quantity}개</span>
                )}
              </span>
            </Link>
            <div className="mt-3 flex gap-2">
              {l.status === "reserved" ? (
                <Link
                  href="/orders?tab=sell"
                  className={`${btn} flex items-center justify-center`}
                >
                  주문 보기
                </Link>
              ) : (
                <>
                  <Link
                    href={`/listings/${l.id}/edit`}
                    className={`${btn} flex items-center justify-center`}
                  >
                    수정
                  </Link>
                  {l.status === "active" ? (
                    <>
                      <button
                        onClick={() =>
                          setConfirming({ id: l.id, status: "sold" })
                        }
                        className={btn}
                      >
                        판매완료
                      </button>
                      <button
                        onClick={() =>
                          setConfirming({ id: l.id, status: "hidden" })
                        }
                        className={btn}
                      >
                        숨기기
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() =>
                        setConfirming({ id: l.id, status: "active" })
                      }
                      className={btn}
                    >
                      다시 올리기
                    </button>
                  )}
                  <button
                    onClick={() =>
                      setConfirming({ id: l.id, status: "deleted" })
                    }
                    className="h-9 shrink-0 rounded px-2 text-[13px] text-sub"
                  >
                    삭제
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
        {confirmSheet}
      </div>
    );
  }

  const group = "mt-2 bg-card px-4 py-2 md:px-0";
  const groupTitle = "pt-3 pb-1 text-[13px] font-bold text-sub";
  return (
    <div className="flex grow flex-col">
      <div className="bg-card px-4 pt-5 pb-5 md:px-0">
        <h1 className="mb-4 text-xl font-bold">MY</h1>
        <button
          type="button"
          onClick={() => go("profile")}
          className="flex w-full items-center gap-3 text-left"
        >
          <Avatar url={seller?.avatarUrl} className="size-14" />
          <span className="flex grow flex-col gap-0.5">
            <span className="text-lg font-bold">{seller?.nickname ?? ""}<VerifiedBadge verified={seller?.verified} /></span>
            <span className="text-[13px] text-sub">판매 중 {activeCount}</span>
          </span>
          <span aria-hidden="true" className="text-sub">
            ›
          </span>
        </button>
      </div>

      <div className={group}>
        <p className={groupTitle}>나의 거래</p>
        <Row
          label="판매내역"
          href="/orders?tab=sell"
          right={
            todo > 0 && (
              <span className="font-bold text-point">할 일 {todo}</span>
            )
          }
        />
        <Row label="구매내역" href="/orders" />
        <Row label="위시리스트" onClick={() => go("wish")} />
        <Row
          label="내 매물"
          onClick={() => go("listings")}
          right={listings.length}
        />
      </div>

      <div className={group}>
        <p className={groupTitle}>판매 설정</p>
        <Row label="배송비" onClick={() => go("shipping")} />
        <Row
          label="정산 계좌"
          onClick={() => go("bank")}
          right={bank.bank || "등록하기"}
        />
      </div>

      <div className={group}>
        <p className={groupTitle}>기타</p>
        <Row label="알림 설정" href="/me/notifications" />
        {isAdmin && <Row label="운영자 관리" href="/admin" />}
        <button
          onClick={() => supabase.auth.signOut()}
          className="w-full py-3.5 text-left text-[15px] text-sub"
        >
          로그아웃
        </button>
      </div>
    </div>
  );
}
