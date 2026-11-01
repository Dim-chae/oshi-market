export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`mt-2 bg-card px-4 py-4 md:mt-0 md:px-0 md:py-6 ${className}`}
    >
      {children}
    </section>
  );
}
