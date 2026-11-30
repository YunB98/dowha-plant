"use client";
/* 대시보드 (프로토타입 dashboard). 숫자는 GET /admin/summary, 최근 문의 5건 */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { InquiryDialog, InquiryList } from "@/components/admin/inquiries";
import { adminHref } from "@/components/admin/shell";
import { api, type InquiryPage, type Summary } from "@/lib/admin-api";

export default function Dashboard() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [recent, setRecent] = useState<InquiryPage | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<number | null>(null);

  const load = useCallback(() => {
    Promise.all([api<Summary>("/summary"), api<InquiryPage>("/inquiries?size=5")])
      .then(([s, r]) => { setSummary(s); setRecent(r); })
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const today = new Date().toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "long", timeZone: "Asia/Seoul" });
  const c = summary?.content;
  const stats: [string, number | undefined, string][] = [
    ["이번 달 문의", summary?.inquiries.this_month, "inquiries"],
    ["최근 30일 QR 스캔", summary?.qr_scans.last_30_days, "qr"],
    ["공개 중인 사례·가이드·작품", c ? c.cases + c.guides_published + c.showcase : undefined, "guides"],
  ];

  return (
    <>
      <section className="admin-overview">
        <p className="admin-date">{today}</p>
        <h2>오늘도 초록을 돌봐요.</h2>
        {error ? <p className="field-error" role="alert">{error}</p> : null}
        <Link className="pending-line" href="/admin/inquiries/?status=received">
          <span>아직 연락하지 않은 문의</span>
          <strong>{summary ? summary.inquiries.received : "–"}건 <span>›</span></strong>
        </Link>
        <div className="stats">
          {stats.map(([k, v, key]) => (
            <Link key={k} className="stat" href={adminHref(key)}><span>{k}</span><b>{v ?? "–"}</b></Link>
          ))}
        </div>
      </section>
      <section className="panel">
        <div className="admin-section-head">
          <h2>최근 문의</h2>
          <Link href="/admin/inquiries/">전체 보기 ›</Link>
        </div>
        {recent ? <InquiryList items={recent.items} onOpen={setOpen} /> : <p className="admin-empty">불러오는 중…</p>}
      </section>
      <section className="panel admin-site-state">
        <div className="admin-section-head"><h2>사이트 반영</h2></div>
        <p className="sub">
          식물·가게 정보를 바꾸면 사이트를 자동으로 다시 만들어 5분쯤 뒤 손님 화면에 반영돼요. 문의 상태와 메모는 사장님만 보는 내용이라 바로 저장돼요.
        </p>
        <div className="button-row">
          <a className="btn outline" href="/" target="_blank" rel="noopener">고객 홈페이지 보기 ↗</a>
        </div>
      </section>
      {open !== null ? <InquiryDialog id={open} onClose={() => setOpen(null)} onSaved={load} /> : null}
    </>
  );
}
