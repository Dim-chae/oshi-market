export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={`mx-2.5 mt-2 rounded-[22px] bg-card px-4 py-5 shadow-[0_2px_10px_rgba(0,0,0,0.05)] ${className}`}>
      {children}
    </section>
  );
}
