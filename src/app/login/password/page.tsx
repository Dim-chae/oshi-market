import { Suspense } from "react";
import { TopBar } from "@/components/TopBar";
import { PasswordResetForm } from "./PasswordResetForm";

export default function PasswordPage() {
  return <>
    <TopBar title="비밀번호 설정" backHref="/login" />
    <Suspense><PasswordResetForm /></Suspense>
  </>;
}
