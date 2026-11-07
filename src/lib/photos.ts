import { supabase } from "./supabase";
import { canonicalPhotoUrl } from "./dev-supabase";

const MAX_SIDE = 1280;
const MAX_BYTES = 10 * 1024 * 1024;
const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"]);

export function photoFileError(file: Pick<File, "type" | "size">): string | null {
  if (!PHOTO_TYPES.has(file.type)) return "JPG·PNG·WebP·AVIF·GIF 사진 선택";
  if (file.size === 0) return "빈 사진 파일";
  if (file.size > MAX_BYTES) return "사진은 파일당 10MB 이하";
  return null;
}

// 폰 사진은 커서 긴 변 1280px JPEG로 줄여서 올린다
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    if (!bitmap.width || !bitmap.height) throw new Error("invalid photo dimensions");
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("photo canvas unavailable");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("photo encoding failed"))),
        "image/jpeg",
        0.85,
      ),
    );
  } finally {
    bitmap.close();
  }
}

// 사진들을 올리고 공개 URL을 순서대로 돌려준다
export async function uploadListingPhotos(
  userId: string,
  files: File[],
): Promise<string[]> {
  for (const file of files) {
    const error = photoFileError(file);
    if (error) throw new Error(error);
  }
  const storage = supabase.storage.from("listing-photos");
  const uploaded: string[] = [];
  const urls: string[] = [];
  try {
    for (const file of files) {
      const path = `${userId}/${crypto.randomUUID()}.jpg`;
      const { error } = await storage.upload(path, await shrink(file), { contentType: "image/jpeg" });
      if (error) throw error;
      uploaded.push(path);
      urls.push(canonicalPhotoUrl(storage.getPublicUrl(path).data.publicUrl));
    }
    return urls;
  } catch (error) {
    // 이번 호출에서 저장한 파일만 정리하며 최초 실패를 유지한다.
    if (uploaded.length) {
      try { await storage.remove(uploaded); } catch { /* best effort */ }
    }
    throw error;
  }
}
