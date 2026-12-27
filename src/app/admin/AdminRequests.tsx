"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Thumb } from "@/components/Thumb";
import { useAuth } from "@/components/useAuth";
import { toProduct, type ProductRow } from "@/lib/data";
import { hangulIncludes } from "@/lib/hangul";
import { supabase } from "@/lib/supabase";
import { GOODS_TYPE_LABEL, type GoodsType, type Product } from "@/lib/types";
import { AdminClaims } from "./AdminClaims";
import { AdminWithdrawals } from "./AdminWithdrawals";
import { AdminTraderReports } from "./AdminTraderReports";
import { AdminReports } from "./AdminReports";
import { AdminListings } from "./AdminListings";
import { AdminGenres } from "./AdminGenres";
import { AdminCatalogCreate } from "./AdminCatalogCreate";
import { AdminCatalogWorkbench } from "./AdminCatalogWorkbench";

const TYPES = Object.keys(GOODS_TYPE_LABEL) as GoodsType[];

// 운영자: 상품 등록 요청 처리 (정식 이름으로 승인 / 기존 상품에 합치기 / 거절)
export function AdminRequests() {
  const user = useAuth();
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [all, setAll] = useState<Product[]>([]);
  const [genres, setGenres] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<"products" | "genres" | "claims" | "listings" | "withdrawals" | "catalog" | "reports" | "trader-reports">("products");
  const [authError, setAuthError] = useState(false);
  const [adminUser, setAdminUser] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("products")
      .select("*")
      .returns<ProductRow[]>();
    setAll((data ?? []).map(toProduct));
  }, []);

  useEffect(() => {
    let active = true;
    if (!user) return;
    supabase.rpc("is_admin").then(({ data, error }) => {
      if (!active) return;
      setAdmin(!error && !!data);
      setAuthError(!!error);
      setAdminUser(user.id);
    });
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    if (!user || !admin || adminUser !== user.id) return;
    supabase
      .from("franchises")
      .select("id, name")
      .then(({ data }) =>
        setGenres(Object.fromEntries((data ?? []).map((f) => [f.id, f.name]))),
      );
    load();
  }, [user, admin, adminUser, load]);

  if (user === undefined || (user && (admin === null || adminUser !== user.id))) return <p role="status" className="py-16 text-center text-sm">권한 확인 중</p>;
  if (authError) return <p role="alert" className="py-16 text-center text-sm text-point">권한 확인 실패, 새로고침 필요</p>;
  if (!user || !admin)
    return (
      <p className="py-16 text-center text-sm text-sub">운영자만 볼 수 있음</p>
    );

  const pending = all.filter((p) => p.pending);
  return (
    <div className="flex grow flex-col bg-card">
      <header className="flex h-14 items-center gap-3 border-b border-line px-4 md:px-0">
        <Link href="/me" aria-label="뒤로" className="text-2xl leading-none">
          ‹
        </Link>
        <h1 className="text-base font-bold">운영자</h1>
      </header>
      <nav aria-label="운영자 메뉴" className="grid grid-cols-2 border-b border-line md:grid-cols-4">
        <button aria-current={tab === "products" ? "page" : undefined} onClick={() => setTab("products")} className={`min-h-11 flex-1 text-sm font-bold border-b-2 ${tab === "products" ? "border-ink" : "border-transparent text-sub"}`}>상품 등록 요청 {pending.length}</button>
        <button aria-current={tab === "catalog" ? "page" : undefined} onClick={() => setTab("catalog")} className={`min-h-11 text-sm font-bold border-b-2 ${tab === "catalog" ? "border-ink" : "border-transparent text-sub"}`}>카탈로그 관리</button>
        <button aria-current={tab === "claims" ? "page" : undefined} onClick={() => setTab("claims")} className={`min-h-11 flex-1 text-sm font-bold border-b-2 ${tab === "claims" ? "border-ink" : "border-transparent text-sub"}`}>클레임 관리</button>
        <button aria-current={tab === "genres" ? "page" : undefined} onClick={() => setTab("genres")} className={`min-h-11 flex-1 text-sm font-bold border-b-2 ${tab === "genres" ? "border-ink" : "border-transparent text-sub"}`}>장르 등록 요청</button>
        <button aria-current={tab === "listings" ? "page" : undefined} onClick={() => setTab("listings")} className={`min-h-11 text-sm font-bold border-b-2 ${tab === "listings" ? "border-ink" : "border-transparent text-sub"}`}>판매글 관리</button>
        <button aria-current={tab === "withdrawals" ? "page" : undefined} onClick={() => setTab("withdrawals")} className={`min-h-11 text-sm font-bold border-b-2 ${tab === "withdrawals" ? "border-ink" : "border-transparent text-sub"}`}>탈퇴 신청</button>
        <button aria-current={tab === "reports" ? "page" : undefined} onClick={() => setTab("reports")} className={`min-h-11 text-sm font-bold border-b-2 ${tab === "reports" ? "border-ink" : "border-transparent text-sub"}`}>판매글 신고</button>
        <button aria-current={tab === "trader-reports" ? "page" : undefined} onClick={() => setTab("trader-reports")} className="min-h-11 text-sm">거래 신고·정지</button>
      </nav>
      {tab === "trader-reports" && <AdminTraderReports />}
      {tab === "withdrawals" && <AdminWithdrawals />}
      {tab === "reports" && <AdminReports />}
      {tab === "catalog" && <AdminCatalogWorkbench userId={user.id} genres={genres} products={all} onDone={load} onReview={()=>setTab("products")} />}
      {tab === "listings" && <AdminListings />}
      {tab === "genres" && <AdminGenres />}
      {tab === "claims" && <AdminClaims />}
      {tab === "products" && <AdminCatalogCreate userId={user.id} genres={genres} onDone={load} />}
      {tab === "products" && pending.length === 0 && (
        <p className="py-16 text-center text-sm text-sub">요청 없음</p>
      )}
      {tab === "products" && pending.map((p) => (
        <Request
          key={p.id}
          product={p}
          genre={genres[p.franchiseId] ?? ""}
          approved={all.filter(
            (x) => !x.pending && x.franchiseId === p.franchiseId,
          )}
          onDone={load}
        />
      ))}
    </div>
  );
}

function Request({
  product,
  genre,
  approved,
  onDone,
}: {
  product: Product;
  genre: string;
  approved: Product[];
  onDone: () => void;
}) {
  const [name, setName] = useState(product.name);
  const [character, setCharacter] = useState(product.character ?? "");
  const [type, setType] = useState<GoodsType>(product.type);
  const [mergeQuery, setMergeQuery] = useState("");
  const [error, setError] = useState("");

  async function run(fn: string, args: Record<string, unknown>) {
    setError("");
    const { error } = await supabase.rpc(fn, { p_id: product.id, ...args });
    if (error) setError("처리 실패");
    else onDone();
  }

  const q = mergeQuery.trim();
  const targets = q
    ? approved
        .filter((x) =>
          [x.name, ...(x.aliases ?? [])].some((n) => hangulIncludes(n, q)),
        )
        .slice(0, 5)
    : [];
  const field =
    "h-11 w-full border-b border-line bg-transparent text-md outline-none focus:border-ink";

  return (
    <section className="border-b-8 border-bg px-4 py-4 md:border-b md:border-line md:px-0">
      <div className="flex gap-3">
        <a href={product.photo} target="_blank" rel="noreferrer">
          <Thumb
            src={product.photo}
            type={product.type}
            className="size-24 shrink-0 rounded"
          />
        </a>
        <div className="min-w-0 grow text-sm">
          <p className="text-xs text-sub">{genre}</p>
          <p className="mt-0.5 text-sub">요청 이름: {product.name}</p>
        </div>
      </div>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="정식 이름"
        className={field}
      />
      <input
        value={character}
        onChange={(e) => setCharacter(e.target.value)}
        placeholder="캐릭터"
        className={field}
      />
      <div className="flex gap-1.5 overflow-x-auto py-3">
        {TYPES.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setType(t)}
            className={`shrink-0 rounded px-3 py-1.5 text-meta ${
              t === type
                ? "border border-ink"
                : "border border-line text-sub"
            }`}
          >
            {GOODS_TYPE_LABEL[t]}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <button
          disabled={!name.trim()}
          onClick={() =>
            run("approve_product", {
              p_name: name,
              p_character: character,
              p_type: type,
            })
          }
          className="h-10 flex-1 rounded bg-accent text-sm font-bold text-white disabled:bg-line"
        >
          승인
        </button>
        <button
          onClick={() => run("reject_product", {})}
          className="h-10 flex-1 rounded bg-chip text-sm"
        >
          거절
        </button>
      </div>
      <input
        value={mergeQuery}
        onChange={(e) => setMergeQuery(e.target.value)}
        placeholder="기존 상품에 합치기 (이름 검색)"
        className={`mt-2 ${field}`}
      />
      {targets.map((t) => (
        <div
          key={t.id}
          className="flex items-center justify-between py-2 text-sm"
        >
          <span className="truncate">{t.name}</span>
          <button
            onClick={() => run("merge_product", { p_into: t.id })}
            className="shrink-0 text-meta font-bold"
          >
            여기로 합치기
          </button>
        </div>
      ))}
      {error && <p className="mt-2 text-xs text-point">{error}</p>}
    </section>
  );
}
