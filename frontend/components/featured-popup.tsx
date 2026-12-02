"use client";
/* 인기 상품 팝업 (사장님 피드백 2026-12-02, cafe24 "지금 이 순간 가장 핫한 상품" 참고).
   - 관리 화면에서 '인기 상품'으로 고른 공개 식물(최대 3개)이 있을 때만 뜬다
   - 처음 들어오고 잠시 뒤 오른쪽 아래(휴대폰은 아래쪽)에 뜬다. 닫으면 하루 동안 다시 띄우지 않는다
   - 관리 화면·상품 상세에서는 띄우지 않는다 (보고 있는 화면을 가리지 않게) */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import type { Plant } from "@/lib/demo";
import { won } from "@/lib/format";

const KEY = "dowha:popup-hidden-until";
const DAY = 24 * 60 * 60 * 1000;

export function FeaturedPopup({ plants, title, subtitle }: { plants: Plant[]; title: string; subtitle: string }) {
  const path = usePathname() || "/";
  const [show, setShow] = useState(false);
  const items = plants.filter((p) => p.featured).slice(0, 3);
  const quietPage = path.startsWith("/plants/") && path !== "/plants/";

  useEffect(() => {
    if (!items.length || quietPage) return;
    let hiddenUntil = 0;
    try {
      hiddenUntil = Number(localStorage.getItem(KEY) || 0);
    } catch {
      /* 저장소를 못 쓰는 브라우저(사생활 보호 모드 등)는 매번 보여 준다 */
    }
    if (Date.now() < hiddenUntil) return;
    const t = setTimeout(() => setShow(true), 1500);
    return () => clearTimeout(t);
  }, [items.length, quietPage]);

  if (!show || quietPage) return null;

  const close = () => {
    setShow(false);
    try {
      localStorage.setItem(KEY, String(Date.now() + DAY));
    } catch {
      /* 무시: 이번 방문 동안만 닫힌다 */
    }
  };

  return (
    <aside className="featured-popup" role="dialog" aria-labelledby="featured-popup-title">
      <button type="button" className="featured-close" onClick={close} aria-label="닫기 (하루 동안 보지 않기)">×</button>
      <h2 id="featured-popup-title">{title || "지금 이 순간 가장 사랑받는 식물"}</h2>
      <p>{subtitle || "처음 오신 분께 도화에서 가장 많이 찾는 식물을 소개해요."}</p>
      <ul>
        {items.map((p) => (
          <li key={p.id}>
            <Link href={`/plants/${p.id}/`} onClick={close}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {p.image ? <img src={p.image} alt="" loading="lazy" /> : <span className="featured-noimg" />}
              <span className="featured-name">{p.name}</span>
              <b>{won(p.price)}</b>
            </Link>
          </li>
        ))}
      </ul>
      <button type="button" className="featured-hide" onClick={close}>오늘 하루 보지 않기</button>
    </aside>
  );
}
