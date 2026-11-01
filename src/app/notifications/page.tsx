import { TopBar } from "@/components/TopBar";
import { NotificationList } from "./NotificationList";

export default function NotificationsPage() {
  return (
    <>
      <TopBar title="알림" backHref="/" />
      <NotificationList />
    </>
  );
}
