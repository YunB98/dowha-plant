"use client";
/* 휴대폰 아래 탭의 "더보기" (프로토타입 adminMore) */
import Link from "next/link";

import { ADMIN_NAV, adminHref, AdminIcon, useAdmin } from "@/components/admin/shell";

const GROUPS: [string, string[]][] = [["콘텐츠", ["classes", "cases", "works", "qr"]], ["설정", ["settings", "account"]]];

export default function More() {
  const { logout } = useAdmin();
  return (
    <>
      {GROUPS.map(([title, keys]) => (
        <section className="admin-menu-group" key={title}>
          <h2>{title}</h2>
          {keys.map((k) => (
            <Link key={k} className="admin-menu-row" href={adminHref(k)}>
              <AdminIcon name={k} /><span>{ADMIN_NAV.find(([x]) => x === k)?.[1]}</span><span className="chevron">›</span>
            </Link>
          ))}
        </section>
      ))}
      <section className="admin-menu-group">
        <h2>서비스</h2>
        <a className="admin-menu-row" href="/" target="_blank" rel="noopener"><AdminIcon name="site" /><span>고객 홈페이지</span><span className="chevron">↗</span></a>
        <button className="admin-menu-row logout-row" type="button" onClick={logout}><span>로그아웃</span><span className="chevron">›</span></button>
      </section>
    </>
  );
}
