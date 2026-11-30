"use client";
/* 관리 화면 틀 (프로토타입 adminLogin, adminPage, adminBottom, adminMore를 옮긴 것).
   - 처음 열면 /auth/me로 로그인 상태를 확인하고, 아니면 로그인 화면을 보여 준다
   - 어느 요청이든 401이 나면 로그인 화면으로 돌아간다 (lib/admin-api.ts UNAUTHORIZED_EVENT)
   - 넓은 화면: 왼쪽 메뉴 / 휴대폰: 아래 탭 5개 + 더보기 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext, type FormEvent, type ReactNode, useCallback, useContext, useEffect, useRef, useState,
} from "react";

import { api, ApiError, type Me, UNAUTHORIZED_EVENT } from "@/lib/admin-api";

// ---------- 메뉴 ----------

const ICONS: Record<string, ReactNode> = {
  dashboard: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
  inquiries: <><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l2-4a8.5 8.5 0 1 1 15-4.5Z" /><path d="M8 11h8M8 14h5" /></>,
  plants: <path d="M12 21v-9M12 15C3 15 3 9 3 6c6 0 9 3 9 9ZM12 12c0-6 4-9 9-9 0 6-3 9-9 9Z" />,
  guides: <path d="M4 4h6a3 3 0 0 1 3 3v14a4 4 0 0 0-4-3H4ZM20 4h-4a3 3 0 0 0-3 3v14a4 4 0 0 1 4-3h3Z" />,
  more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
  classes: <path d="m3 10 9-5 9 5-9 5-9-5ZM6 12v5l6 3 6-3v-5" />,
  cases: <><rect x="3" y="5" width="18" height="15" rx="2" /><path d="M8 3v4m8-4v4M3 10h18" /></>,
  qr: <><rect x="3" y="3" width="6" height="6" /><rect x="15" y="3" width="6" height="6" /><rect x="3" y="15" width="6" height="6" /><path d="M15 15h3v3h3v3m-6 0v-3" /></>,
  works: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8" cy="9" r="2" /><path d="m3 17 6-5 4 4 4-6 4 5" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 2v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8 3 3M5 19l3-3m8-8 3-3" /></>,
  account: <><circle cx="12" cy="8" r="4" /><path d="M4 21v-2a8 8 0 0 1 16 0v2" /></>,
  site: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18Z" /></>,
};

export function AdminIcon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      {ICONS[name] ?? ICONS.more}
    </svg>
  );
}

export const ADMIN_NAV: [key: string, title: string][] = [
  ["dashboard", "대시보드"], ["inquiries", "문의 관리"], ["plants", "식물 관리"], ["classes", "클래스 관리"],
  ["cases", "진행 사례"], ["guides", "관리 가이드"], ["qr", "QR 코드 관리"], ["works", "대표 작품"],
  ["settings", "가게 정보·환경설정"], ["account", "계정 관리"],
];
const TABS: [string, string][] = [["dashboard", "홈"], ["inquiries", "문의"], ["plants", "식물"], ["guides", "가이드"], ["more", "더보기"]];

export const adminHref = (key: string) => (key === "dashboard" ? "/admin/" : `/admin/${key}/`);
const keyOf = (path: string) => path.replace(/^\/admin\/?/, "").split("/")[0] || "dashboard";
const titleOf = (key: string) => (key === "more" ? "더보기" : ADMIN_NAV.find(([k]) => k === key)?.[1] ?? "관리");

// ---------- 공용: 로그인 정보, 알림 ----------

type AdminContextValue = { me: Me; toast: (message: string) => void; logout: () => Promise<void> };
const AdminContext = createContext<AdminContextValue | null>(null);

export function useAdmin(): AdminContextValue {
  const value = useContext(AdminContext);
  if (!value) throw new Error("관리 화면 틀 밖에서 useAdmin을 불렀어요.");
  return value;
}

// ---------- 로그인 ----------

function Logo() {
  return (
    <Link className="logo" href="/" aria-label="도화 홈">
      <strong>도화</strong>
      <small>DOHWA<br />BOTANICAL STUDIO</small>
    </Link>
  );
}

function AdminLogin({ onLogin }: { onLogin: () => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await api("/auth/login", { method: "POST", body: { username: form.get("username"), password: form.get("password") } });
      onLogin();
    } catch (err) {
      setError(err instanceof ApiError && err.status === 429 ? "잠시 후 다시 시도해 주세요." : (err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="admin-login">
      <form className="login-box" onSubmit={submit}>
        <Logo />
        <h1>관리자 로그인</h1>
        <p className="sub" style={{ marginBottom: 22 }}>사장님 전용 관리 화면</p>
        <div className="field">
          <label htmlFor="admin-username">아이디</label>
          <input id="admin-username" name="username" autoComplete="username" autoCapitalize="none" required />
        </div>
        <div className="field">
          <label htmlFor="admin-password">비밀번호</label>
          <input id="admin-password" name="password" type="password" autoComplete="current-password" required />
        </div>
        {error ? <p className="field-error" role="alert" style={{ marginBottom: 12 }}>{error}</p> : null}
        <button className="btn" type="submit" disabled={busy}>{busy ? "확인하는 중…" : "로그인"}</button>
        <p className="hint" style={{ marginTop: 15 }}><Link href="/">고객 홈페이지로 돌아가기 ↗</Link></p>
      </form>
    </div>
  );
}

// ---------- 틀 ----------

export function AdminApp({ children }: { children: ReactNode }) {
  const path = usePathname() || "/admin/";
  const router = useRouter();
  const key = keyOf(path);
  const [me, setMe] = useState<Me | null | undefined>(undefined); // undefined: 확인 중, null: 로그인 필요
  const [message, setMessage] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const check = useCallback(() => {
    api<Me>("/auth/me").then(setMe).catch(() => setMe(null));
  }, []);

  useEffect(check, [check]);
  useEffect(() => {
    const onUnauthorized = () => setMe(null);
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);
  useEffect(() => {
    document.title = `${titleOf(key)} | 도화 관리`;
  }, [key, me]);

  const toast = useCallback((text: string) => {
    setMessage(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(""), 3500);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } finally {
      setMe(null);
      router.push("/admin/");
    }
  }, [router]);

  if (me === undefined) return <div className="admin-login" aria-busy="true" />;
  if (me === null) return <AdminLogin onLogin={check} />;

  const tabActive = (k: string) => k === key || (k === "more" && !TABS.some(([t]) => t === key));

  return (
    <AdminContext.Provider value={{ me, toast, logout }}>
      <div className="admin-layout">
        <aside className="admin-side">
          <Logo />
          {ADMIN_NAV.map(([k, title]) => (
            <Link key={k} className={`nav-item${k === key ? " active" : ""}`} href={adminHref(k)} aria-current={k === key ? "page" : undefined}>
              <AdminIcon name={k} /><span>{title}</span>
            </Link>
          ))}
          <div className="side-bottom">
            <Link className="nav-item" href="/" target="_blank"><AdminIcon name="site" /> 고객 사이트 ↗</Link>
            <button className="btn outline" type="button" onClick={logout}>로그아웃</button>
          </div>
        </aside>
        <main className="admin-main app-enter" id="main" key={key}>
          <header className="admin-header">
            <div className="admin-title">
              <span className="admin-brand">DOHWA / STUDIO</span>
              <h1>{titleOf(key)}</h1>
            </div>
          </header>
          {children}
        </main>
        <nav className="admin-bottom" aria-label="관리자 하단 메뉴">
          {TABS.map(([k, title]) => (
            <Link key={k} href={adminHref(k)} className={tabActive(k) ? "active" : undefined} aria-current={tabActive(k) ? "page" : undefined}>
              <AdminIcon name={k} /><span>{title}</span>
            </Link>
          ))}
        </nav>
      </div>
      {message ? <div className="toast" role="status">{message}</div> : null}
    </AdminContext.Provider>
  );
}

// ---------- 편집 창 ----------

/** 프로토타입 showModal. 휴대폰에서는 화면 전체를 덮는다 (dohwa.css body:has(.admin-layout) dialog) */
export function AdminDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
    document.body.classList.add("dialog-open");
    return () => document.body.classList.remove("dialog-open");
  }, []);
  return (
    <dialog ref={ref} onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="modal-head">
        <h2 style={{ fontSize: 23 }}>{title}</h2>
        <button className="icon-btn" type="button" onClick={onClose} aria-label="닫기">×</button>
      </div>
      {children}
    </dialog>
  );
}

/** 아직 연결하지 않은 메뉴 */
export function AdminSoon({ what }: { what: string }) {
  return (
    <div className="panel">
      <p className="admin-empty">{what} 관리는 다음 업데이트에서 열려요. 서버 기능은 준비되어 있고, 사진 올리기와 함께 화면을 붙일 예정이에요.</p>
      <Link className="btn outline" href="/admin/">대시보드로</Link>
    </div>
  );
}
