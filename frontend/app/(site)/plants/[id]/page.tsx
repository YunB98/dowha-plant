/* 식물 상세 (ADR 0031). 사장님이 관리 화면에서 쓴 글로 빌드할 때 HTML을 만든다. 없는 id는 404.
   구성은 스마트스토어 상세와 같은 흐름: 위에 사진·가격·버튼 → 상세정보(소개, 관리법, 사진, 안내 사항)
   → 모든 식물 공통의 "주문 전 유의사항"·"배송 안내"(가게 정보 설정).
   주문은 받지 않는다 (ADR 0012): 스마트스토어 상품 주소가 있으면 구매 버튼, 없으면 상담 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { Photo } from "@/components/cards";
import { ContactButton } from "@/components/dialogs";
import { StatusBadge } from "@/components/ui";
import { getGuides, getPlant, getPlants, getShop, PLACEHOLDER, staticParams } from "@/lib/content";
import { SALE_LABEL } from "@/lib/demo";
import { won } from "@/lib/format";

export const dynamicParams = false;

export async function generateStaticParams() {
  return staticParams("id", (await getPlants()).map((p) => p.id));
}

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const p = (await getPlants()).find((x) => x.id === id);
  return p ? { title: p.name, description: p.summary || undefined, openGraph: p.image ? { images: [p.image] } : undefined } : {};
}

/** 빈 줄로 문단을 나누고, 문단 안의 줄바꿈은 그대로 */
function Paragraphs({ text }: { text: string }) {
  const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return <>{blocks.map((b, i) => <p key={i}>{b.split("\n").map((line, j) => <span key={j}>{j ? <br /> : null}{line}</span>)}</p>)}</>;
}

/** 한 줄에 하나씩 (앞의 *, -, · 는 떼고 목록으로) */
function Lines({ text }: { text: string }) {
  const lines = text.split("\n").map((l) => l.trim().replace(/^[*\-·•]\s*/, "")).filter(Boolean);
  return lines.length ? <ul className="plant-lines">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul> : null;
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="plant-block">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export default async function PlantDetail({ params }: Props) {
  const { id } = await params;
  const p = id === PLACEHOLDER ? undefined : await getPlant(id);
  if (!p) notFound();
  const shop = await getShop();
  // 공개된 가이드가 있을 때만 연결 (없는 가이드로 가는 링크를 만들지 않는다)
  const guide = p.guideSlug && (await getGuides()).some((g) => g.slug === p.guideSlug) ? p.guideSlug : null;
  const care: [string, string][] = ([["물주기", p.watering], ["빛", p.light], ["온도", p.temperature], ["관리 팁", p.careTips]] as [string, string][])
    .filter(([, v]) => v.trim());
  const sold = p.saleStatus === "sold";

  return (
    <div className="wrap content">
      <div className="crumb"><Link href="/">홈</Link> / <Link href="/plants/">식물</Link> / {p.name}</div>
      <div className="detail">
        <Photo src={p.images[0]?.url ?? p.image} alt={p.images[0]?.alt || p.name} />
        <div className="detail-info">
          <StatusBadge status={p.saleStatus} />
          <h1>{p.name}</h1>
          {p.summary ? <p className="sub">{p.summary}</p> : null}
          <div className="price">{won(p.price)}</div>
          <dl className="meta">
            {p.size ? <div><dt>크기</dt><dd>{p.size}</dd></div> : null}
            {p.purposes.length ? <div><dt>추천 목적</dt><dd>{p.purposes.join(" · ")}</dd></div> : null}
            {p.saleStatus ? <div><dt>판매 상태</dt><dd>{SALE_LABEL[p.saleStatus]}</dd></div> : null}
            {shop.options.length && !sold ? (
              <div className="detail-options"><dt>추가 옵션</dt><dd>{shop.options.join(" · ")}<small>구매할 때 원하시면 함께 준비해 드려요 (선택)</small></dd></div>
            ) : null}
          </dl>
          <div className="button-row">
            {p.storeUrl && !sold ? (
              <a className="btn" href={p.storeUrl} target="_blank" rel="noopener">스마트스토어에서 구매하기 ↗</a>
            ) : null}
            <ContactButton className={p.storeUrl && !sold ? "btn outline" : "btn"}>
              {sold ? "비슷한 식물 추천받기" : "이 식물 상담하기"}
            </ContactButton>
            {guide ? <Link className="btn outline" href={`/guides/${guide}/`}>관리 가이드</Link> : null}
          </div>
        </div>
      </div>

      <article className="plant-body" aria-label="상세정보">
        <div className="eyebrow">DETAIL</div>
        <h2 className="plant-body-title">{p.name}</h2>
        {p.description.trim() ? <div className="plant-text"><Paragraphs text={p.description} /></div> : null}

        {care.length ? (
          <Block title={`${p.name} 관리법`}>
            <dl className="plant-care">
              {care.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
          </Block>
        ) : null}

        {p.images.length > 1 ? (
          <div className="plant-photos">
            {/* 첫 사진은 위에 이미 크게 보인다. 나머지를 본문에 차례로 */}
            {p.images.slice(1).map((im) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={im.url} src={im.url} alt={im.alt || p.name} loading="lazy" />
            ))}
          </div>
        ) : null}

        {p.notes.trim() ? <Block title="안내"><Lines text={p.notes} /></Block> : null}
        {shop.noticeOrder.trim() ? <Block title="주문 전 유의사항"><Lines text={shop.noticeOrder} /></Block> : null}
        {shop.noticeShipping.trim() ? <Block title="배송 안내"><Lines text={shop.noticeShipping} /></Block> : null}
      </article>
    </div>
  );
}
