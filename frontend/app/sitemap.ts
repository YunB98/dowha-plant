/* sitemap.xml (빌드 때 out/sitemap.xml로). 손님 페이지와 상세 페이지 전부.
   상세 목록은 각 페이지의 generateStaticParams와 같은 함수에서 읽는다 (빌드된 페이지와 어긋나지 않게).
   주소 끝의 /는 next.config.mjs trailingSlash와 맞춘다 */
import type { MetadataRoute } from "next";

import { getCases, getGuides, getPlants, getWorkshops } from "@/lib/content";

export const dynamic = "force-static";

const SITE = "https://dowha-plant.shop";
const PAGES = ["/", "/plants/", "/classes/", "/cases/", "/guides/", "/visit/", "/outreach/", "/links/"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [plants, workshops, cases, guides] = await Promise.all([getPlants(), getWorkshops(), getCases(), getGuides()]);
  return [
    ...PAGES.map((path) => ({ url: SITE + path })),
    ...plants.map((p) => ({ url: `${SITE}/plants/${p.id}/`, lastModified: p.publishedAt })),
    ...workshops.map((w) => ({ url: `${SITE}/classes/${w.id}/` })),
    ...cases.map((c) => ({ url: `${SITE}/cases/${c.id}/` })),
    ...guides.map((g) => ({ url: `${SITE}/guides/${encodeURIComponent(g.slug)}/` })),
  ];
}
