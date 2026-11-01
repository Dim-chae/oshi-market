import { Suspense } from "react";
import { TabBar } from "@/components/TabBar";
import { MyPage } from "./MyPage";

export default function MePage() {
  return (
    <>
      <Suspense>
        <MyPage />
      </Suspense>
      <TabBar current="/me" />
    </>
  );
}
