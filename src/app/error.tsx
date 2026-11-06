"use client";

import Link from "next/link";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return <main className="grow bg-card px-4 py-16 text-center" aria-label="오류 복구">
    <h1 className="text-lg font-bold">화면 조회 실패</h1>
    <p role="alert" className="mt-3 text-sm text-sub">연결 상태 확인 후 다시 시도</p>
    <div className="mt-6 flex flex-wrap justify-center gap-3">
      <button type="button" onClick={retry} className="min-h-11 rounded bg-accent px-5 font-bold text-white">다시 조회</button>
      <Link href="/" className="flex min-h-11 items-center rounded border border-line px-5">홈으로</Link>
      <Link href="/support" className="flex min-h-11 items-center px-5 underline">문의·신고</Link>
    </div>
  </main>;
}
