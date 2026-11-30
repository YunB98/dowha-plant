"use client";
/* 식물 관리 (프로토타입 adminTable('plants'), ADR 0027).
   블로그에서 매시간 자동으로 들어온 글. 아무것도 안 해도 진열되고, 판매 정보·이름·분류는 원할 때만 고친다.
   PATCH는 바뀐 항목만 보낸다 (이름을 비우면 블로그 제목에서 만든 이름으로 돌아간다) */
import { type FormEvent, useEffect, useMemo, useState } from "react";

import { AdminDialog, useAdmin } from "@/components/admin/shell";
import {
  api, ApiError, BLOG_KIND, type BlogPost, type GuideListItem, label, SALE_STATUS, type SaleStatus,
} from "@/lib/admin-api";
import { PURPOSES } from "@/lib/demo";
import { won } from "@/lib/format";

function SaleChip({ status }: { status: SaleStatus | null }) {
  if (!status) return null;
  const tone = status === "sold" ? " sold" : status === "reserved" ? " reserved" : "";
  return <span className={`state${tone}`}>{label(SALE_STATUS, status)}</span>;
}

const secondary = (p: BlogPost) =>
  [label(BLOG_KIND, p.kind), p.price !== null ? won(p.price) : "", p.size].filter(Boolean).join(" · ");

export default function Plants() {
  const [posts, setPosts] = useState<BlogPost[] | null>(null);
  const [guides, setGuides] = useState<GuideListItem[]>([]);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const [show, setShow] = useState(""); // "" 전체, shown 공개, hidden 숨김
  const [open, setOpen] = useState<BlogPost | null>(null);

  useEffect(() => {
    api<BlogPost[]>("/blog-posts").then(setPosts).catch((e: Error) => setError(e.message));
    api<GuideListItem[]>("/guides").then(setGuides).catch(() => setGuides([]));
  }, []);

  const list = useMemo(() => {
    const word = q.trim().toLowerCase();
    return (posts ?? []).filter((p) =>
      (!word || `${p.name} ${p.title}`.toLowerCase().includes(word)) &&
      (!kind || p.kind === kind) &&
      (!show || (show === "hidden") === p.is_hidden));
  }, [posts, q, kind, show]);

  const saved = (p: BlogPost) => setPosts((all) => (all ?? []).map((x) => (x.id === p.id ? p : x)));

  return (
    <div className="panel">
      <div className="filterbar">
        <input type="search" placeholder="이름으로 찾기" aria-label="검색" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="분류" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">전체 분류</option>
          {BLOG_KIND.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select aria-label="공개 여부" value={show} onChange={(e) => setShow(e.target.value)}>
          <option value="">공개·숨김 전체</option>
          <option value="shown">공개</option>
          <option value="hidden">숨김</option>
        </select>
      </div>
      <p className="hint" style={{ marginBottom: 15 }}>
        블로그에 올린 글이 한 시간마다 자동으로 들어와요. 가격·판매 상태는 넣고 싶을 때만 넣으면 돼요.
        사이트 &lsquo;식물&rsquo;에는 분류가 식물인 공개 글만 보여요.
      </p>
      {error ? <p className="field-error" role="alert">{error}</p> : null}
      {!posts ? (
        !error ? <p className="admin-empty">불러오는 중…</p> : null
      ) : !list.length ? (
        <p className="admin-empty">조건에 맞는 글이 없어요.</p>
      ) : (
        <>
          <div className="table-wrap">
            <table>
              <thead><tr><th>사진</th><th>이름</th><th>분류</th><th>판매 상태</th><th>가격</th><th>공개</th><th>관리</th></tr></thead>
              <tbody>
                {list.map((p) => (
                  <tr key={p.id}>
                    <td data-label="사진">{p.thumbnail_url ? <img src={p.thumbnail_url} alt="" loading="lazy" /> : null}</td>
                    <td data-label="이름" className="cell-wrap">{p.name}</td>
                    <td data-label="분류">{label(BLOG_KIND, p.kind)}</td>
                    <td data-label="판매 상태"><SaleChip status={p.sale_status} /></td>
                    <td data-label="가격">{p.price !== null ? won(p.price) : ""}</td>
                    <td data-label="공개">{p.is_hidden ? "숨김" : "공개"}</td>
                    <td data-label="관리"><button className="btn outline small" type="button" onClick={() => setOpen(p)}>수정</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="admin-list" role="list">
            {list.map((p) => (
              <div className="admin-list-item" role="listitem" key={p.id}>
                <button className="admin-list-row" type="button" onClick={() => setOpen(p)}>
                  {p.thumbnail_url ? <img src={p.thumbnail_url} alt="" loading="lazy" /> : <span className="list-icon" />}
                  <span className="list-copy">
                    <strong>{p.name}</strong>
                    <small>{secondary(p)}</small>
                    <span className="list-state"><SaleChip status={p.sale_status} /><small>{p.is_hidden ? "숨김" : "공개"}</small></span>
                  </span>
                  <span className="chevron">›</span>
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      {open ? <PlantDialog post={open} guides={guides} onClose={() => setOpen(null)} onSaved={saved} /> : null}
    </div>
  );
}

function PlantDialog({ post, guides, onClose, onSaved }: {
  post: BlogPost; guides: GuideListItem[]; onClose: () => void; onSaved: (p: BlogPost) => void;
}) {
  const { toast } = useAdmin();
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? "").trim();
    const next = {
      display_name: text("display_name") || null,
      kind: text("kind"),
      sale_status: text("sale_status") || null,
      price: text("price") === "" ? null : Number(text("price")),
      size: text("size"),
      purposes: f.getAll("purposes").map(String),
      plant_guide_id: text("plant_guide_id") === "" ? null : Number(text("plant_guide_id")),
      is_hidden: f.get("is_hidden") === "on",
    };
    // 바뀐 항목만. 이름 칸에 원래 보이던 이름을 그대로 두면 "블로그 제목 따라가기"를 유지한다
    const before = { ...post, display_name: post.display_name ?? null };
    const body: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(next)) {
      if (k === "display_name" && (v === post.name || v === before.display_name)) continue;
      if (JSON.stringify(v) !== JSON.stringify(before[k as keyof typeof before])) body[k] = v;
    }
    if (!Object.keys(body).length) return onClose();
    setBusy(true);
    setError("");
    setFields({});
    try {
      onSaved(await api<BlogPost>(`/blog-posts/${post.id}`, { method: "PATCH", body }));
      toast("저장했어요. 다음 배포 때 사이트에 반영돼요.");
      onClose();
    } catch (err) {
      if (err instanceof ApiError) { setError(err.message); setFields(err.fields); } else setError("저장하지 못했어요.");
      setBusy(false);
    }
  }

  return (
    <AdminDialog title="식물 수정" onClose={onClose}>
      <form id="edit-form" onSubmit={submit}>
        {post.thumbnail_url ? <img className="preview-image" src={post.thumbnail_url} alt="" /> : null}
        <p className="hint" style={{ marginBottom: 18 }}>
          블로그 글: <a href={post.blog_url} target="_blank" rel="noopener" style={{ textDecoration: "underline" }}>{post.title}</a>
        </p>
        <div className="field">
          <label htmlFor="p-name">사이트에 보이는 이름</label>
          <input id="p-name" name="display_name" defaultValue={post.name} maxLength={100} />
          <span className="hint">비우면 블로그 제목에서 만든 이름으로 돌아가요.</span>
          {fields.display_name ? <p className="field-error">{fields.display_name}</p> : null}
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="p-kind">분류</label>
            <select id="p-kind" name="kind" defaultValue={post.kind}>
              {BLOG_KIND.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="p-sale">판매 상태</label>
            <select id="p-sale" name="sale_status" defaultValue={post.sale_status ?? ""}>
              <option value="">표시 안 함 (소개 글)</option>
              {SALE_STATUS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="p-price">가격 (원)</label>
            <input id="p-price" name="price" type="number" inputMode="numeric" min={0} max={10000000} step={100}
              defaultValue={post.price ?? ""} placeholder="비우면 '상담 후 안내'" />
            {fields.price ? <p className="field-error">{fields.price}</p> : null}
          </div>
          <div className="field">
            <label htmlFor="p-size">크기</label>
            <input id="p-size" name="size" defaultValue={post.size} maxLength={50} placeholder="예: 높이 60cm, 지름 20cm 화분" />
          </div>
        </div>
        <fieldset className="field" style={{ border: 0, padding: 0, margin: "0 0 18px" }}>
          <legend style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>이런 분께 (사이트 필터)</legend>
          {PURPOSES.map((t) => (
            <label key={t} style={{ fontWeight: 400, display: "flex", gap: 8, alignItems: "center" }}>
              <input type="checkbox" name="purposes" value={t} defaultChecked={post.purposes.includes(t)} style={{ width: "auto", minHeight: 0 }} /> {t}
            </label>
          ))}
          {fields.purposes ? <p className="field-error">{fields.purposes}</p> : null}
        </fieldset>
        {guides.length ? (
          <div className="field">
            <label htmlFor="p-guide">연결할 관리 가이드</label>
            <select id="p-guide" name="plant_guide_id" defaultValue={post.plant_guide_id ?? ""}>
              <option value="">연결 안 함</option>
              {guides.map((g) => <option key={g.id} value={g.id}>{g.title}{g.status !== "published" ? " (비공개)" : ""}</option>)}
            </select>
          </div>
        ) : null}
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input type="checkbox" name="is_hidden" defaultChecked={post.is_hidden} style={{ width: "auto" }} /> 사이트에서 숨기기
        </label>
        {error ? <p className="field-error" role="alert" style={{ marginTop: 12 }}>{error}</p> : null}
        <div className="button-row" style={{ marginTop: 23 }}>
          <button className="btn" type="submit" disabled={busy}>{busy ? "저장하는 중…" : "저장"}</button>
          <button className="btn outline" type="button" onClick={onClose}>닫기</button>
        </div>
      </form>
    </AdminDialog>
  );
}
