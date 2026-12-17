import Script from "next/script";
import type { ReactNode } from "react";

import { SiteShell } from "@/components/site-shell";
import { IS_PREVIEW } from "@/lib/format";

// 방문 분석 (ADR 0014). Umami에 등록한 사이트 ID라 공개돼도 된다 (페이지 소스에 그대로 보인다).
// - 손님 화면에만 넣는다 (관리 화면은 app/admin, 이 레이아웃 밖)
// - 출시 빌드에서만, 그리고 dowha-plant.shop에서 열렸을 때만 보낸다 (로컬 개발·미리보기는 세지 않는다)
// - 같은 도메인의 /umami/* → CloudFront → nginx → Umami. 쿠키를 쓰지 않는다
const UMAMI_WEBSITE_ID = "a021ed2d-724c-4b55-84de-e8e5c80c2dd7";

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteShell>{children}</SiteShell>
      {IS_PREVIEW ? null : (
        <Script src="/umami/script.js" strategy="afterInteractive" data-website-id={UMAMI_WEBSITE_ID} data-domains="dowha-plant.shop" />
      )}
    </>
  );
}
