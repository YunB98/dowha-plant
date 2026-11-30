"""사이트 자동 재빌드 요청 (app/site_rebuild.py, ADR 0030). GitHub에는 실제로 보내지 않는다."""

import time
from typing import Any

import httpx
import pytest
from prometheus_client import REGISTRY

from app import site_rebuild
from app.config import Settings

URL = "https://api.github.com/repos/YunB98/dowha-plant/actions/workflows/site-rebuild.yml/dispatches"
COMMIT = "0123456789abcdef0123456789abcdef01234567"


def dispatches(result: str) -> float:
    return REGISTRY.get_sample_value("dowha_site_rebuild_dispatches_total", {"result": result}) or 0.0


@pytest.fixture(autouse=True)
def fresh_debounce() -> None:
    """앞선 관리 API 테스트가 걸어 둔 15초 타이머를 치운다"""
    with site_rebuild._lock:
        if site_rebuild._timer is not None:
            site_rebuild._timer.cancel()
        site_rebuild._timer = None
        site_rebuild._reasons.clear()


class Calls(list[dict[str, Any]]):
    """httpx.post 대신 받은 요청. status로 GitHub 응답 코드를 바꾼다."""

    status = 204


@pytest.fixture
def calls(monkeypatch: pytest.MonkeyPatch) -> Calls:
    sent = Calls()

    def fake_post(url: str, **kw: Any) -> httpx.Response:
        sent.append({"url": url, **kw})
        return httpx.Response(sent.status, text="" if sent.status == 204 else '{"message":"Bad credentials"}')

    monkeypatch.setattr(site_rebuild.httpx, "post", fake_post)
    monkeypatch.setattr(site_rebuild, "get_settings",
                        lambda: Settings(github_dispatch_token="test-token", app_commit=COMMIT))
    return sent


def test_dispatch_sends_workflow_request(calls: Calls) -> None:
    before = dispatches("success")
    assert site_rebuild.dispatch(["workshops 3 updated", "workshops 3 updated", "case 2 created"]) is True

    assert len(calls) == 1
    req = calls[0]
    assert req["url"] == URL
    assert req["headers"]["Authorization"] == "Bearer test-token"
    # 워크플로 정의는 main에서, 빌드는 지금 서버의 커밋으로. 같은 이유는 한 번만
    assert req["json"] == {"ref": "main", "inputs": {"reason": "workshops 3 updated; case 2 created", "commit": COMMIT}}
    assert dispatches("success") == before + 1


def test_no_token_records_only(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(site_rebuild, "get_settings", lambda: Settings(github_dispatch_token=""))
    monkeypatch.setattr(site_rebuild.httpx, "post", lambda *a, **k: pytest.fail("토큰 없이 요청하면 안 된다"))
    before = dispatches("disabled")
    assert site_rebuild.dispatch(["x"]) is False
    assert dispatches("disabled") == before + 1


def test_rejected_token_counts_failure(calls: Calls, caplog: pytest.LogCaptureFixture) -> None:
    calls.status = 401
    before = dispatches("failure")
    assert site_rebuild.dispatch(["x"]) is False
    assert dispatches("failure") == before + 1
    assert "test-token" not in caplog.text  # 토큰은 로그에 남기지 않는다


def test_network_error_does_not_raise(monkeypatch: pytest.MonkeyPatch) -> None:
    def boom(*a: Any, **k: Any) -> httpx.Response:
        raise httpx.ConnectTimeout("timeout")

    monkeypatch.setattr(site_rebuild.httpx, "post", boom)
    monkeypatch.setattr(site_rebuild, "get_settings", lambda: Settings(github_dispatch_token="test-token"))
    before = dispatches("failure")
    assert site_rebuild.dispatch(["x"]) is False
    assert dispatches("failure") == before + 1


def test_requests_are_debounced(calls: Calls, monkeypatch: pytest.MonkeyPatch) -> None:
    """연달아 바꾸면 한 번만 보낸다 (사진 여러 장 정렬 등)"""
    monkeypatch.setattr(site_rebuild, "DEBOUNCE_SECONDS", 0.05)
    for i in range(3):
        site_rebuild.request_rebuild(f"image {i} reordered")
    assert calls == []  # 아직 모으는 중

    deadline = time.monotonic() + 2
    while not calls and time.monotonic() < deadline:
        time.sleep(0.02)
    time.sleep(0.1)
    assert len(calls) == 1
    assert calls[0]["json"]["inputs"]["reason"] == "image 0 reordered; image 1 reordered; image 2 reordered"


def test_wait_sends_immediately(calls: Calls) -> None:
    """블로그 가져오기(CLI)는 프로세스가 곧 끝나므로 기다리지 않고 보낸다"""
    site_rebuild.request_rebuild("blog import: 2 new posts", wait=True)
    assert len(calls) == 1
