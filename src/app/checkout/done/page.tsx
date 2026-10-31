import Link from "next/link";
import { Card } from "@/components/Card";
import { TopBar } from "@/components/TopBar";

export default function CheckoutDonePage() {
  return (
    <>
      <TopBar title="주문 완료" />
      <Card className="flex flex-col items-center gap-2 py-10 text-center">
        <span className="font-display text-2xl">주문했어요</span>
        <p className="text-sm text-sub">판매자가 24시간 안에 수락하면 발송이 시작돼요</p>
        <p className="text-xs text-sub">지금은 테스트 결제라 실제로 돈이 나가지 않았어요</p>
      </Card>
      <Link href="/orders" className="mx-4 mt-4 flex h-12 items-center justify-center rounded-2xl bg-accent font-bold text-white">
        주문 내역 보기
      </Link>
      <Link href="/" className="mx-4 mt-2 flex h-12 items-center justify-center rounded-2xl border border-accent font-bold text-accent">
        홈으로
      </Link>
    </>
  );
}
