"""식물 상품 (ADR 0031): 관리 화면에서 등록·작성·사진, 손님용 목록·상세, 공통 안내·팝업 문구."""
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.main import app
from app.models import PlantGuide
from app.storage import get_storage
from tests.fake_storage import FakeStorage
from tests.test_admin_content import A, attach, rebuilds

P = "/api/v1/plants"


@pytest.fixture
def storage(admin_client: TestClient) -> Iterator[FakeStorage]:
    fake = FakeStorage()
    app.dependency_overrides[get_storage] = lambda: fake
    yield fake
    app.dependency_overrides.pop(get_storage, None)


def plant(c: TestClient, **kw: object) -> dict:
    body = {"name": "무늬 홍콩야자", "summary": "자연스럽게 뻗은 가지", "price": 65000, "size": "약 55cm",
            "watering": "겉흙이 마르면 듬뿍 주세요.", "notes": "사진과 동일한 식물 배송입니다.\n화분 받침 미포함입니다.", **kw}
    res = c.post(f"{A}/plants", json=body)
    assert res.status_code == 201, res.text
    return res.json()


def test_new_plant_is_hidden_until_published(admin_client: TestClient, client: TestClient) -> None:
    created = plant(admin_client)
    assert created["is_published"] is False  # 사진을 다 올린 뒤 공개한다
    assert client.get(P).json() == []
    assert client.get(f"{P}/{created['id']}").status_code == 404

    before = rebuilds()
    admin_client.patch(f"{A}/plants/{created['id']}", json={"is_published": True})
    assert rebuilds() == before + 1  # 공개되면 사이트를 다시 만든다
    assert [p["name"] for p in client.get(P).json()] == ["무늬 홍콩야자"]


def test_detail_has_body_care_notes_and_photos(admin_client: TestClient, client: TestClient, storage: FakeStorage) -> None:
    created = plant(admin_client, is_published=True, store_url="https://smartstore.naver.com/dowha_plantshop/products/1")
    pid = created["id"]
    assert attach(admin_client, storage, "plants", pid, alt="창가의 홍콩야자").status_code == 201
    assert attach(admin_client, storage, "plants", pid).status_code == 201

    listed = client.get(P).json()[0]
    detail = client.get(f"{P}/{pid}").json()
    assert listed["thumbnail_url"] == detail["images"][0]["image_url"]  # 목록은 첫 사진
    assert len(detail["images"]) == 2 and detail["images"][0]["alt_text"] == "창가의 홍콩야자"
    assert detail["watering"] == "겉흙이 마르면 듬뿍 주세요."
    assert detail["notes"].splitlines() == ["사진과 동일한 식물 배송입니다.", "화분 받침 미포함입니다."]
    assert detail["store_url"].startswith("https://smartstore.naver.com/")
    assert "description" not in listed  # 목록은 가볍게


def test_delete_plant_removes_photos(admin_client: TestClient, client: TestClient, storage: FakeStorage) -> None:
    pid = plant(admin_client, is_published=True)["id"]
    attach(admin_client, storage, "plants", pid)
    assert admin_client.delete(f"{A}/plants/{pid}").status_code == 204
    assert client.get(P).json() == []
    assert not [k for (bucket, k) in storage.objects if k.startswith(f"images/plants/{pid}/")]


@pytest.mark.parametrize(("field", "value"), [
    ("purposes", ["없는 필터"]),
    ("store_url", "https://evil.example.com/item"),
    ("sale_status", "pending"),
    ("price", -1),
])
def test_rejects_bad_values(admin_client: TestClient, field: str, value: object) -> None:
    res = admin_client.post(f"{A}/plants", json={"name": "x", field: value})
    assert res.status_code == 422


def test_purposes_are_deduplicated_in_filter_order(admin_client: TestClient) -> None:
    created = plant(admin_client, purposes=["집들이 선물", "개업·승진 선물", "집들이 선물"])
    assert created["purposes"] == ["개업·승진 선물", "집들이 선물"]


def test_clearing_optional_fields(admin_client: TestClient) -> None:
    pid = plant(admin_client, sale_status="available")["id"]
    res = admin_client.patch(f"{A}/plants/{pid}", json={"price": None, "sale_status": None})
    assert res.status_code == 200 and res.json()["price"] is None and res.json()["sale_status"] is None
    assert admin_client.patch(f"{A}/plants/{pid}", json={"name": None}).status_code == 422  # 이름은 비울 수 없다


def test_guide_link_only_when_published(admin_client: TestClient, client: TestClient, db: Session) -> None:
    guide = PlantGuide(slug="schefflera", name="홍콩야자", status="draft")
    db.add(guide)
    db.flush()
    pid = plant(admin_client, is_published=True, plant_guide_id=guide.id)["id"]
    assert client.get(f"{P}/{pid}").json()["guide_slug"] is None  # 비공개 가이드로 가는 링크는 만들지 않는다
    guide.status = "published"
    db.flush()
    assert client.get(f"{P}/{pid}").json()["guide_slug"] == "schefflera"
    assert admin_client.post(f"{A}/plants", json={"name": "x", "plant_guide_id": 999999}).status_code == 422


def test_order_and_featured(admin_client: TestClient, client: TestClient) -> None:
    plant(admin_client, name="뒤", sort_order=5, is_published=True)
    plant(admin_client, name="앞", sort_order=1, is_published=True, is_featured=True)
    rows = client.get(P).json()
    assert [r["name"] for r in rows] == ["앞", "뒤"]
    assert [r["name"] for r in rows if r["is_featured"]] == ["앞"]  # 인기 상품 팝업


def test_notices_and_popup_settings(admin_client: TestClient, client: TestClient) -> None:
    before = rebuilds()
    res = admin_client.patch(f"{A}/settings", json={
        "notice.order": "식물은 생장 과정에 따라 사진과 조금씩 다를 수 있습니다.",
        "notice.shipping": "배송비는 4,000원입니다.\n전주 전 지역 무료 차량 배송",
        "popup.title": "지금 이 순간 가장 핫한 상품!",
    })
    assert res.status_code == 200
    assert rebuilds() == before + 1  # 가게 정보도 손님 화면에 보이므로 다시 만든다
    store = client.get("/api/v1/store").json()
    assert store["notice"]["shipping"].splitlines()[1] == "전주 전 지역 무료 차량 배송"
    assert store["popup"] == {"title": "지금 이 순간 가장 핫한 상품!", "subtitle": None}
    assert admin_client.patch(f"{A}/settings", json={"popup.title": "x" * 61}).status_code == 422


def test_purchase_options_setting(admin_client: TestClient, client: TestClient) -> None:
    # 마이그레이션 0006이 처음 값을 넣는다
    assert client.get("/api/v1/store").json()["notice"]["options"] == "리본, 메시지 카드"
    assert admin_client.patch(f"{A}/settings", json={"notice.options": "리본, 메시지 카드, 포장"}).status_code == 200
    assert client.get("/api/v1/store").json()["notice"]["options"] == "리본, 메시지 카드, 포장"
    # 비우면 손님 화면에서 숨는다 (null)
    assert admin_client.patch(f"{A}/settings", json={"notice.options": None}).status_code == 200
    assert client.get("/api/v1/store").json()["notice"]["options"] is None
    assert admin_client.patch(f"{A}/settings", json={"notice.options": "x" * 201}).status_code == 422
