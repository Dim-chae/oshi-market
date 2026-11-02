import Link from "next/link";
import { Card } from "@/components/Card";
import { TopBar } from "@/components/TopBar";

export default function CheckoutDonePage() {
  return (
    <>
      <TopBar title="주문 완료" />
      <Card className="flex flex-col items-center gap-2 py-10 text-center">
        <span className="font-bold text-xl">주문 완료</span>
        <p className="text-xs text-sub">테스트 주문 · 실제 결제 없음</p>
      </Card>
      <Link
        href="/orders"
        className="mx-4 mt-4 flex h-12 items-center justify-center rounded bg-accent font-bold text-white"
      >
        주문 내역 보기
      </Link>
      <Link
        href="/"
        className="mx-4 mt-2 flex h-12 items-center justify-center rounded border border-accent font-bold text-accent"
      >
        홈으로
      </Link>
    </>
  );
}
