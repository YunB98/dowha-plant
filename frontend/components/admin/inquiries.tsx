"use client";
/* 문의 목록(넓은 화면은 표, 휴대폰은 목록)과 상세 창. 대시보드와 문의 관리가 같이 쓴다.
   목록의 연락처는 서버가 가운데를 가려서 준다. 전체 연락처는 상세에서만 (상세 조회는 서버 로그에 남는다) */
import { type FormEvent, useEffect, useState } from "react";

import { AdminDialog, AdminIcon, useAdmin } from "@/components/admin/shell";
import {
  api, ApiError, INQUIRY_STATUS, INQUIRY_TYPE, type InquiryDetail, type InquiryListItem, label, when,
} from "@/lib/admin-api";
import { AUDIENCES, ORGANIZATION_LABEL } from "@/lib/demo";

function StatusChip({ status }: { status: string }) {
  const tone = status === "received" ? " reserved" : status === "canceled" || status === "completed" ? " sold" : "";
  return <span className={`state${tone}`}>{label(INQUIRY_STATUS, status)}</span>;
}

const who = (x: InquiryListItem) => x.contact_name ?? (x.pii_purged ? "(개인정보 삭제됨)" : "");

export function InquiryList({ items, onOpen }: { items: InquiryListItem[]; onOpen: (id: number) => void }) {
  if (!items.length) return <p className="admin-empty">문의가 없어요.</p>;
  return (
    <>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>접수</th><th>담당자</th><th>기관</th><th>유형</th><th>전화번호</th><th>상태</th><th>관리</th></tr>
          </thead>
          <tbody>
            {items.map((x) => (
              <tr key={x.id}>
                <td data-label="접수">{when(x.created_at)}</td>
                <td data-label="담당자">{who(x)}</td>
                <td data-label="기관">{x.organization_name}</td>
                <td data-label="유형">{label(INQUIRY_TYPE, x.type)}</td>
                <td data-label="전화번호">{x.phone}</td>
                <td data-label="상태"><StatusChip status={x.status} /></td>
                <td data-label="관리"><button className="btn outline small" type="button" onClick={() => onOpen(x.id)}>상세</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="admin-list" role="list">
        {items.map((x) => (
          <div className="admin-list-item" role="listitem" key={x.id}>
            <button className="admin-list-row" type="button" onClick={() => onOpen(x.id)}>
              <span className="list-icon"><AdminIcon name="inquiries" /></span>
              <span className="list-copy">
                <strong>{x.organization_name || who(x) || "문의"}</strong>
                <small>{[who(x), label(INQUIRY_TYPE, x.type), x.phone].filter(Boolean).join(" · ")}</small>
                <span className="list-state"><StatusChip status={x.status} /><small>{when(x.created_at)}</small></span>
              </span>
              <span className="chevron">›</span>
            </button>
          </div>
        ))}
      </div>
    </>
  );
}

/** 상세 보기 + 상태·메모 수정. 저장하면 onSaved로 바뀐 내용을 알린다 */
export function InquiryDialog({ id, onClose, onSaved }: { id: number; onClose: () => void; onSaved: (x: InquiryDetail) => void }) {
  const { toast } = useAdmin();
  const [x, setX] = useState<InquiryDetail | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<InquiryDetail>(`/inquiries/${id}`).then(setX).catch((e: Error) => setError(e.message));
  }, [id]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!x) return;
    const form = new FormData(e.currentTarget);
    const status = String(form.get("status"));
    const memo = String(form.get("admin_memo") ?? "");
    const body: Record<string, string> = {};
    if (status !== x.status) body.status = status;
    if (memo.trim() !== x.admin_memo) body.admin_memo = memo;
    if (!Object.keys(body).length) return onClose();
    setBusy(true);
    try {
      const saved = await api<InquiryDetail>(`/inquiries/${id}`, { method: "PATCH", body });
      onSaved(saved);
      toast("저장했어요.");
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "저장하지 못했어요.");
      setBusy(false);
    }
  }

  const rows: [string, string | number | null | undefined][] = x
    ? [
        ["담당자", x.contact_name], ["기관", x.organization_name], ["기관 유형", x.organization_type ? (ORGANIZATION_LABEL as Record<string, string>)[x.organization_type] ?? x.organization_type : null],
        ["연락처", x.phone], ["이메일", x.email], ["문의 유형", label(INQUIRY_TYPE, x.type)],
        ["희망 클래스", x.workshop?.name], ["수업 장소", x.location], ["인원", x.people_count],
        ["대상", AUDIENCES.find(([k]) => k === x.audience)?.[1] ?? x.audience], ["희망 일정", x.preferred_schedule], ["예산", x.budget_range],
        ["문의 내용", x.message], ["접수", when(x.created_at)], ["처음 연락", when(x.contacted_at)],
        ["완료", when(x.completed_at)], ["개인정보 삭제", when(x.pii_purged_at)],
      ]
    : [];

  return (
    <AdminDialog title="문의 상세" onClose={onClose}>
      {!x ? (
        <p className="admin-empty">{error || "불러오는 중…"}</p>
      ) : (
        <form id="edit-form" onSubmit={submit}>
          {x.phone ? (
            <div className="button-row" style={{ marginBottom: 6 }}>
              <a className="btn outline small" href={`tel:${x.phone.replace(/[^\d+]/g, "")}`}>전화 걸기</a>
              {x.email ? <a className="btn outline small" href={`mailto:${x.email}`}>메일 쓰기</a> : null}
            </div>
          ) : null}
          <dl className="meta">
            {rows.filter(([, v]) => v !== null && v !== undefined && v !== "").map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd style={{ whiteSpace: "pre-wrap" }}>{v}</dd></div>
            ))}
          </dl>
          <div className="field">
            <label htmlFor="inq-status">상태</label>
            <select id="inq-status" name="status" defaultValue={x.status}>
              {INQUIRY_STATUS.map(([k, v]) => (
                <option key={k} value={k} disabled={!!x.pii_purged_at && k !== "completed" && k !== "canceled"}>{v}</option>
              ))}
            </select>
            {x.pii_purged_at ? <span className="hint">개인정보를 지운 문의는 진행 중으로 되돌릴 수 없어요.</span> : null}
          </div>
          <div className="field">
            <label htmlFor="inq-memo">메모 (사장님만 봐요)</label>
            <textarea id="inq-memo" name="admin_memo" defaultValue={x.admin_memo} maxLength={2000} placeholder="예: 12/3 견적서 메일 보냄" />
          </div>
          {error ? <p className="field-error" role="alert">{error}</p> : null}
          <div className="button-row" style={{ marginTop: 23 }}>
            <button className="btn" type="submit" disabled={busy}>{busy ? "저장하는 중…" : "저장"}</button>
            <button className="btn outline" type="button" onClick={onClose}>닫기</button>
          </div>
        </form>
      )}
    </AdminDialog>
  );
}
