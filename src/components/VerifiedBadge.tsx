export function VerifiedBadge({ verified }: { verified?: boolean }) {
  if (!verified) return null;
  return <svg role="img" aria-label="운영자 인증" viewBox="0 0 20 20" className="ml-1 inline-block size-4 shrink-0 align-[-2px] text-ink">
    <title>운영자 인증</title>
    <path fill="currentColor" d="m10 1 2.4 1.6 2.9.4.8 2.8L18 8l-.7 2.8.3 2.9-2.5 1.5-1.7 2.4-2.8-.5-2.8.5-1.7-2.4-2.5-1.5.3-2.9L2 8l1.9-2.2.8-2.8 2.9-.4Z" />
    <path d="m6.5 9.5 2.3 2.3 4.7-4.7" fill="none" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}
