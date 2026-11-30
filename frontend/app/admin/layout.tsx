/* 사장님 관리 화면 (ADR 0007, 0029). 손님 화면 틀(app/(site)) 밖에 있어 머리글·바닥글이 없다.
   정적 파일로 빌드하고, 데이터는 브라우저에서 관리 API로 읽는다. 검색엔진에는 올리지 않는다. */
import type { Metadata } from "next";
import type { ReactNode } from "react";

import { AdminApp } from "@/components/admin/shell";

export const metadata: Metadata = {
  title: { absolute: "도화 관리" }, // 손님 화면의 "| 도화 식물가게"를 붙이지 않는다. 메뉴별 제목은 화면에서 바꾼다
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminApp>{children}</AdminApp>;
}
