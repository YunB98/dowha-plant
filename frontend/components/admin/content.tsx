"use client";
/* 클래스·진행 사례·대표 작품·관리 가이드 관리 (프로토타입 adminTable + edit, docs/api-spec.md "콘텐츠").
   네 종류가 같은 API 모양이라 화면도 하나다. 종류마다 다른 것은 필드 정의(ContentConfig)뿐이다.
   - 새로 만들면 비공개가 기본 (서버 규칙). 사진을 올린 뒤 공개한다
   - 수정은 바뀐 필드만 보낸다. 잠긴 필드(공개된 가이드의 주소)는 보내지 않는다 */
import { type FormEvent, useCallback, useEffect, useState } from "react";

import { ImageManager } from "@/components/admin/images";
import { AdminDialog, useAdmin } from "@/components/admin/shell";
import { api, ApiError, type ContentDetail, type ContentTarget, type ImageItem, type Listed, when } from "@/lib/admin-api";

export type Option = [value: string, label: string];

export type FieldDef = {
  name: string;
  label: string;
  type: "text" | "textarea" | "number" | "select" | "checkbox" | "multi" | "date" | "url";
  options?: Option[];
  /** 선택지를 서버에서 읽는다 (예: 사례에 연결할 클래스) */
  optionsFrom?: string;
  numeric?: boolean; // select 값이 숫자 (id)
  required?: boolean;
  nullable?: boolean; // 비우면 null로 지운다
  hint?: string;
  placeholder?: string;
  half?: boolean; // 넓은 화면에서 두 칸으로
  rows?: number; // textarea 높이 (기본 4줄)
  /** 이 항목을 바꿀 수 없는 이유 (있으면 잠근다) */
  locked?: (item: ContentDetail) => string | null;
};

export type ContentConfig = {
  target: ContentTarget;
  noun: string; // "클래스"
  fields: FieldDef[];
  defaults: Record<string, unknown>;
  statusLabel: (status: string) => [label: string, tone: "" | "reserved" | "sold"];
  intro?: string;
};

// ---------- 목록 ----------

export function ContentPage({ config }: { config: ContentConfig }) {
  const [items, setItems] = useState<Listed[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<number | "new" | null>(null);
  const [q, setQ] = useState("");

  const load = useCallback(() => {
    api<Listed[]>(`/${config.target}`).then(setItems).catch((e: Error) => setError(e.message));
  }, [config.target]);
  useEffect(load, [load]);

  const list = (items ?? []).filter((x) => !q.trim() || x.title.toLowerCase().includes(q.trim().toLowerCase()));
  const Chip = ({ status }: { status: string }) => {
    const [text, tone] = config.statusLabel(status);
    return <span className={`state ${tone}`.trim()}>{text}</span>;
  };

  return (
    <div className="panel">
      <div className="filterbar">
        <input type="search" placeholder="이름으로 찾기" aria-label="검색" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn small push" type="button" onClick={() => setOpen("new")}>+ {config.noun} 등록</button>
      </div>
      {config.intro ? <p className="hint" style={{ marginBottom: 15 }}>{config.intro}</p> : null}
      {error ? <p className="field-error" role="alert">{error}</p> : null}
      {!items ? (
        !error ? <p className="admin-empty">불러오는 중…</p> : null
      ) : !list.length ? (
        <p className="admin-empty">{items.length ? "찾는 항목이 없어요." : `등록된 ${config.noun}이(가) 없어요.`}</p>
      ) : (
        <>
          <div className="table-wrap">
            <table>
              <thead><tr><th>사진</th><th>이름</th><th>상태</th><th>사진 수</th><th>수정한 때</th><th>관리</th></tr></thead>
              <tbody>
                {list.map((x) => (
                  <tr key={x.id}>
                    <td data-label="사진">{x.thumbnail_url ? <img src={x.thumbnail_url} alt="" loading="lazy" /> : null}</td>
                    <td data-label="이름" className="cell-wrap">{x.title}</td>
                    <td data-label="상태"><Chip status={x.status} /></td>
                    <td data-label="사진 수">{x.image_count}장</td>
                    <td data-label="수정한 때">{when(x.updated_at)}</td>
                    <td data-label="관리"><button className="btn outline small" type="button" onClick={() => setOpen(x.id)}>수정</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="admin-list" role="list">
            {list.map((x) => (
              <div className="admin-list-item" role="listitem" key={x.id}>
                <button className="admin-list-row" type="button" onClick={() => setOpen(x.id)}>
                  {x.thumbnail_url ? <img src={x.thumbnail_url} alt="" loading="lazy" /> : <span className="list-icon" />}
                  <span className="list-copy">
                    <strong>{x.title}</strong>
                    <small>사진 {x.image_count}장 · {when(x.updated_at)}</small>
                    <span className="list-state"><Chip status={x.status} /></span>
                  </span>
                  <span className="chevron">›</span>
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      {open !== null ? <ContentDialog config={config} id={open} onClose={() => setOpen(null)} onChanged={load} /> : null}
    </div>
  );
}

// ---------- 등록·수정 창 ----------

/** 폼 값 → API 값. undefined는 "보내지 않음" (잠긴 칸, 비운 선택 숫자 칸) */
function readValue(f: FieldDef, form: FormData): unknown {
  if (f.type === "checkbox") return form.get(f.name) === "on";
  if (f.type === "multi") return form.getAll(f.name).map(String); // 선택지 순서 그대로
  const raw = form.get(f.name);
  if (raw === null) return undefined; // 잠긴(disabled) 칸
  const text = String(raw).trim();
  if (text === "") return f.nullable ? null : f.type === "number" || f.numeric ? undefined : "";
  if (f.type === "number" || f.numeric) return Number(text);
  return text;
}

function ContentDialog({ config, id, onClose, onChanged }: {
  config: ContentConfig; id: number | "new"; onClose: () => void; onChanged: () => void;
}) {
  const { toast } = useAdmin();
  const [item, setItem] = useState<ContentDetail | null>(null);
  const [loading, setLoading] = useState(id !== "new");
  const [options, setOptions] = useState<Record<string, Option[]>>({});
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (id !== "new") {
      api<ContentDetail>(`/${config.target}/${id}`).then(setItem).catch((e: Error) => setError(e.message)).finally(() => setLoading(false));
    }
    for (const f of config.fields) {
      if (f.optionsFrom) {
        api<Listed[]>(f.optionsFrom)
          .then((rows) => setOptions((o) => ({ ...o, [f.name]: rows.map((r) => [String(r.id), r.title] as Option) })))
          .catch(() => undefined);
      }
    }
  }, [config, id]);

  const values: Record<string, unknown> = item ?? config.defaults;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const body: Record<string, unknown> = {};
    for (const f of config.fields) {
      const v = readValue(f, form);
      if (v === undefined) continue;
      if (item && JSON.stringify(v) === JSON.stringify(item[f.name] ?? (f.nullable ? null : ""))) continue;
      body[f.name] = v;
    }
    if (item && !Object.keys(body).length) return onClose();
    setBusy(true);
    setError("");
    setFieldErrors({});
    try {
      const saved = await api<ContentDetail>(item ? `/${config.target}/${item.id}` : `/${config.target}`, {
        method: item ? "PATCH" : "POST",
        body,
      });
      setItem(saved);
      setVersion((v) => v + 1);
      onChanged();
      toast(item ? "저장했어요." : "등록했어요. 사진을 올리고 공개로 바꿔 주세요.");
    } catch (err) {
      if (err instanceof ApiError) { setError(err.message); setFieldErrors(err.fields); } else setError("저장하지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!item || !window.confirm(`이 ${config.noun}을(를) 지울까요? 사진도 함께 지워지고 되돌릴 수 없어요.`)) return;
    setBusy(true);
    try {
      await api(`/${config.target}/${item.id}`, { method: "DELETE" });
      toast("삭제했어요.");
      onChanged();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "삭제하지 못했어요.");
      setBusy(false);
    }
  }

  const setImages = (images: ImageItem[]) => {
    setItem((x) => (x ? { ...x, images } : x));
    onChanged();
  };

  return (
    <AdminDialog title={`${config.noun} ${item ? "수정" : "등록"}`} onClose={onClose}>
      {loading ? (
        <p className="admin-empty">{error || "불러오는 중…"}</p>
      ) : (
        <>
          <form id="edit-form" onSubmit={submit} key={version}>
            <div className="form-grid">
              {config.fields.map((f) => (
                <FieldInput key={f.name} f={f} value={values[f.name]} item={item}
                  options={f.options ?? options[f.name] ?? []} error={fieldErrors[f.name]} />
              ))}
            </div>
            {item ? (
              <ImageManager target={config.target} ownerId={item.id} images={item.images} onChange={setImages} />
            ) : (
              <p className="hint" style={{ margin: "4px 0 12px" }}>사진은 등록한 뒤에 올릴 수 있어요. 새 {config.noun}은(는) 비공개로 시작해요.</p>
            )}
            {error ? <p className="field-error" role="alert">{error}</p> : null}
            <div className="button-row" style={{ marginTop: 23 }}>
              <button className="btn" type="submit" disabled={busy}>{busy ? "저장하는 중…" : item ? "저장" : "등록"}</button>
              {item ? <button className="btn danger" type="button" onClick={remove} disabled={busy}>삭제</button> : null}
              <button className="btn outline" type="button" onClick={onClose}>닫기</button>
            </div>
          </form>
        </>
      )}
    </AdminDialog>
  );
}

function FieldInput({ f, value, item, options, error }: {
  f: FieldDef; value: unknown; item: ContentDetail | null; options: Option[]; error?: string;
}) {
  const id = `c-${f.name}`;
  const lockedWhy = item && f.locked ? f.locked(item) : null;
  const text = value === null || value === undefined ? "" : String(value);
  const cls = `field${f.half ? "" : " full"}`;

  if (f.type === "multi") {
    const chosen = Array.isArray(value) ? (value as string[]) : [];
    return (
      <fieldset className={`${cls} multi-field`}>
        <legend>{f.label}</legend>
        {options.map(([v, l]) => (
          <label key={v} className="check-field">
            <input type="checkbox" name={f.name} value={v} defaultChecked={chosen.includes(v)} /> {l}
          </label>
        ))}
        {f.hint ? <span className="hint">{f.hint}</span> : null}
        {error ? <p className="field-error">{error}</p> : null}
      </fieldset>
    );
  }
  if (f.type === "checkbox") {
    return (
      <label className={`${cls} check-field`}>
        <input type="checkbox" name={f.name} defaultChecked={Boolean(value)} />
        <span>{f.label}{f.hint ? <span className="hint"> · {f.hint}</span> : null}</span>
      </label>
    );
  }
  return (
    <div className={cls}>
      <label htmlFor={id}>{f.label}{f.required ? " *" : ""}</label>
      {f.type === "textarea" ? (
        <textarea id={id} name={f.name} defaultValue={text} maxLength={5000} placeholder={f.placeholder} rows={f.rows ?? 4} />
      ) : f.type === "select" ? (
        <select id={id} name={f.name} defaultValue={text}>
          {f.nullable || !f.required ? <option value="">{f.nullable ? "선택 안 함" : "골라 주세요"}</option> : null}
          {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      ) : (
        <input id={id} name={f.name} type={f.type} defaultValue={text} placeholder={f.placeholder}
          required={f.required} disabled={Boolean(lockedWhy)}
          inputMode={f.type === "number" ? "numeric" : undefined} />
      )}
      {lockedWhy ? <span className="hint">{lockedWhy}</span> : f.hint ? <span className="hint">{f.hint}</span> : null}
      {error ? <p className="field-error">{error}</p> : null}
    </div>
  );
}
