"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/Card";
import { Thumb } from "@/components/Thumb";
import { useAuth } from "@/components/useAuth";
import { listingName, won } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import type { GoodsType, Listing } from "@/lib/types";

type SellerForm = {
  id: string;
  nickname: string;
  shippingFee: string;
  halfShippingFee: string;
  freeShippingOver: string;
};
type MyListing = {
  id: string;
  title: string | null;
  price: number;
  status: Listing["status"];
  photos: string[];
  goods_type: GoodsType;
  products: { name: string } | null;
};

const CONFIRM: Record<Listing["status"], { title: string; body: string; action: string }> = {
  sold: {
    title: "판매완료로 바꿀까요?",
    body: "목록에서 빠지고 더 이상 살 수 없어요. 나중에 다시 올릴 수 있어요",
    action: "판매완료",
  },
  hidden: { title: "이 매물을 숨길까요?", body: "목록에서 안 보여요. 다시 올리기로 언제든 되돌릴 수 있어요", action: "숨기기" },
  active: { title: "다시 올릴까요?", body: "목록에 다시 보이고 바로 살 수 있게 돼요", action: "다시 올리기" },
};

const STATUS_LABEL: Record<Listing["status"], string> = { active: "판매 중", sold: "판매완료", hidden: "숨김" };

export function MyPage() {
  const user = useAuth();
  const [seller, setSeller] = useState<SellerForm | null>(null);
  const [listings, setListings] = useState<MyListing[]>([]);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  // 상태 바꾸기는 한 번 확인받고
  const [confirming, setConfirming] = useState<{ id: string; status: Listing["status"] } | null>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: s } = await supabase.from("sellers").select("*").eq("user_id", user.id).single();
      if (!s) return;
      setSeller({
        id: s.id,
        nickname: s.nickname,
        shippingFee: String(s.shipping_fee),
        halfShippingFee: String(s.half_shipping_fee),
        freeShippingOver: s.free_shipping_over ? String(s.free_shipping_over) : "",
      });
      const { data: rows } = await supabase
        .from("listings")
        .select("id, title, price, status, photos, goods_type, products(name)")
        .eq("seller_id", s.id)
        .order("created_at", { ascending: false })
        .returns<MyListing[]>();
      setListings(rows ?? []);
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
        shipping_fee: Number(seller.shippingFee) || 0,
        half_shipping_fee: Number(seller.halfShippingFee) || 0,
        free_shipping_over: Number(seller.freeShippingOver) || null,
      })
      .eq("id", seller.id);
    if (error) setError("저장하지 못했어요");
    else setSaved(true);
  }

  async function setStatus(id: string, status: Listing["status"]) {
    const { error } = await supabase.from("listings").update({ status }).eq("id", id);
    if (!error) setListings((prev) => prev.map((l) => (l.id === id ? { ...l, status } : l)));
  }

  if (user === undefined) return null;
  if (user === null) {
    return (
      <Card className="text-center">
        <p className="mb-3 text-sm">로그인하면 내 판매 목록을 볼 수 있어요</p>
        <Link href="/login?next=/me" className="inline-block rounded-2xl bg-accent px-6 py-3 font-bold text-white">
          로그인하기
        </Link>
      </Card>
    );
  }

  const input = "h-11 w-full rounded-xl border border-line px-3 text-sm";
  const edit = (patch: Partial<SellerForm>) => {
    setSaved(false);
    setSeller((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  return (
    <div className="pb-4">
      {seller && (
        <Card>
          <form onSubmit={saveProfile}>
            <h2 className="mb-3 font-display text-[17px]">내 정보</h2>
            <p className="mb-1.5 text-[13px] font-bold">닉네임</p>
            <input value={seller.nickname} onChange={(e) => edit({ nickname: e.target.value })} className={input} />
            <p className="mt-3 mb-1.5 text-[13px] font-bold">일반택배 배송비</p>
            <input
              inputMode="numeric"
              value={seller.shippingFee}
              onChange={(e) => edit({ shippingFee: e.target.value.replace(/\D/g, "") })}
              className={input}
            />
            <p className="mt-3 mb-1.5 text-[13px] font-bold">반값택배 배송비</p>
            <input
              inputMode="numeric"
              value={seller.halfShippingFee}
              onChange={(e) => edit({ halfShippingFee: e.target.value.replace(/\D/g, "") })}
              className={input}
            />
            <p className="mt-3 mb-1.5 text-[13px] font-bold">이 금액 이상이면 무료배송 (선택)</p>
            <input
              inputMode="numeric"
              value={seller.freeShippingOver}
              onChange={(e) => edit({ freeShippingOver: e.target.value.replace(/\D/g, "") })}
              placeholder="비워두면 무료배송 없음"
              className={input}
            />
            <button
              disabled={!seller.nickname.trim()}
              className="mt-3 h-11 w-full rounded-2xl bg-ink text-sm font-bold text-white disabled:opacity-40"
            >
              {saved ? "저장했어요" : "저장"}
            </button>
            {error && <p className="mt-2 text-center text-xs text-accent">{error}</p>}
          </form>
        </Card>
      )}

      <Card>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="font-display text-[17px]">내 판매 {listings.length}</h2>
          <Link href="/sell" className="text-[13px] text-accent">
            + 새로 올리기
          </Link>
        </div>
        {listings.length === 0 && <p className="py-6 text-center text-sm text-sub">아직 올린 매물이 없어요</p>}
        {listings.map((l) => (
          <div key={l.id} className="flex items-center gap-3 border-b border-chip py-3 last:border-b-0">
            <Link href={`/listings/${l.id}`} className="flex min-w-0 grow items-center gap-3">
              <Thumb
                src={l.photos[0]}
                type={l.goods_type}
                className={`size-14 shrink-0 rounded-xl ${l.status === "active" ? "" : "opacity-40"}`}
              />
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="truncate text-sm">{listingName({ title: l.title ?? undefined }, l.products ?? undefined)}</span>
                <span className="text-xs text-sub">
                  {won(l.price)} · {STATUS_LABEL[l.status]}
                </span>
              </div>
            </Link>
            <div className="flex shrink-0 flex-col gap-1">
              <Link href={`/listings/${l.id}/edit`} className="rounded-lg bg-chip px-2.5 py-1 text-center text-xs">
                수정
              </Link>
              {l.status === "active" ? (
                <>
                  <button onClick={() => setConfirming({ id: l.id, status: "sold" })} className="rounded-lg bg-accent px-2.5 py-1 text-xs font-bold text-white">
                    판매완료
                  </button>
                  <button onClick={() => setConfirming({ id: l.id, status: "hidden" })} className="rounded-lg bg-chip px-2.5 py-1 text-xs">
                    숨기기
                  </button>
                </>
              ) : (
                <button onClick={() => setConfirming({ id: l.id, status: "active" })} className="rounded-lg bg-chip px-2.5 py-1 text-xs">
                  다시 올리기
                </button>
              )}
            </div>
          </div>
        ))}
      </Card>

      <button onClick={() => supabase.auth.signOut()} className="mx-auto mt-4 block text-xs text-sub">
        로그아웃
      </button>

      {confirming && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center" onClick={() => setConfirming(null)}>
          <div className="w-full max-w-[480px] rounded-t-[22px] bg-card p-5 sm:rounded-[22px]" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-display text-lg">
              {CONFIRM[confirming.status].title}
            </h2>
            <p className="mt-1.5 text-sm text-sub">
              {CONFIRM[confirming.status].body}
            </p>
            <div className="mt-4 flex gap-2">
              <button onClick={() => setConfirming(null)} className="h-12 flex-1 rounded-2xl bg-chip text-sm">
                취소
              </button>
              <button
                onClick={() => {
                  setStatus(confirming.id, confirming.status);
                  setConfirming(null);
                }}
                className="h-12 flex-1 rounded-2xl bg-accent text-sm font-bold text-white"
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
