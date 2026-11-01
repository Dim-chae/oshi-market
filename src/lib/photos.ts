import { supabase } from "./supabase";

const MAX_SIDE = 1280;

// 폰 사진은 커서 긴 변 1280px JPEG로 줄여서 올린다
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("toBlob failed"))),
      "image/jpeg",
      0.85,
    ),
  );
}

// 사진들을 올리고 공개 URL을 순서대로 돌려준다
export async function uploadListingPhotos(
  userId: string,
  files: File[],
): Promise<string[]> {
  return Promise.all(
    files.map(async (file) => {
      const path = `${userId}/${crypto.randomUUID()}.jpg`;
      const { error } = await supabase.storage
        .from("listing-photos")
        .upload(path, await shrink(file), { contentType: "image/jpeg" });
      if (error) throw error;
      return supabase.storage.from("listing-photos").getPublicUrl(path).data
        .publicUrl;
    }),
  );
}
