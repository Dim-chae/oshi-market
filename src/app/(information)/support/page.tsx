import type { Metadata } from "next";
import Link from "next/link";
import { PolicyDocument } from "@/components/PolicyDocument";
import { supportEmail } from "@/lib/support-contact";

export const metadata: Metadata = { title: "문의·신고 | 오시마켓" };
export const dynamic = "force-dynamic";

export default function SupportPage() {
  const email = supportEmail();
  return <PolicyDocument title="문의·신고" showSupportLink={false} sections={[
    { title: "접수 내용", paragraphs: ["서비스 오류·판매글 신고·운영 조치 재검토·개인정보 권리 요청을 접수할 수 있는 채널을 안내합니다. 주문 또는 판매글 번호, 문제 발생 시점과 내용을 함께 준비해 주세요.", "비밀번호·로그인 링크·인증번호·신분증 전체 이미지는 전송하지 마세요. 화면 자료의 불필요한 개인정보는 가려 주세요."] },
  ]}>
    <section>
      <h2 className="mb-3 text-base font-bold">판매글 신고</h2>
      <p className="text-sm leading-7">판매글 상세의 판매글 신고에서 접수할 수 있습니다. 신고 내용과 처리 결과는 본인과 운영자만 확인할 수 있습니다.</p>
      <Link href="/support/reports" className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">내 신고 내역</Link>
    </section>
    <section aria-labelledby="support-contact">
      <h2 id="support-contact" className="mb-3 text-base font-bold">운영·개인정보 문의</h2>
      {email ? <a href={`mailto:${encodeURIComponent(email)}`} className="inline-flex min-h-11 max-w-full items-center break-all text-sm underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2">{email}</a>
        : <p className="text-sm leading-7">문의 채널 준비 중 · 현재 이메일 접수 불가</p>}
    </section>
    <section>
      <h2 className="mb-3 text-base font-bold">주문 문제와 탈퇴 신청</h2>
      <p className="mb-3 text-sm leading-7">배송 중 주문의 클레임은 주문 상세에서 접수할 수 있습니다. 탈퇴는 운영자 확인을 위한 신청이며 즉시 계정 삭제가 아닙니다. 입금 알림 후 취소·미입금 주장 중재는 아직 지원 전입니다.</p>
      <div className="flex flex-wrap gap-x-6 text-sm">
        <Link href="/orders" className="inline-flex min-h-11 items-center underline underline-offset-4">주문 내역</Link>
        <Link href="/me/withdraw" className="inline-flex min-h-11 items-center underline underline-offset-4">회원 탈퇴 신청</Link>
      </div>
    </section>
  </PolicyDocument>;
}
