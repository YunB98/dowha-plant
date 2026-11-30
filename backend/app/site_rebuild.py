"""공개 콘텐츠가 바뀌었을 때 정적 사이트 재빌드 요청 (ADR 0015, 0030).

GitHub Actions의 site-rebuild 워크플로를 실행한다 (workflow_dispatch).
- 토큰: 이 저장소의 Actions 쓰기 권한만 있는 fine-grained 토큰 (SSM github-dispatch-token → .env)
  코드를 바꿀 수 있는 권한은 없다. 배포·인프라 워크플로는 production 승인이 있어야 돈다
- 빌드할 커밋: 지금 서버에서 돌고 있는 커밋(APP_COMMIT). 새 화면이 옛 API로, 옛 화면이 새 API로 빌드되지 않게
- 모으기: API는 마지막 요청 뒤 DEBOUNCE_SECONDS 동안 더 바뀌지 않으면 한 번만 보낸다 (사진 여러 장 정렬 등).
  GitHub도 같은 그룹에서 대기 중인 실행은 최신 하나만 남긴다 (concurrency)
- 서버가 그 사이 재시작돼서 요청이 사라져도 괜찮다. 재시작은 배포 때뿐이고, 배포가 사이트를 다시 빌드한다
- 블로그 가져오기(CLI)는 프로세스가 바로 끝나므로 wait=True로 즉시 보낸다

콘텐츠 관리 API는 공개 내용이 바뀌는 모든 곳에서 request_rebuild를 부른다.
"""

import logging
import threading

import httpx

from app.config import get_settings
from app.metrics import SITE_REBUILD_DISPATCHES, SITE_REBUILD_REQUESTS

log = logging.getLogger("dowha.site")

WORKFLOW = "site-rebuild.yml"
DEBOUNCE_SECONDS = 15.0
TIMEOUT = httpx.Timeout(10.0)

_lock = threading.Lock()
_timer: threading.Timer | None = None
_reasons: list[str] = []


def request_rebuild(reason: str, wait: bool = False) -> None:
    """재빌드를 요청한다. 실패해도 예외를 내지 않는다 (콘텐츠 저장은 이미 끝났다)."""
    global _timer
    SITE_REBUILD_REQUESTS.inc()
    log.info("site rebuild requested: %s", reason)
    if wait:
        dispatch([reason])
        return
    with _lock:
        _reasons.append(reason)
        if _timer is None:
            _timer = threading.Timer(DEBOUNCE_SECONDS, _flush)
            _timer.daemon = True
            _timer.start()


def _flush() -> None:
    global _timer
    with _lock:
        reasons = _reasons.copy()
        _reasons.clear()
        _timer = None
    if reasons:
        dispatch(reasons)


def dispatch(reasons: list[str]) -> bool:
    """site-rebuild 워크플로를 실행한다. 보냈으면 True."""
    settings = get_settings()
    if not settings.github_dispatch_token:
        SITE_REBUILD_DISPATCHES.labels(result="disabled").inc()
        log.warning("site rebuild skipped: GITHUB_DISPATCH_TOKEN not set (%d changes)", len(reasons))
        return False

    summary = "; ".join(dict.fromkeys(reasons))  # 같은 이유는 한 번만, 순서 유지
    inputs = {"reason": summary[:200], "commit": settings.app_commit}
    try:
        res = httpx.post(
            f"https://api.github.com/repos/{settings.github_repository}/actions/workflows/{WORKFLOW}/dispatches",
            headers={
                "Authorization": f"Bearer {settings.github_dispatch_token}",
                "Accept": "application/vnd.github+json",
                "X-GitHub-Api-Version": "2022-11-28",
            },
            json={"ref": "main", "inputs": inputs},
            timeout=TIMEOUT,
        )
    except httpx.HTTPError as e:
        SITE_REBUILD_DISPATCHES.labels(result="failure").inc()
        log.error("site rebuild dispatch failed: %s", type(e).__name__)
        return False

    if res.status_code != 204:
        SITE_REBUILD_DISPATCHES.labels(result="failure").inc()
        # 401: 토큰 만료·폐기, 403: 권한 부족, 404: 워크플로 없음 또는 토큰이 저장소를 못 봄, 422: 입력 오류
        log.error("site rebuild dispatch failed: status=%d body=%s", res.status_code, res.text[:200])
        return False

    SITE_REBUILD_DISPATCHES.labels(result="success").inc()
    log.info("site rebuild dispatched: commit=%s reasons=%d", settings.app_commit[:12] or "main", len(reasons))
    return True
