"""API 요청 지표 (app/http_metrics.py)"""

from fastapi.testclient import TestClient
from prometheus_client import REGISTRY

from app.http_metrics import HTTP_REQUESTS


def count(method: str, route: str, status: str) -> float:
    return REGISTRY.get_sample_value("dowha_http_requests_total", {"method": method, "route": route, "status": status}) or 0.0


def test_counts_by_route_template_not_path(client: TestClient) -> None:
    before = count("GET", "/api/v1/plants/{plant_id}", "404")
    client.get("/api/v1/plants/123")
    client.get("/api/v1/plants/456")
    assert count("GET", "/api/v1/plants/{plant_id}", "404") == before + 2  # 주소마다 시계열이 생기지 않는다


def test_unknown_paths_share_one_series(client: TestClient) -> None:
    before = count("GET", "unmatched", "404")
    client.get("/wp-login.php")
    client.get("/api/v1/nope/../../etc/passwd")
    assert count("GET", "unmatched", "404") == before + 2


def test_latency_is_recorded(client: TestClient) -> None:
    key = {"method": "GET", "route": "/api/v1/store"}
    before = REGISTRY.get_sample_value("dowha_http_request_duration_seconds_count", key) or 0.0
    client.get("/api/v1/store")
    assert REGISTRY.get_sample_value("dowha_http_request_duration_seconds_count", key) == before + 1


def test_health_and_metrics_are_not_counted(client: TestClient) -> None:
    client.get("/api/v1/health/ready")
    client.get("/metrics/")
    routes = {s.labels["route"] for m in HTTP_REQUESTS.collect() for s in m.samples}
    assert not any(r.startswith(("/metrics", "/api/v1/health")) for r in routes)
