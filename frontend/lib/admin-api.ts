/* 관리 화면 → 관리 API (docs/api-spec.md 2장).
   - 같은 도메인에서 부르므로 로그인 쿠키(HttpOnly, SameSite=Strict, Path=/api/v1/admin)가 자동으로 붙는다
   - 브라우저가 변경 요청에 Origin 헤더를 붙이고, 서버가 그것으로 CSRF를 막는다
   - 로컬 개발: next dev가 /api를 로컬 API(127.0.0.1:8000)로 넘긴다 (next.config.mjs) */

export const ADMIN_API = "/api/v1/admin";

/** 로그인이 풀렸을 때(401) 관리 화면 틀이 로그인 화면으로 바꾸도록 알리는 이벤트 */
export const UNAUTHORIZED_EVENT = "dowha:admin-unauthorized";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** 입력 항목별 오류 (VALIDATION_ERROR의 details) */
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

type ErrorBody = { error?: { message?: string; details?: { field?: string; message?: string }[] } };

async function toError(res: Response): Promise<ApiError> {
  let body: ErrorBody = {};
  try {
    body = (await res.json()) as ErrorBody;
  } catch {
    /* 본문이 JSON이 아니면 상태 코드로만 알린다 */
  }
  const fields: Record<string, string> = {};
  for (const d of body.error?.details ?? []) if (d.field && d.message) fields[d.field] = d.message;
  const fallback = res.status >= 500 ? "서버에 잠시 문제가 있어요. 잠시 후 다시 시도해 주세요." : "요청을 처리하지 못했어요.";
  return new ApiError(res.status, body.error?.message || fallback, fields);
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(ADMIN_API + path, {
      method: init.method ?? "GET",
      headers: init.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "인터넷 연결을 확인해 주세요.");
  }
  if (res.status === 401 && path !== "/auth/login") window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  if (!res.ok) throw await toError(res);
  return (res.status === 204 ? undefined : await res.json()) as T;
}

// ---------- 응답 형식 ----------

export type Me = { username: string; role: string };

export type Summary = {
  inquiries: { received: number; contacted: number; this_month: number };
  qr_scans: { last_30_days: number };
  content: { cases: number; guides_published: number; showcase: number };
};

export type InquiryStatus = "received" | "contacted" | "quoted" | "confirmed" | "completed" | "canceled";
export type InquiryType = "outreach" | "group_visit" | "corporate_order" | "other";

export const INQUIRY_STATUS: [InquiryStatus, string][] = [
  ["received", "접수"], ["contacted", "연락함"], ["quoted", "견적 보냄"],
  ["confirmed", "확정"], ["completed", "완료"], ["canceled", "취소"],
];
export const INQUIRY_TYPE: [InquiryType, string][] = [
  ["outreach", "출강"], ["group_visit", "매장 단체 수업"], ["corporate_order", "기업 대량 화분"], ["other", "기타"],
];
export const label = <K extends string>(pairs: [K, string][], key: string | null | undefined) =>
  pairs.find(([k]) => k === key)?.[1] ?? key ?? "";

type WorkshopRef = { id: number; name: string } | null;

export type InquiryListItem = {
  id: number;
  type: InquiryType;
  status: InquiryStatus;
  organization_name: string | null;
  contact_name: string | null;
  phone: string | null; // 가운데를 가린 값
  people_count: number | null;
  preferred_schedule: string | null;
  workshop: WorkshopRef;
  created_at: string;
  pii_purged: boolean;
};
export type InquiryPage = { items: InquiryListItem[]; total: number; page: number; size: number };

export type InquiryDetail = Omit<InquiryListItem, "pii_purged"> & {
  organization_type: string | null;
  email: string | null;
  audience: string | null;
  location: string | null;
  budget_range: string | null;
  source: string | null;
  message: string;
  admin_memo: string;
  contacted_at: string | null;
  completed_at: string | null;
  pii_purged_at: string | null;
};

export type BlogKind = "plant" | "class" | "outreach" | "gift" | "other";
export type SaleStatus = "available" | "reserved" | "sold";

export const BLOG_KIND: [BlogKind, string][] = [
  ["plant", "식물"], ["class", "클래스"], ["outreach", "출강"], ["gift", "답례품"], ["other", "기타"],
];
export const SALE_STATUS: [SaleStatus, string][] = [["available", "판매 중"], ["reserved", "예약 중"], ["sold", "판매 완료"]];

export type BlogPost = {
  id: number;
  title: string;
  display_name: string | null;
  name: string;
  excerpt: string;
  kind: BlogKind;
  purposes: string[];
  sale_status: SaleStatus | null;
  price: number | null;
  size: string;
  plant_guide_id: number | null;
  is_hidden: boolean;
  thumbnail_url: string | null;
  blog_url: string;
  published_at: string;
};

export type GuideListItem = { id: number; title: string; status: string };

export const SETTING_KEYS = [
  "contact.phone", "contact.kakao_url", "contact.naver_talk_url", "contact.instagram",
  "links.smartstore_url", "links.naver_place_url", "store.address", "store.hours", "outreach.service_area",
] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];
export type Settings = Record<SettingKey, string | null> & { "outreach.brochure_url": string | null };

// ---------- 표시 ----------

const KST = { timeZone: "Asia/Seoul" } as const;

/** 2026-11-30T05:00:00Z → 11월 30일 14:00 */
export function when(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("ko-KR", { ...KST, month: "long", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
}

// ---------- 콘텐츠 (클래스·사례·작품·가이드) ----------

export type ContentTarget = "workshops" | "cases" | "showcase" | "guides";

export type ImageItem = { id: number; image_url: string; alt_text: string; sort_order: number };

/** 목록 한 줄. status: 클래스 open/closed/hidden, 가이드 draft/published, 사례·작품 published/hidden */
export type Listed = { id: number; title: string; status: string; thumbnail_url: string | null; image_count: number; updated_at: string };

/** 상세: 종류마다 필드가 다르다 (화면은 components/admin/content.tsx의 필드 정의로 그린다) */
export type ContentDetail = Record<string, unknown> & { id: number; images: ImageItem[] };

export type QrCode = {
  id: number;
  code: string;
  url: string;
  label: string;
  is_active: boolean;
  plant_guide: { id: number; slug: string; name: string; status: string } | null;
  scans_total: number;
  scans_last_30_days: number;
  created_at: string;
};

// ---------- 파일 올리기 (docs/api-spec.md "사진 업로드") ----------

type Presign = { upload_url: string; fields: Record<string, string>; s3_key: string };

/** 1. 서버에 업로드 주소를 받고 2. 브라우저가 S3로 바로 올린다. 연결(3단계)은 부르는 쪽이 한다. 돌려주는 값은 s3_key */
export async function uploadToStorage(file: Blob, purpose: "image" | "brochure"): Promise<string> {
  const p = await api<Presign>("/uploads/presign", {
    method: "POST",
    body: { purpose, content_type: file.type, size: file.size },
  });
  const form = new FormData();
  for (const [k, v] of Object.entries(p.fields)) form.append(k, v);
  form.append("file", file); // S3 POST 정책: 파일은 맨 마지막
  let res: Response;
  try {
    res = await fetch(p.upload_url, { method: "POST", body: form });
  } catch {
    throw new ApiError(0, "사진 저장소에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.");
  }
  if (!res.ok) throw new ApiError(res.status, "파일을 올리지 못했어요. 다시 시도해 주세요.");
  return p.s3_key;
}
