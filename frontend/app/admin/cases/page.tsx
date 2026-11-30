"use client";
import { ContentPage } from "@/components/admin/content";
import { CASES } from "@/components/admin/content-configs";

export default function Page() {
  return <ContentPage config={CASES} />;
}
