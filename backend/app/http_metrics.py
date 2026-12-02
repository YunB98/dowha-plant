"""API 요청 지표: 요청 수, 응답 코드, 응답 시간 (RED: Rate, Errors, Duration).

- route는 실제 주소가 아니라 경로 틀이다 (/api/v1/plants/{plant_id}). 주소마다 시계열이 생기면
  t4g.micro(1GB)의 Prometheus 메모리가 늘어난다 (ADR 0022)
- 없는 주소(404, 경로 틀 없음)는 route="unmatched" 하나로 묶는다. 스캐너가 아무 주소나 찔러도 늘지 않는다
- /metrics 자신과 헬스 체크는 세지 않는다 (Prometheus·배포 확인이 1분마다 부른다)
- 처리 중 예외가 나면 500으로 센다 (응답은 바깥의 오류 처리기가 만든다)
"""

import time
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response
from prometheus_client import Counter, Histogram

HTTP_REQUESTS = Counter(
    "dowha_http_requests_total", "API 요청 수", ["method", "route", "status"]
)
# 정적 사이트는 CloudFront가 주고, API는 대부분 수십 ms. 느린 것(사진 연결·S3)은 수 초까지
HTTP_DURATION = Histogram(
    "dowha_http_request_duration_seconds", "API 응답 시간 (초)", ["method", "route"],
    buckets=(0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0),
)

SKIP_PREFIXES = ("/metrics", "/api/v1/health")


def route_of(request: Request) -> str:
    route = request.scope.get("route")
    return getattr(route, "path", None) or "unmatched"


def register(app: FastAPI) -> None:
    @app.middleware("http")
    async def measure(request: Request, call_next: Callable[[Request], Awaitable[Response]]) -> Response:
        if request.url.path.startswith(SKIP_PREFIXES):
            return await call_next(request)
        start = time.perf_counter()
        status = 500
        try:
            response = await call_next(request)
            status = response.status_code
            return response
        finally:
            route = route_of(request)
            HTTP_REQUESTS.labels(request.method, route, str(status)).inc()
            HTTP_DURATION.labels(request.method, route).observe(time.perf_counter() - start)
