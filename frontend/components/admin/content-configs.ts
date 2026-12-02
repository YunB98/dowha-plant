/* 관리 화면 콘텐츠 네 종류의 필드 정의 (서버 입력 형식: backend/app/admin_content.py의 *In 모델) */
import type { ContentConfig, Option } from "@/components/admin/content";
import { AUDIENCES, ORGANIZATION_LABEL, PURPOSES } from "@/lib/demo";

const ORG_OPTIONS = Object.entries(ORGANIZATION_LABEL) as Option[];
const AUDIENCE_OPTIONS = AUDIENCES.map(([k, v]) => [k, v] as Option);
const published = (s: string): [string, "" | "reserved" | "sold"] => (s === "published" ? ["공개", ""] : ["비공개", "sold"]);

export const WORKSHOPS: ContentConfig = {
  target: "workshops",
  noun: "클래스",
  intro: "'모집 중'과 '지금은 모집 안 함'은 사이트에 보이고, '숨김'은 보이지 않아요. 순서는 숫자가 작을수록 앞에 나와요.",
  statusLabel: (s) => (s === "open" ? ["모집 중", ""] : s === "closed" ? ["모집 안 함", "reserved"] : ["숨김", "sold"]),
  defaults: { min_people: 1, max_people: 4, duration_min: 60, duration_max: 90, supports_outreach: true, status: "hidden", sort_order: 0 },
  fields: [
    { name: "name", label: "클래스 이름", type: "text", required: true, placeholder: "예: 테라리움 만들기" },
    { name: "description", label: "소개", type: "textarea" },
    { name: "price_per_person", label: "1인 가격 (원)", type: "number", required: true, half: true },
    { name: "status", label: "모집 상태", type: "select", required: true, half: true,
      options: [["open", "모집 중"], ["closed", "지금은 모집 안 함"], ["hidden", "숨김 (사이트에 안 보임)"]] },
    { name: "min_people", label: "최소 인원", type: "number", half: true },
    { name: "max_people", label: "최대 인원", type: "number", half: true },
    { name: "duration_min", label: "최소 시간 (분)", type: "number", half: true },
    { name: "duration_max", label: "최대 시간 (분)", type: "number", half: true },
    { name: "sort_order", label: "보여 줄 순서", type: "number", half: true, hint: "작을수록 앞" },
    { name: "is_seasonal", label: "시즌 클래스", type: "checkbox", half: true },
    { name: "supports_outreach", label: "출강 가능", type: "checkbox", half: true },
  ],
};

export const CASES: ContentConfig = {
  target: "cases",
  noun: "진행 사례",
  intro: "기관 이름은 기관이 공개해도 된다고 한 만큼만 적어 주세요. 예: '전주 지역 초등학교'",
  statusLabel: published,
  defaults: { is_published: false },
  fields: [
    { name: "title", label: "사례 제목", type: "text", required: true, placeholder: "예: 초등학교 3학년 다육 화분 만들기" },
    { name: "organization_display_name", label: "기관 이름 (사이트에 보이는 이름)", type: "text", required: true, half: true },
    { name: "organization_type", label: "기관 유형", type: "select", required: true, half: true, options: ORG_OPTIONS },
    { name: "held_on", label: "진행한 날", type: "date", required: true, half: true },
    { name: "participant_count", label: "참여 인원", type: "number", nullable: true, half: true },
    { name: "audience", label: "대상", type: "select", nullable: true, half: true, options: AUDIENCE_OPTIONS },
    { name: "workshop_id", label: "진행한 클래스", type: "select", nullable: true, numeric: true, half: true, optionsFrom: "/workshops" },
    { name: "summary", label: "내용", type: "textarea" },
    { name: "is_published", label: "사이트에 공개", type: "checkbox" },
  ],
};

export const SHOWCASE: ContentConfig = {
  target: "showcase",
  noun: "대표 작품",
  statusLabel: published,
  defaults: { sort_order: 0, is_published: false },
  fields: [
    { name: "title", label: "작품 이름", type: "text", required: true },
    { name: "description", label: "소개", type: "textarea" },
    { name: "store_url", label: "스마트스토어 상품 주소", type: "url", nullable: true, hint: "smartstore.naver.com 주소만" },
    { name: "sort_order", label: "보여 줄 순서", type: "number", half: true, hint: "작을수록 앞" },
    { name: "is_published", label: "사이트에 공개", type: "checkbox", half: true },
  ],
};

export const GUIDES: ContentConfig = {
  target: "guides",
  noun: "관리 가이드",
  intro: "QR 카드가 가이드 주소로 연결돼요. 한 번 공개한 가이드는 주소를 바꿀 수 없어요 (인쇄한 카드가 깨지지 않게).",
  statusLabel: published,
  defaults: { difficulty: "normal", status: "draft" },
  fields: [
    { name: "name", label: "식물 이름", type: "text", required: true, half: true, placeholder: "예: 몬스테라" },
    { name: "scientific_name", label: "학명", type: "text", nullable: true, half: true, placeholder: "예: Monstera deliciosa" },
    { name: "slug", label: "주소 (영문)", type: "text", required: true, half: true, placeholder: "monstera-deliciosa",
      hint: "dowha-plant.shop/guides/주소/ — 영문 소문자·숫자·하이픈",
      locked: (item) => (item.published_at ? "공개한 적이 있는 가이드라 주소를 바꿀 수 없어요." : null) },
    { name: "difficulty", label: "난이도", type: "select", required: true, half: true,
      options: [["easy", "쉬움"], ["normal", "보통"], ["hard", "어려움"]] },
    { name: "summary", label: "한 줄 소개", type: "textarea" },
    { name: "light", label: "햇빛", type: "textarea" },
    { name: "watering", label: "물주기", type: "textarea" },
    { name: "temperature", label: "온도", type: "textarea" },
    { name: "humidity", label: "습도", type: "textarea" },
    { name: "seasonal_care", label: "계절별 관리", type: "textarea" },
    { name: "troubleshooting", label: "문제 해결", type: "textarea" },
    { name: "status", label: "공개 상태", type: "select", required: true, options: [["draft", "비공개 (작성 중)"], ["published", "공개"]] },
  ],
};

/** 식물 상품 (ADR 0031). 상세 페이지는 이 순서로 보인다: 사진·가격 → 소개 → 관리법 → 사진들 → 안내 → 공통 안내 */
export const PLANTS: ContentConfig = {
  target: "plants",
  noun: "식물",
  intro: "새로 등록하면 비공개로 시작해요. 사진을 올리고 '사이트에 공개'를 켜 주세요. 주문 전 유의사항·배송 안내는 모든 식물에 같아서 '가게 정보'에서 한 번만 써요.",
  statusLabel: published,
  defaults: { is_published: false, is_featured: false, sort_order: 0, purposes: [] },
  fields: [
    { name: "name", label: "식물 이름", type: "text", required: true, placeholder: "예: 무늬 홍콩야자" },
    { name: "summary", label: "한 줄 소개 (목록 카드에 보여요)", type: "text", placeholder: "예: 자연스럽게 뻗은 가지와 잎의 무늬가 매력적이에요." },
    { name: "price", label: "가격 (원)", type: "number", nullable: true, half: true, hint: "비우면 '상담 후 안내'" },
    { name: "sale_status", label: "판매 상태", type: "select", nullable: true, half: true,
      options: [["available", "판매 중"], ["reserved", "예약 중"], ["sold", "판매 완료"]] },
    { name: "size", label: "크기", type: "text", half: true, placeholder: "예: 높이 약 70cm" },
    { name: "sort_order", label: "보여 줄 순서", type: "number", half: true, hint: "작을수록 앞 (같으면 최근 등록 순)" },
    { name: "description", label: "상세 소개", type: "textarea", rows: 8,
      hint: "빈 줄을 넣으면 문단이 나뉘어요. 사진은 아래 '사진'에 올리면 글 아래에 차례로 보여요." },
    { name: "watering", label: "물주기", type: "textarea", rows: 2, half: true, placeholder: "겉흙이 마르면 듬뿍 주세요." },
    { name: "light", label: "빛", type: "textarea", rows: 2, half: true, placeholder: "직사광선을 피한 은은한 햇빛이 좋아요." },
    { name: "temperature", label: "온도", type: "textarea", rows: 2, half: true, placeholder: "따뜻한 실내 환경이 적당해요." },
    { name: "care_tips", label: "그 밖의 관리 (통풍 등)", type: "textarea", rows: 2, half: true, placeholder: "통풍에 신경 써 주세요." },
    { name: "notes", label: "이 식물 안내 사항 (한 줄에 하나)", type: "textarea", rows: 4,
      placeholder: "사진과 동일한 식물 배송입니다.\n화분 받침 미포함입니다.\n차량 배송 식물입니다." },
    { name: "purposes", label: "이런 분께 (사이트 필터)", type: "multi", options: PURPOSES.map((p) => [p, p] as Option) },
    { name: "store_url", label: "스마트스토어 상품 주소", type: "url", nullable: true,
      hint: "넣으면 '스마트스토어에서 구매하기' 버튼이 생겨요 (smartstore.naver.com 주소만)" },
    { name: "plant_guide_id", label: "연결할 관리 가이드", type: "select", nullable: true, numeric: true, optionsFrom: "/guides" },
    { name: "is_featured", label: "인기 상품 팝업에 넣기", type: "checkbox", half: true, hint: "최대 3개까지 보여요" },
    { name: "is_published", label: "사이트에 공개", type: "checkbox", half: true },
  ],
};
