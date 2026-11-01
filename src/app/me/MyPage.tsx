"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/Card";
import { Thumb } from "@/components/Thumb";
import { useAuth } from "@/components/useAuth";
import { listingName, won } from "@/lib/format";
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
  id: string;
  nickname: string;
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

export function MyPage() {
  const user = useAuth();
  const [seller, setSeller] = useState<SellerForm | null>(null);
  const [listings, setListings] = useState<MyListing[]>([]);
  const [saved, setSaved] = useState(false);
  const [todo, setTodo] = useState(0);
  const [bank, setBank] = useState({ bank: "", account: "", holder: "" });
  const [bankSaved, setBankSaved] = useState(false);
  const [error, setError] = useState("");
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
        .select("*")
        .eq("user_id", user.id)
        .single();
      if (!s) return;
      setSeller({
        id: s.id,
        nickname: s.nickname,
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

  const input = "h-11 w-full rounded border border-line px-3 text-sm";
  const edit = (patch: Partial<SellerForm>) => {
    setSaved(false);
    setSeller((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  return (
    <div className="pb-4">
      <Card className="flex gap-2">
        <Link
          href="/orders"
          className="flex h-12 flex-1 items-center justify-center rounded bg-chip text-sm font-bold"
        >
          구매내역
        </Link>
        <Link
          href="/orders?tab=sell"
          className="flex h-12 flex-1 items-center justify-center rounded bg-chip text-sm font-bold"
        >
          판매내역
          {todo > 0 && <span className="ml-1 text-point">할 일 {todo}</span>}
        </Link>
      </Card>

      {seller && (
        <Card>
          <form onSubmit={saveProfile}>
            <h2 className="mb-3 font-bold text-[15px]">내 정보</h2>
            <p className="mb-1.5 text-[13px] font-bold">닉네임</p>
            <input
              value={seller.nickname}
              onChange={(e) => edit({ nickname: e.target.value })}
              className={input}
            />
            <p className="mt-3 mb-1.5 text-[13px] font-bold">기본 택배비</p>
            {SHIP_METHODS.map((m) => (
              <label key={m} className="mt-1.5 flex items-center gap-2 text-sm">
                <span className="w-16 shrink-0 text-sub">
                  {SHIP_METHOD_LABEL[m]}
                </span>
                <input
                  inputMode="numeric"
                  value={seller.shipFees[m]}
                  onChange={(e) =>
                    edit({
                      shipFees: {
                        ...seller.shipFees,
                        [m]: e.target.value.replace(/\D/g, ""),
                      },
                    })
                  }
                  className="h-10 w-0 grow rounded border border-line px-3 text-sm"
                />
                <span className="text-sub">원</span>
              </label>
            ))}
            <p className="mt-3 mb-1.5 text-[13px] font-bold">
              반값택배 보낼 수 있는 편의점
            </p>
            <div className="flex gap-1.5">
              {STORE_CHAINS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() =>
                    edit({
                      storeChains: seller.storeChains.includes(m)
                        ? seller.storeChains.filter((x) => x !== m)
                        : [...seller.storeChains, m],
                    })
                  }
                  className={`flex-1 rounded py-2 text-sm ${
                    seller.storeChains.includes(m)
                      ? "bg-accent font-bold text-white"
                      : "bg-chip"
                  }`}
                >
                  {STORE_LABEL[m]}
                </button>
              ))}
            </div>
            <p className="mt-3 mb-1.5 text-[13px] font-bold">
              이 금액 이상이면 무료배송 (선택)
            </p>
            <input
              inputMode="numeric"
              value={seller.freeShippingOver}
              onChange={(e) =>
                edit({ freeShippingOver: e.target.value.replace(/\D/g, "") })
              }

              className={input}
            />
            <button
              disabled={!seller.nickname.trim()}
              className="mt-3 h-11 w-full rounded bg-ink text-sm font-bold text-white disabled:opacity-40"
            >
              {saved ? "저장됨" : "저장"}
            </button>
            {error && (
              <p className="mt-2 text-center text-xs text-point">{error}</p>
            )}
          </form>
        </Card>
      )}

      {seller && (
        <Card>
          <form onSubmit={saveBank}>
            <h2 className="mb-3 font-bold text-[15px]">정산 계좌</h2>
            <div className="flex flex-col gap-2">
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
            </div>
            <button
              disabled={
                !bank.bank.trim() || !bank.account.trim() || !bank.holder.trim()
              }
              className="mt-3 h-11 w-full rounded bg-ink text-sm font-bold text-white disabled:opacity-40"
            >
              {bankSaved ? "저장됨" : "계좌 저장"}
            </button>
          </form>
        </Card>
      )}

      <Card>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="font-bold text-[15px]">내 판매 {listings.length}</h2>
          <Link href="/sell" className="text-[13px] text-accent">
            + 새로 올리기
          </Link>
        </div>
        {listings.length === 0 && (
          <p className="py-6 text-center text-sm text-sub">등록한 매물 없음</p>
        )}
        {listError && <p className="mb-2 text-xs text-point">{listError}</p>}
        {listings.map((l) => (
          <div
            key={l.id}
            className="flex items-center gap-3 border-b border-chip py-3 last:border-b-0"
          >
            <Link
              href={`/listings/${l.id}`}
              className="flex min-w-0 grow items-center gap-3"
            >
              <Thumb
                src={l.photos[0]}
                type={l.goods_type}
                className={`size-14 shrink-0 rounded ${l.status === "active" ? "" : "opacity-40"}`}
              />
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="truncate text-sm">
                  {listingName(
                    { title: l.title ?? undefined },
                    l.products ?? undefined,
                  )}
                </span>
                <span className="text-xs text-sub">
                  {won(l.price)}
                  {l.quantity > 1 && ` · ${l.quantity}개`} ·{" "}
                  {STATUS_LABEL[l.status]}
                </span>
              </div>
            </Link>
            <div className="flex shrink-0 flex-col gap-1">
              {l.status === "reserved" ? (
                <Link
                  href="/orders?tab=sell"
                  className="rounded bg-ink px-2.5 py-1 text-center text-xs font-bold text-white"
                >
                  주문 보기
                </Link>
              ) : (
                <>
                  <Link
                    href={`/listings/${l.id}/edit`}
                    className="rounded bg-chip px-2.5 py-1 text-center text-xs"
                  >
                    수정
                  </Link>
                  {l.status === "active" ? (
                    <>
                      <button
                        onClick={() =>
                          setConfirming({ id: l.id, status: "sold" })
                        }
                        className="rounded bg-accent px-2.5 py-1 text-xs font-bold text-white"
                      >
                        판매완료
                      </button>
                      <button
                        onClick={() =>
                          setConfirming({ id: l.id, status: "hidden" })
                        }
                        className="rounded bg-chip px-2.5 py-1 text-xs"
                      >
                        숨기기
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() =>
                        setConfirming({ id: l.id, status: "active" })
                      }
                      className="rounded bg-chip px-2.5 py-1 text-xs"
                    >
                      다시 올리기
                    </button>
                  )}
                  <button
                    onClick={() =>
                      setConfirming({ id: l.id, status: "deleted" })
                    }
                    className="rounded px-2.5 py-1 text-xs text-sub"
                  >
                    삭제
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </Card>

      <button
        onClick={() => supabase.auth.signOut()}
        className="mx-auto mt-4 block text-xs text-sub"
      >
        로그아웃
      </button>

      {confirming && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center"
          onClick={() => setConfirming(null)}
        >
          <div
            className="w-full max-w-[480px] rounded-t-lg bg-card p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-bold text-base">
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
      )}
    </div>
  );
}
