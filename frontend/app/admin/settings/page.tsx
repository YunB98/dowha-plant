"use client";
/* 가게 정보·환경설정 (프로토타입 settings). GET/PATCH /admin/settings, 바뀐 키만 보낸다.
   비우면 그 항목이 손님 화면에서 숨는다. 외부 링크는 정해진 주소만 받는다 (서버 검사, docs/api-spec.md) */
import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";

import { useAdmin } from "@/components/admin/shell";
import { api, ApiError, type SettingKey, type Settings, uploadToStorage } from "@/lib/admin-api";

type FieldDef = [key: SettingKey, label: string, opts?: { textarea?: boolean; rows?: number; max?: number; hint?: string; type?: string; placeholder?: string }];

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
  ["식물 상세 공통 안내", [
    ["notice.order", "주문 전 유의사항", { textarea: true, rows: 6, max: 2000,
      hint: "모든 식물 상세 페이지 아래에 보여요. 한 줄에 하나씩 써 주세요." }],
    ["notice.shipping", "배송 안내", { textarea: true, rows: 8, max: 2000,
      hint: "한 줄에 하나씩. 예: 배송비는 4,000원입니다. / 전주 전 지역 무료 차량 배송" }],
  ]],
  ["구매 옵션", [
    ["notice.options", "추가 옵션", { max: 200, placeholder: "리본, 메시지 카드",
      hint: "손님이 구매할 때 고를 수 있는 옵션이에요. 쉼표로 나눠 써 주세요. 모든 식물 상세의 정보 표에 보이고, 비우면 숨겨요." }],
  ]],
  ["인기 상품 팝업", [
    ["popup.title", "팝업 제목", { max: 60, placeholder: "지금 이 순간 가장 사랑받는 식물" }],
    ["popup.subtitle", "팝업 설명", { max: 120, placeholder: "처음 오신 분께 도화에서 가장 많이 찾는 식물을 소개해요.",
      hint: "상품은 식물 관리에서 '인기 상품 팝업에 넣기'로 골라요 (최대 3개). 고른 식물이 없으면 팝업이 뜨지 않아요." }],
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

  const [brochure, setBrochure] = useState(""); // 진행 상태 문구

  async function uploadBrochure(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.type !== "application/pdf") return setBrochure("PDF 파일만 올릴 수 있어요.");
    if (file.size > 20 * 1024 * 1024) return setBrochure("20MB 이하만 올릴 수 있어요.");
    setBrochure("올리는 중…");
    try {
      const key = await uploadToStorage(file, "brochure");
      const { brochure_url } = await api<{ brochure_url: string }>("/settings/brochure", { method: "PUT", body: { s3_key: key } });
      setData((d) => (d ? { ...d, "outreach.brochure_url": brochure_url } : d));
      setBrochure("");
      toast("소개서를 바꿨어요. 사이트의 소개서 링크가 바로 새 파일을 가리켜요.");
    } catch (err) {
      setBrochure(err instanceof ApiError ? err.message : "올리지 못했어요.");
    }
  }

  async function removeBrochure() {
    if (!window.confirm("사이트에서 소개서를 내릴까요? 올라가 있던 파일은 지워지고 되돌릴 수 없어요.")) return;
    setBrochure("내리는 중…");
    try {
      await api("/settings/brochure", { method: "DELETE" });
      setData((d) => (d ? { ...d, "outreach.brochure_url": null } : d));
      setBrochure("");
      toast("소개서를 내렸어요. 5분쯤 뒤 사이트에서 소개서 버튼이 사라져요.");
    } catch (err) {
      setBrochure(err instanceof ApiError ? err.message : "내리지 못했어요.");
    }
  }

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
      toast("저장했어요. 5분쯤 뒤 사이트에 반영돼요.");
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
                <textarea id={key} name={key} defaultValue={data[key] ?? ""} maxLength={o.max ?? 200} rows={o.rows ?? 4} placeholder={o.placeholder} />
              ) : (
                <input id={key} name={key} type={o.type ?? "text"} defaultValue={data[key] ?? ""} placeholder={o.placeholder} maxLength={o.max ?? 300} />
              )}
              {o.hint ? <span className="hint">{o.hint}</span> : null}
              {fields[key] ? <p className="field-error">{fields[key]}</p> : null}
            </div>
          ))}
        </section>
      ))}
      <h2 style={{ marginTop: 24 }}>소개서 PDF</h2>
      <div className="field">
        <p className="hint" style={{ marginBottom: 8 }}>
          {data["outreach.brochure_url"]
            ? <a href={data["outreach.brochure_url"]} target="_blank" rel="noopener" style={{ textDecoration: "underline" }}>지금 올라가 있는 소개서 보기</a>
            : "아직 올린 소개서가 없어요."}
          {" "}출강 문의 페이지에서 손님이 받아 볼 수 있어요.
        </p>
        <div className="button-row">
          <label className="btn outline small" style={{ cursor: "pointer" }}>
            {brochure === "올리는 중…" ? brochure : data["outreach.brochure_url"] ? "새 소개서로 바꾸기" : "소개서 올리기"}
            <input type="file" accept="application/pdf" onChange={uploadBrochure} hidden disabled={brochure.endsWith("중…")} />
          </label>
          {data["outreach.brochure_url"] ? (
            <button className="btn danger small" type="button" onClick={removeBrochure} disabled={brochure.endsWith("중…")}>
              {brochure === "내리는 중…" ? brochure : "소개서 내리기"}
            </button>
          ) : null}
        </div>
        <span className="hint">PDF, 20MB 이하. 바로 사이트에 반영돼요 (따로 저장하지 않아도 돼요).</span>
        {brochure && !brochure.endsWith("중…") ? <p className="field-error">{brochure}</p> : null}
      </div>
      {error ? <p className="field-error" role="alert" style={{ marginBottom: 12 }}>{error}</p> : null}
      <button className="btn" type="submit" disabled={busy}>{busy ? "저장하는 중…" : "저장하기"}</button>
    </form>
  );
}
