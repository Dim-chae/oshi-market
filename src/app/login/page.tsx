import { Suspense } from "react";
import { TopBar } from "@/components/TopBar";
import { LoginForm } from "./LoginForm";

export default function LoginPage() {
  return (
    <>
      <TopBar title="로그인" backHref="/" />
      <Suspense>
        <LoginForm />
      </Suspense>
    </>
  );
}
