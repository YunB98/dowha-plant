"use client";
/* QR 코드 관리 (프로토타입 adminTable('qr'), docs/api-spec.md "QR 코드").
   코드는 지울 수 없다 (이미 인쇄한 카드가 있다). 연결할 가이드를 바꾸거나 사용 중지만 한다.
   인쇄용 이미지는 관리 API가 만든다 (로그인 쿠키가 같은 도메인이라 링크로 바로 받는다) */
import { type FormEvent, useCallback, useEffect, useState } from "react";

import { AdminDialog, AdminIcon, useAdmin } from "@/components/admin/shell";
import { ADMIN_API, api, ApiError, type Listed, type QrCode, when } from "@/lib/admin-api";

export default function QrPage() {
  const [codes, setCodes] = useState<QrCode[] | null>(null);
  const [guides, setGuides] = useState<Listed[]>([]);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<QrCode | "new" | null>(null);

  const load = useCallback(() => {
    api<QrCode[]>("/qr-codes").then(setCodes).catch((e: Error) => setError(e.message));
  }, []);
  useEffect(() => {
    load();
    api<Listed[]>("/guides").then(setGuides).catch(() => setGuides([]));
  }, [load]);

  const target = (x: QrCode) => (x.plant_guide ? x.plant_guide.name : "가이드 목록 (연결 안 함)");
  const Chip = ({ x }: { x: QrCode }) => <span className={`state${x.is_active ? "" : " sold"}`}>{x.is_active ? "사용 중" : "사용 중지"}</span>;

  return (
    <div className="panel">
      <div className="filterbar">
        <button className="btn small push" type="button" onClick={() => setOpen("new")}>+ QR 코드 만들기</button>
      </div>
      <p className="hint" style={{ marginBottom: 15 }}>
        화분 카드에 붙이는 QR이에요. 손님이 찍으면 연결한 관리 가이드로 가요. 인쇄한 카드가 있어서 코드는 지울 수 없고, 연결만 바꾸거나 사용을 멈출 수 있어요.
      </p>
      {error ? <p className="field-error" role="alert">{error}</p> : null}
      {!codes ? (
        !error ? <p className="admin-empty">불러오는 중…</p> : null
      ) : !codes.length ? (
        <p className="admin-empty">아직 만든 QR 코드가 없어요.</p>
      ) : (
        <>
          <div className="table-wrap">
            <table>
              <thead><tr><th>코드</th><th>이름</th><th>연결 가이드</th><th>상태</th><th>스캔 (전체 / 30일)</th><th>관리</th></tr></thead>
              <tbody>
                {codes.map((x) => (
                  <tr key={x.id}>
                    <td data-label="코드"><code>{x.code}</code></td>
                    <td data-label="이름" className="cell-wrap">{x.label}</td>
                    <td data-label="연결 가이드">{target(x)}</td>
                    <td data-label="상태"><Chip x={x} /></td>
                    <td data-label="스캔">{x.scans_total} / {x.scans_last_30_days}</td>
                    <td data-label="관리"><button className="btn outline small" type="button" onClick={() => setOpen(x)}>관리</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="admin-list" role="list">
            {codes.map((x) => (
              <div className="admin-list-item" role="listitem" key={x.id}>
                <button className="admin-list-row" type="button" onClick={() => setOpen(x)}>
                  <span className="list-icon"><AdminIcon name="qr" /></span>
                  <span className="list-copy">
                    <strong>{x.label || x.code}</strong>
                    <small>{x.code} · {target(x)} · 스캔 {x.scans_total}</small>
                    <span className="list-state"><Chip x={x} /></span>
                  </span>
                  <span className="chevron">›</span>
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      {open !== null ? (
        <QrDialog qr={open === "new" ? null : open} guides={guides} onClose={() => setOpen(null)} onSaved={(saved) => { load(); setOpen(saved); }} />
      ) : null}
    </div>
  );
}

function QrDialog({ qr, guides, onClose, onSaved }: {
  qr: QrCode | null; guides: Listed[]; onClose: () => void; onSaved: (qr: QrCode) => void;
}) {
  const { toast } = useAdmin();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const guide = String(f.get("plant_guide_id") ?? "");
    const next = { label: String(f.get("label") ?? "").trim(), plant_guide_id: guide ? Number(guide) : null, is_active: f.get("is_active") === "on" };
    const body: Record<string, unknown> = qr ? {} : { label: next.label, plant_guide_id: next.plant_guide_id };
    if (qr) {
      if (next.label !== qr.label) body.label = next.label;
      if (next.plant_guide_id !== (qr.plant_guide?.id ?? null)) body.plant_guide_id = next.plant_guide_id;
      if (next.is_active !== qr.is_active) body.is_active = next.is_active;
      if (!Object.keys(body).length) return onClose();
    }
    setBusy(true);
    setError("");
    try {
      const saved = await api<QrCode>(qr ? `/qr-codes/${qr.id}` : "/qr-codes", { method: qr ? "PATCH" : "POST", body });
      toast(qr ? "저장했어요." : "QR 코드를 만들었어요. 이미지를 받아 인쇄하세요.");
      onSaved(saved);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "저장하지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      toast("주소를 복사했어요.");
    } catch {
      window.prompt("주소", url);
    }
  }

  const image = (format: "png" | "svg", size = 20) => `${ADMIN_API}/qr-codes/${qr?.id}/image?format=${format}&size=${size}`;

  return (
    <AdminDialog title={qr ? `QR 코드 ${qr.code}` : "QR 코드 만들기"} onClose={onClose}>
      <form id="edit-form" onSubmit={submit} key={qr?.id ?? "new"}>
        {qr ? (
          <div className="qr-preview">
            <img src={image("png", 8)} alt={`QR 코드 ${qr.code}`} width={200} height={200} />
            <div>
              <p className="hint" style={{ marginBottom: 8 }}>{qr.url}</p>
              <p className="hint">스캔 전체 {qr.scans_total}번 · 최근 30일 {qr.scans_last_30_days}번 · 만든 때 {when(qr.created_at)}</p>
              <div className="button-row" style={{ marginTop: 12 }}>
                <a className="btn outline small" href={image("png")} download={`dowha-qr-${qr.code}.png`}>PNG 받기</a>
                <a className="btn outline small" href={image("svg")} download={`dowha-qr-${qr.code}.svg`}>SVG 받기 (인쇄용)</a>
                <button className="btn outline small" type="button" onClick={() => copy(qr.url)}>주소 복사</button>
                <a className="btn outline small" href={qr.url} target="_blank" rel="noopener">찍어 보기 ↗</a>
              </div>
            </div>
          </div>
        ) : null}
        <div className="field">
          <label htmlFor="qr-label">이름 (사장님만 봐요)</label>
          <input id="qr-label" name="label" defaultValue={qr?.label ?? ""} maxLength={100} placeholder="예: 2026-12 몬스테라 카드" />
        </div>
        <div className="field">
          <label htmlFor="qr-guide">연결할 관리 가이드</label>
          <select id="qr-guide" name="plant_guide_id" defaultValue={qr?.plant_guide ? String(qr.plant_guide.id) : ""}>
            <option value="">연결 안 함 (가이드 목록으로)</option>
            {guides.map((g) => <option key={g.id} value={g.id}>{g.title}{g.status !== "published" ? " (비공개)" : ""}</option>)}
          </select>
          <span className="hint">비공개 가이드에도 연결할 수 있어요. 공개 전에 카드를 먼저 인쇄해도 돼요.</span>
        </div>
        {qr ? (
          <label className="check-field" style={{ marginBottom: 12 }}>
            <input type="checkbox" name="is_active" defaultChecked={qr.is_active} /> 사용 중 <span className="hint">· 끄면 찍어도 가이드 목록으로 가요</span>
          </label>
        ) : null}
        {error ? <p className="field-error" role="alert">{error}</p> : null}
        <div className="button-row" style={{ marginTop: 23 }}>
          <button className="btn" type="submit" disabled={busy}>{busy ? "저장하는 중…" : qr ? "저장" : "만들기"}</button>
          <button className="btn outline" type="button" onClick={onClose}>닫기</button>
        </div>
      </form>
    </AdminDialog>
  );
}
