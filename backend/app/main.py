"""도화 백엔드 API.

API 명세는 docs/api-spec.md, 실제 문서는 /api/docs 에서 자동 생성된다 (prod에서는 닫는다).
"""

import logging

from fastapi import Depends, FastAPI
from prometheus_client import REGISTRY, make_asgi_app
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app import http_metrics
from app import admin_content, admin_inquiries, admin_qr, admin_settings, admin_summary, admin_uploads, auth, errors, inquiries, plants, public, purge, qr
from app.config import get_settings
from app.db import SessionLocal, get_db

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
# httpx는 요청 URL을 INFO로 남기는데, 텔레그램 URL에는 봇 토큰이 들어 있다
logging.getLogger("httpx").setLevel(logging.WARNING)

settings = get_settings()
settings.signing_key  # 운영에서 SESSION_SECRET이 없으면 여기서 시작을 멈춘다

app = FastAPI(
    title="도화 API",
    version="0.1.0",
    docs_url=None if settings.is_prod else "/api/docs",
    redoc_url=None,
    openapi_url=None if settings.is_prod else "/api/openapi.json",
    default_response_class=errors.JSONResponse,
)
errors.register(app)
http_metrics.register(app)  # 요청 수·응답 코드·응답 시간
app.include_router(public.router)
app.include_router(plants.router)
app.include_router(inquiries.router)
app.include_router(qr.router)
app.include_router(auth.router)
app.include_router(admin_inquiries.router)
app.include_router(admin_summary.router)
app.include_router(admin_qr.router)
app.include_router(admin_settings.router)
app.include_router(admin_uploads.router)
app.include_router(admin_content.router)

# 보관 기간이 지난 개인정보가 남아 있는지 (app.purge). 수집할 때마다 DB에서 센다
REGISTRY.register(purge.OverdueCollector(SessionLocal))

# Prometheus 수집 경로. Nginx는 /api/, /q/, /umami/ 만 넘기므로 밖에서는 닿지 않는다.
app.mount("/metrics", make_asgi_app())


@app.get("/api/v1/health", tags=["system"])
def health() -> dict[str, str]:
    """프로세스가 살아 있는지 (컨테이너 헬스 체크). DB는 확인하지 않는다."""
    return {"status": "ok"}


@app.get("/api/v1/health/ready", tags=["system"])
def ready(db: Session = Depends(get_db)) -> errors.JSONResponse:
    """요청을 처리할 수 있는지 (DB 연결 포함). 배포 확인과 외부 헬스 체크(UptimeRobot)용."""
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        return errors.JSONResponse({"status": "unavailable", "database": "error"}, status_code=503)
    return errors.JSONResponse({"status": "ok", "database": "ok"})


# 외부 헬스체크(UptimeRobot)는 HEAD로 확인한다. GET만 받으면 405가 나서 장애로 판정된다.
# 문서에는 GET만 둔다 (같은 함수를 두 메서드로 문서에 올리면 operation id가 겹친다)
app.add_api_route("/api/v1/health", health, methods=["HEAD"], include_in_schema=False)
app.add_api_route("/api/v1/health/ready", ready, methods=["HEAD"], include_in_schema=False)
