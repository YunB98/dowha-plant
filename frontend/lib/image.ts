/* 사진을 올리기 전에 브라우저에서 줄인다 (docs/api-spec.md: 서버에서 줄이면 api 메모리 한도를 넘을 수 있다).
   - 긴 변 2000px, WebP(안 되는 브라우저는 JPEG)
   - 다시 그리면서 촬영 위치(GPS) 같은 사진 정보(EXIF)가 빠진다. 손님에게 가게 밖 위치가 새지 않게
   - 휴대폰 사진의 회전 정보는 그릴 때 반영한다 (imageOrientation) */

const MAX_SIDE = 2000;
const MAX_BYTES = 10 * 1024 * 1024; // 서버 한도 (image 10MB)

export class ImageError extends Error {}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function shrinkImage(file: File): Promise<Blob> {
  if (/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name)) {
    throw new ImageError("HEIC 사진은 올릴 수 없어요. 아이폰 설정 → 카메라 → 포맷에서 '높은 호환성'을 고르거나 JPEG로 바꿔 주세요.");
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new ImageError(`${file.name}: 사진을 읽지 못했어요. JPEG·PNG·WebP만 올릴 수 있어요.`);
  }
  const ratio = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * ratio);
  canvas.height = Math.round(bitmap.height * ratio);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  // 사파리 일부 버전은 WebP로 저장하지 못하고 PNG를 돌려준다 → JPEG로
  let blob = await toBlob(canvas, "image/webp", 0.85);
  if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", 0.85);
  if (!blob) throw new ImageError(`${file.name}: 사진을 줄이지 못했어요.`);
  if (blob.size > MAX_BYTES) throw new ImageError(`${file.name}: 줄여도 10MB가 넘어요.`);
  return blob;
}
