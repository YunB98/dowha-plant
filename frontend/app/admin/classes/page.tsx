"use client";
import { ContentPage } from "@/components/admin/content";
import { WORKSHOPS } from "@/components/admin/content-configs";

export default function Page() {
  return <ContentPage config={WORKSHOPS} />;
}
