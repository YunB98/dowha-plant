"use client";
/* 항목의 사진 관리: 올리기(여러 장), 순서(첫 장이 대표 사진), 설명, 삭제 (docs/api-spec.md "사진 연결·정렬·삭제").
   올리기: 브라우저에서 줄이기(lib/image.ts) → S3 직접 업로드 → 서버가 확인하고 연결 */
import { type ChangeEvent, useState } from "react";

import { useAdmin } from "@/components/admin/shell";
import { api, ApiError, type ContentTarget, type ImageItem, uploadToStorage } from "@/lib/admin-api";
import { ImageError, shrinkImage } from "@/lib/image";

const MAX_IMAGES = 20;

export function ImageManager({ target, ownerId, images, onChange }: {
  target: ContentTarget;
  ownerId: number;
  images: ImageItem[];
  onChange: (images: ImageItem[]) => void;
}) {
  const { toast } = useAdmin();
  const [progress, setProgress] = useState(""); // "2 / 5장 올리는 중"
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const fail = (e: unknown) => setError(e instanceof ApiError || e instanceof ImageError ? e.message : "처리하지 못했어요.");

  async function add(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])];
    e.target.value = ""; // 같은 파일을 다시 고를 수 있게
    if (!files.length) return;
    const room = MAX_IMAGES - images.length;
    if (files.length > room) {
      setError(`사진은 ${MAX_IMAGES}장까지예요. ${room}장만 더 올릴 수 있어요.`);
      return;
    }
    setBusy(true);
    setError("");
    let list = images;
    const failed: string[] = [];
    for (const [i, file] of files.entries()) {
      setProgress(`${i + 1} / ${files.length}장 올리는 중…`);
      try {
        const blob = await shrinkImage(file);
        const key = await uploadToStorage(blob, "image");
        const added = await api<ImageItem>(`/${target}/${ownerId}/images`, { method: "POST", body: { s3_key: key, alt_text: "" } });
        list = [...list, added];
        onChange(list);
      } catch (err) {
        failed.push(err instanceof Error ? err.message : file.name);
      }
    }
    setProgress("");
    setBusy(false);
    if (failed.length) setError(failed.join("\n"));
    else toast(`사진 ${files.length}장을 올렸어요.`);
  }

  async function move(index: number, to: number) {
    const ids = images.map((x) => x.id);
    [ids[index], ids[to]] = [ids[to], ids[index]];
    setBusy(true);
    try {
      onChange(await api<ImageItem[]>(`/${target}/${ownerId}/images/order`, { method: "PUT", body: { image_ids: ids } }));
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function describe(image: ImageItem, alt: string) {
    if (alt.trim() === image.alt_text) return;
    try {
      const saved = await api<ImageItem>(`/images/${image.id}`, { method: "PATCH", body: { alt_text: alt.trim() } });
      onChange(images.map((x) => (x.id === saved.id ? saved : x)));
    } catch (err) {
      fail(err);
    }
  }

  async function remove(image: ImageItem) {
    if (!window.confirm("이 사진을 지울까요? 되돌릴 수 없어요.")) return;
    setBusy(true);
    try {
      await api(`/images/${image.id}`, { method: "DELETE" });
      onChange(images.filter((x) => x.id !== image.id));
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset className="image-manager" disabled={busy}>
      <legend>사진 <span className="hint">({images.length} / {MAX_IMAGES}장, 첫 장이 대표 사진)</span></legend>
      {images.length ? (
        <ol className="image-grid">
          {images.map((image, i) => (
            <li key={image.id}>
              <img src={image.image_url} alt={image.alt_text} loading="lazy" />
              {i === 0 ? <span className="state image-badge">대표</span> : null}
              <input
                aria-label={`${i + 1}번 사진 설명`}
                placeholder="사진 설명 (예: 창가에 둔 몬스테라)"
                defaultValue={image.alt_text}
                maxLength={200}
                onBlur={(e) => describe(image, e.target.value)}
                // Enter가 바깥 폼을 제출하지 않게: 설명만 저장한다 (칸을 벗어나면 onBlur가 저장)
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }}
              />
              <div className="image-actions">
                <button type="button" className="btn outline small" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`${i + 1}번 사진을 앞으로`}>←</button>
                <button type="button" className="btn outline small" onClick={() => move(i, i + 1)} disabled={i === images.length - 1} aria-label={`${i + 1}번 사진을 뒤로`}>→</button>
                <button type="button" className="btn danger small" onClick={() => remove(image)}>삭제</button>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="hint" style={{ margin: "4px 0 12px" }}>아직 사진이 없어요. 사진을 올린 뒤 공개해 주세요.</p>
      )}
      <label className="btn outline small image-add">
        {progress || "+ 사진 올리기"}
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={add} hidden />
      </label>
      <p className="hint">JPEG·PNG·WebP. 큰 사진은 자동으로 줄이고, 촬영 위치 정보는 지워서 올려요.</p>
      {error ? <p className="field-error" role="alert" style={{ whiteSpace: "pre-line" }}>{error}</p> : null}
    </fieldset>
  );
}
