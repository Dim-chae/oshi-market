export function recoveryTokenFromLink(value: string, projectUrl: string): string | null {
  try {
    const url = new URL(value.trim());
    const project = new URL(projectUrl);
    if (url.origin !== project.origin || url.username || url.password || url.hash) return null;
    if (url.pathname !== `${project.pathname.replace(/\/+$/, "")}/auth/v1/verify`) return null;
    const types = url.searchParams.getAll("type");
    const tokens = url.searchParams.getAll("token");
    if (types.length !== 1 || types[0] !== "recovery" || tokens.length !== 1) return null;
    return /^[a-zA-Z0-9_-]{20,2048}$/.test(tokens[0]) ? tokens[0] : null;
  } catch {
    return null;
  }
}
