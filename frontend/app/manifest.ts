/* 웹 앱 매니페스트 (빌드 때 out/manifest.webmanifest로). 휴대폰 홈 화면에 추가할 때 이름·아이콘·색을 쓴다.
   아이콘은 scripts/make-icons.mjs가 app/icon.svg에서 만든다 */
import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "도화 식물가게",
    short_name: "도화",
    description: "전주 남부시장 청년몰 식물가게 도화",
    start_url: "/",
    display: "browser",
    background_color: "#faf9f6",
    theme_color: "#20291e",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
