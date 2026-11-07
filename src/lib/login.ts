// 로그인 후 이동은 같은 사이트의 경로만 허용한다.
export function getLoginNext(value: string | null): string {
  if (!value?.startsWith("/") || value.startsWith("//") || /[\\\x00-\x20]/.test(value)) return "/";
  const url = new URL(value, "https://oshi.market");
  if (url.origin !== "https://oshi.market" || (url.pathname === "/login" || url.pathname.startsWith("/login/"))) return "/";
  return `${url.pathname}${url.search}${url.hash}`;
}
