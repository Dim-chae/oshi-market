import { TabBar } from "./TabBar";

// 서버 응답 기다리는 동안 바로 보이는 뼈대 (탭 누르면 즉시 반응)
export function GridSkeleton({
  cols = 2,
  header = true,
  tab,
}: {
  cols?: 2 | 3;
  header?: boolean;
  tab?: string;
}) {
  return (
    <>
      <div className="flex grow flex-col bg-card" aria-busy="true">
        {header && <div className="h-14" />}
        <div className="flex gap-1.5 px-4 py-3 md:px-0">
          {[56, 72, 64].map((w) => (
            <div
              key={w}
              className="h-8 animate-pulse rounded bg-chip"
              style={{ width: w }}
            />
          ))}
        </div>
        <div
          className={`grid gap-x-3 gap-y-6 px-4 pt-2 md:grid-cols-5 md:px-0 ${cols === 3 ? "grid-cols-3" : "grid-cols-2"}`}
        >
          {Array.from({ length: cols === 3 ? 9 : 6 }, (_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <div className="aspect-square animate-pulse rounded bg-chip" />
              <div className="h-4 w-2/3 animate-pulse rounded bg-chip" />
              <div className="h-3 w-full animate-pulse rounded bg-chip" />
            </div>
          ))}
        </div>
      </div>
      {tab && <TabBar current={tab} />}
    </>
  );
}
