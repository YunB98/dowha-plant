"""비즈니스 지표 (docs/api-spec.md 3장). /metrics는 Nginx가 밖으로 내보내지 않는다."""

from prometheus_client import Counter

INQUIRIES_CREATED = Counter(
    "dowha_inquiries_created_total", "문의 접수 수", ["type", "source"]
)
INQUIRIES_SPAM = Counter("dowha_inquiries_spam_total", "허니팟에 걸린 문의 수")
NOTIFICATIONS_FAILED = Counter(
    "dowha_notifications_failed_total", "알림 실패 수", ["channel"]
)
QR_SCANS = Counter(
    "dowha_qr_scans_total", "QR 스캔 수 (guide: 가이드로, fallback: 목록으로, unknown: 없는 코드)", ["result"]
)
ADMIN_LOGINS = Counter("dowha_admin_logins_total", "관리자 로그인 시도 수", ["result"])
QR_SCAN_FAILED = Counter("dowha_qr_scan_record_failed_total", "QR 스캔 기록 실패 수 (리디렉션은 했음)")
SITE_REBUILD_REQUESTS = Counter("dowha_site_rebuild_requests_total", "공개 콘텐츠 변경으로 사이트 재빌드를 요청한 수")
# 실제로 GitHub에 보낸 결과. 여러 요청을 모아 한 번 보낸다. disabled: 토큰 없음, failure: 토큰 만료·권한·네트워크
SITE_REBUILD_DISPATCHES = Counter("dowha_site_rebuild_dispatches_total", "사이트 재빌드 워크플로 실행 요청 결과", ["result"])
for _result in ("success", "failure", "disabled"):  # 0부터 보이게 (경보의 increase()가 첫 실패를 놓치지 않게)
    SITE_REBUILD_DISPATCHES.labels(result=_result)
UPLOADS_REJECTED = Counter("dowha_uploads_rejected_total", "올라온 파일을 연결하지 않고 거부한 수", ["reason"])
STORAGE_ERRORS = Counter("dowha_storage_errors_total", "S3·CloudFront 요청 실패 수", ["operation"])
BLOG_IMPORTED = Counter("dowha_blog_posts_imported_total", "블로그 RSS에서 새로 가져온 글 수")
BLOG_THUMBNAIL_FAILED = Counter("dowha_blog_thumbnail_failed_total", "블로그 대표 사진 사본 만들기 실패 수 (글은 사진 없이 저장)")
