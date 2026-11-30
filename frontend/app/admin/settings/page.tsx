"use client";
/* 가게 정보·환경설정 (프로토타입 settings). GET/PATCH /admin/settings, 바뀐 키만 보낸다.
   비우면 그 항목이 손님 화면에서 숨는다. 외부 링크는 정해진 주소만 받는다 (서버 검사, docs/api-spec.md) */
import { type FormEvent, useEffect, useState } from "react";

import { useAdmin } from "@/components/admin/shell";
import { api, ApiError, type SettingKey, type Settings } from "@/lib/admin-api";

type FieldDef = [key: SettingKey, label: string, opts?: { textarea?: boolean; hint?: string; type?: string; placeholder?: string }];

const GROUPS: [string, FieldDef[]][] = [
  ["가게 정보", [
    ["store.address", "주소", { placeholder: "전주시 완산구 풍남문2길 53 남부시장 2층 청년몰" }],
    ["store.hours", "영업시간", { textarea: true, hint: "줄을 바꾸면 사이트에서도 줄이 바뀌어요." }],
    ["contact.phone", "전화번호", { type: "tel", placeholder: "0507-1234-5678" }],
    ["outreach.service_area", "출강 지역", { placeholder: "전주, 완주, 익산" }],
  ]],
  ["외부 상담 링크", [
    ["contact.kakao_url", "카카오톡", { type: "url", hint: "pf.kakao.com 또는 open.kakao.com 주소" }],
    ["contact.naver_talk_url", "네이버 톡톡", { type: "url", hint: "naver.me 또는 talk.naver.com 주소" }],
    ["contact.instagram", "인스타그램 계정", { placeholder: "dowha_plantshop" }],
    ["links.smartstore_url", "스마트스토어", { type: "url", hint: "smartstore.naver.com 주소" }],
    ["links.naver_place_url", "네이버 플레이스", { type: "url", hint: "naver.me 또는 place.naver.com 주소" }],
  ]],
];

export default function SettingsPage() {
  const { toast } = useAdmin();
  const [data, setData] = useState<Settings | null>(null);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0); // 저장하면 서버가 다듬은 값(전화번호 형식 등)으로 칸을 다시 채운다

  useEffect(() => {
    api<Settings>("/settings").then(setData).catch((e: Error) => setError(e.message));
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!data) return;
    const f = new FormData(e.currentTarget);
    const body: Record<string, string | null> = {};
    for (const [, defs] of GROUPS) {
      for (const [key] of defs) {
        const v = String(f.get(key) ?? "").trim() || null;
        if (v !== (data[key] ?? null)) body[key] = v;
      }
    }
    if (!Object.keys(body).length) return toast("바뀐 내용이 없어요.");
    setBusy(true);
    setError("");
    setFields({});
    try {
      setData(await api<Settings>("/settings", { method: "PATCH", body }));
      setVersion((v) => v + 1);
      toast("저장했어요. 다음 배포 때 사이트에 반영돼요.");
    } catch (err) {
      if (err instanceof ApiError) { setError(err.message); setFields(err.fields); } else setError("저장하지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <div className="panel"><p className={error ? "field-error" : "admin-empty"}>{error || "불러오는 중…"}</p></div>;

  return (
    <form className="panel admin-form" onSubmit={submit} noValidate key={version}>
      {GROUPS.map(([title, defs], i) => (
        <section key={title}>
          <h2 style={i ? { marginTop: 24 } : undefined}>{title}</h2>
          {defs.map(([key, text, o = {}]) => (
            <div className="field" key={key}>
              <label htmlFor={key}>{text}</label>
              {o.textarea ? (
                <textarea id={key} name={key} defaultValue={data[key] ?? ""} maxLength={200} rows={4} />
              ) : (
                <input id={key} name={key} type={o.type ?? "text"} defaultValue={data[key] ?? ""} placeholder={o.placeholder} maxLength={300} />
              )}
              {o.hint ? <span className="hint">{o.hint}</span> : null}
              {fields[key] ? <p className="field-error">{fields[key]}</p> : null}
            </div>
          ))}
        </section>
      ))}
      <h2 style={{ marginTop: 24 }}>소개서 PDF</h2>
      <p className="hint" style={{ marginBottom: 18 }}>
        {data["outreach.brochure_url"] ? <><a href={data["outreach.brochure_url"]} target="_blank" rel="noopener" style={{ textDecoration: "underline" }}>지금 올라가 있는 소개서 보기</a> · </> : "아직 올린 소개서가 없어요. "}
        파일 올리기는 사진 올리기와 함께 다음 업데이트에서 열려요.
      </p>
      {error ? <p className="field-error" role="alert" style={{ marginBottom: 12 }}>{error}</p> : null}
      <button className="btn" type="submit" disabled={busy}>{busy ? "저장하는 중…" : "저장하기"}</button>
    </form>
  );
}
