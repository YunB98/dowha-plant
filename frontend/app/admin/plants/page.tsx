"use client";
/* 식물 관리 (ADR 0031): 사장님이 식물을 직접 등록하고 상세 글을 쓴다. 클래스·가이드와 같은 화면(ContentPage) */
import { ContentPage } from "@/components/admin/content";
import { PLANTS } from "@/components/admin/content-configs";

export default function Page() {
  return <ContentPage config={PLANTS} />;
}
