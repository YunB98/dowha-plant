/* robots.txt (빌드 때 out/robots.txt로). 출시 전(SITE_STAGE != live)에는 모두 막는다.
   관리 화면과 API는 출시 뒤에도 막는다 (관리 화면은 noindex도 붙어 있다) */
import type { MetadataRoute } from "next";

import { IS_PREVIEW } from "@/lib/format";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  if (IS_PREVIEW) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin/", "/api/"] },
    sitemap: "https://dowha-plant.shop/sitemap.xml",
  };
}
