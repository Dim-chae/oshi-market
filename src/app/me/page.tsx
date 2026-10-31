import { TabBar } from "@/components/TabBar";
import { TopBar } from "@/components/TopBar";
import { MyPage } from "./MyPage";

export default function MePage() {
  return (
    <>
      <TopBar title="MY" />
      <MyPage />
      <TabBar current="/me" />
    </>
  );
}
