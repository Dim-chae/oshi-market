import Link from "next/link";
import { Card } from "@/components/Card";
import { TabBar } from "@/components/TabBar";
import { Bell } from "@/components/Bell";
import { InterestGenres } from "@/components/InterestGenres";
import { RecentFeed } from "@/components/RecentFeed";
import { getFranchises, getFreeListings, getRecentProducts } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [franchises, recent, free] = await Promise.all([
    getFranchises(),
    getRecentProducts(30),
    getFreeListings({ limit: 40 }),
  ]);

  return (
    <>
      <div className="flex flex-col gap-3.5 bg-card px-4 pt-3 pb-4 md:hidden">
        <div className="flex items-center justify-between">
          <span className="font-black text-[22px] tracking-tight text-point">
            오시마켓
          </span>
          <Bell />
        </div>
        <Link
          href="/search"
          className="flex h-12 items-center rounded bg-bg px-4 text-sm text-sub"
        >
          검색
        </Link>
      </div>

      <Card>
        <InterestGenres all={franchises} />
      </Card>

      <Card>
        <h2 className="mb-3 font-bold text-[15px]">최근 등록</h2>
        <RecentFeed
          franchises={franchises}
          recent={recent}
          free={free.map((x) => x.listing)}
        />
      </Card>

      <TabBar current="/" />
    </>
  );
}
