"use client";

import { TopBar } from "@/components/TopBar";

export default function CatalogError({ retry }: { retry: () => void }) {
  return <>
    <TopBar title="카탈로그 베타" backHref="/" />
    <div className="bg-card px-4 py-12 text-center">
      <p role="alert" className="text-sm text-point">카탈로그 조회 실패</p>
      <button onClick={retry} className="mt-4 min-h-11 rounded bg-accent px-5 text-sm font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2">다시 조회</button>
    </div>
  </>;
}
