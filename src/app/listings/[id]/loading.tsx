export default function Loading() {
  return (
    <div className="flex grow flex-col bg-card" aria-busy="true">
      <div className="h-14 border-b border-line" />
      <div className="md:mt-6 md:grid md:grid-cols-2 md:gap-10">
        <div className="aspect-square w-full animate-pulse bg-chip" />
        <div className="flex flex-col gap-3 px-4 py-4 md:px-0">
          <div className="h-4 w-24 animate-pulse rounded bg-chip" />
          <div className="h-6 w-3/4 animate-pulse rounded bg-chip" />
          <div className="h-7 w-32 animate-pulse rounded bg-chip" />
        </div>
      </div>
    </div>
  );
}
