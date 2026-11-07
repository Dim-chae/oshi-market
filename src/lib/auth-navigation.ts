type AuthRouter = { push(path: string): void; replace(path: string): void };

export function navigateAuth(router: AuthRouter, path: string, replace = false): void {
  const preview = globalThis as typeof globalThis & {
    __MEW_PORT_PREVIEW_BASE_PATH__?: string;
    __mewBrowserVirtualUrl?: string;
  };
  const base = preview.__MEW_PORT_PREVIEW_BASE_PATH__;
  if (process.env.NODE_ENV === "development" && base?.startsWith("/__mew_port_preview/") && preview.__mewBrowserVirtualUrl) {
    window.location[replace ? "replace" : "assign"](`${base}${path}`);
    return;
  }
  router[replace ? "replace" : "push"](path);
}
