/* 손님 화면 공통 틀: 머리글, 바닥글, 상담 창, 준비 중 띠.
   관리 화면(/admin)은 이 틀 밖에 있다. app/(site)/layout.tsx와 404 페이지가 쓴다.
   #app: 프로토타입 CSS가 #app 안의 제목(h1, h2)에만 Cafe24 글꼴을 쓴다 (dohwa.css) */
import type { ReactNode } from "react";

import { AttributionCapture } from "@/components/attribution";
import { DialogProvider } from "@/components/dialogs";
import { Motion } from "@/components/motion";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { FeaturedPopup } from "@/components/featured-popup";
import { getPlants, getShop } from "@/lib/content";
import { IS_PREVIEW } from "@/lib/format";

export async function SiteShell({ children }: { children: ReactNode }) {
  const [shop, plants] = await Promise.all([getShop(), getPlants()]);
  return (
    <div id="app">
      <a className="skip" href="#main">본문 바로가기</a>
      <DialogProvider shop={shop} plants={plants}>
        <SiteHeader />
        <main id="main" tabIndex={-1}>{children}</main>
        <SiteFooter shop={shop} />
      </DialogProvider>
      <FeaturedPopup plants={plants} title={shop.popupTitle} subtitle={shop.popupSubtitle} />
      <Motion />
      <AttributionCapture />
      {IS_PREVIEW ? (
        <div className="preview-bar" role="note">사이트를 준비하고 있어요 · 사진과 내용은 예시예요</div>
      ) : null}
    </div>
  );
}
