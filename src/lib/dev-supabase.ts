export const DEV_SUPABASE_PATH = "/__dev/supabase";

export function isDevPreview(): boolean {
  const preview = (globalThis as typeof globalThis & { __MEW_PORT_PREVIEW_BASE_PATH__?: string }).__MEW_PORT_PREVIEW_BASE_PATH__;
  return process.env.NODE_ENV === "development" && typeof window !== "undefined" && Boolean(preview);
}

export function browserSupabaseUrl(url: string): string {
  return isDevPreview() ? `${window.location.origin}${DEV_SUPABASE_PATH}` : url;
}

export function displayPhotoUrl(src: string | undefined): string | undefined {
  const project = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  if (process.env.NODE_ENV !== "development" || !project || !src?.startsWith(`${project}/storage/v1/object/public/`)) return src;
  return `${DEV_SUPABASE_PATH}${src.slice(project.length)}`;
}

export function canonicalPhotoUrl(src: string): string {
  const project = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  if (!project) return src;
  const url = new URL(src);
  if (!url.pathname.startsWith(`${DEV_SUPABASE_PATH}/storage/v1/object/public/`)) return src;
  return `${project}${url.pathname.slice(DEV_SUPABASE_PATH.length)}${url.search}`;
}
