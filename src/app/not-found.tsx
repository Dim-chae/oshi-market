import Link from "next/link";

export default function NotFound() {
  return <main className="grow bg-card px-4 py-16 text-center">
    <h1 className="text-lg font-bold">페이지 없음</h1>
    <p className="mt-3 text-sm text-sub">주소 확인 또는 상품 검색</p>
    <div className="mt-6 flex justify-center gap-3">
      <Link href="/search" className="flex min-h-11 items-center rounded bg-accent px-5 font-bold text-white">상품 검색</Link>
      <Link href="/" className="flex min-h-11 items-center rounded border border-line px-5">홈으로</Link>
    </div>
  </main>;
}
