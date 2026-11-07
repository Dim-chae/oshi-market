export function authRedirectOrigin(): string {
  const preview = globalThis as typeof globalThis & {
    __MEW_PORT_PREVIEW_BASE_PATH__?: string;
    __mewBrowserVirtualUrl?: string;
  };
  if (process.env.NODE_ENV === "development" && preview.__MEW_PORT_PREVIEW_BASE_PATH__ && preview.__mewBrowserVirtualUrl) {
    try {
      const url = new URL(preview.__mewBrowserVirtualUrl);
      if (["http:", "https:"].includes(url.protocol) && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) return url.origin;
    } catch { /* 미리보기 주소가 없으면 실제 브라우저 주소 사용 */ }
  }
  return window.location.origin;
}
