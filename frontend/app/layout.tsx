import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
// 프로토타입이 지정한 명조(--serif). npm 패키지로 넣어 빌드가 Google Fonts에 의존하지 않게 한다
// (2026-11-30 next/font/google이 GitHub x64 러너에서 Google 응답 형식 때문에 빌드를 멈췄다).
// 글자 범위(unicode-range)별로 나뉜 파일이라 쓰는 글자의 파일만 받는다
import "@fontsource/noto-serif-kr/400.css";
import "@fontsource/noto-serif-kr/600.css";
import "./dohwa.css";
import "./site.css";

import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import { IS_PREVIEW } from "@/lib/format";

export const metadata: Metadata = {
  metadataBase: new URL("https://dowha-plant.shop"),
  title: { default: "도화 | 식물가게", template: "%s | 도화 식물가게" },
  description: "전주 남부시장 청년몰 식물가게 도화. 식물 소개, 클래스와 출강, 식물 관리 가이드.",
  // 출시 전에는 검색엔진에 올리지 않는다 (예시 사진·내용이 검색에 남지 않게)
  robots: IS_PREVIEW ? { index: false, follow: false } : undefined,
  // 검색 등록 소유 확인 (사장님 네이버 계정, 서치어드바이저). 공개돼도 되는 값이다
  verification: { other: { "naver-site-verification": "439f5de5cff8d6c953be3df0b423a0d313f537dd" } },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#20291e",
};

// 손님 화면 틀은 app/(site)/layout.tsx, 관리 화면 틀은 app/admin/layout.tsx
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
