"use client";
/* 문의 관리 (프로토타입 adminTable('inquiries')). 상태·유형 거르기는 서버에서, 20건씩 */
import { useCallback, useEffect, useState } from "react";

import { InquiryDialog, InquiryList } from "@/components/admin/inquiries";
import { api, INQUIRY_STATUS, INQUIRY_TYPE, type InquiryPage } from "@/lib/admin-api";

const SIZE = 20;

export default function Inquiries() {
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<InquiryPage | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<number | null>(null);

  // 대시보드의 "아직 연락하지 않은 문의"에서 오면 ?status=received (정적 빌드라 주소는 브라우저에서 읽는다)
  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get("status");
    if (s && INQUIRY_STATUS.some(([k]) => k === s)) setStatus(s);
  }, []);

  const load = useCallback(() => {
    const q = new URLSearchParams({ page: String(page), size: String(SIZE) });
    if (status) q.set("status", status);
    if (type) q.set("type", type);
    setError("");
    api<InquiryPage>(`/inquiries?${q}`).then(setData).catch((e: Error) => setError(e.message));
  }, [status, type, page]);
  useEffect(load, [load]);

  const pages = data ? Math.max(1, Math.ceil(data.total / SIZE)) : 1;

  return (
    <div className="panel">
      <div className="filterbar">
        <select aria-label="상태" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">전체 상태</option>
          {INQUIRY_STATUS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select aria-label="문의 유형" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}>
          <option value="">전체 유형</option>
          {INQUIRY_TYPE.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        {data ? <span className="page-counter push">{data.total}건</span> : null}
      </div>
      {error ? <p className="field-error" role="alert">{error}</p> : null}
      {data ? <InquiryList items={data.items} onOpen={setOpen} /> : !error ? <p className="admin-empty">불러오는 중…</p> : null}
      {pages > 1 ? (
        <div className="pagination">
          <button className="btn outline small" type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>이전</button>
          <span className="page-counter">{page} / {pages}</span>
          <button className="btn outline small" type="button" disabled={page >= pages} onClick={() => setPage(page + 1)}>다음</button>
        </div>
      ) : null}
      {open !== null ? <InquiryDialog id={open} onClose={() => setOpen(null)} onSaved={load} /> : null}
    </div>
  );
}
