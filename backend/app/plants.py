"""손님용 식물 목록·상세 (ADR 0031, 기능명세 C-02~C-05).

- 사장님이 관리 화면에서 등록하고 공개한 식물만. 순서는 sort_order(작을수록 앞), 같으면 최근 등록 순
- 목록에는 대표 사진(첫 사진) 하나, 상세에는 사진 전부와 본문·관리법·안내 사항
- 관리 가이드는 공개된 것만 연결한다 (비공개 가이드로 가는 링크를 만들지 않는다)
- 인기 상품 팝업은 목록의 is_featured로 화면이 고른다 (최대 3개)
"""

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import case, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Image, Plant, PlantGuide
from app.public import ImageOut, images_by_owner

router = APIRouter(prefix="/api/v1", tags=["public"])

# 사이트 식물 필터 (프론트 lib/demo.ts PURPOSES와 같은 순서)
PURPOSES = ("개업·승진 선물", "집들이 선물", "거실·매장 인테리어", "키우기 쉬운 식물", "꽃이 피는 식물", "단체 답례품")


class PlantOut(BaseModel):
    id: int
    name: str
    summary: str
    thumbnail_url: str | None
    purposes: list[str]
    sale_status: str | None
    price: int | None
    size: str
    is_featured: bool
    updated_at: datetime


class PlantDetail(PlantOut):
    description: str
    watering: str
    light: str
    temperature: str
    care_tips: str
    notes: str
    store_url: str | None
    guide_slug: str | None
    images: list[ImageOut]


def _query():  # noqa: ANN202
    published_guide = case((PlantGuide.status == "published", PlantGuide.slug), else_=None)
    return (
        select(Plant, published_guide)
        .outerjoin(PlantGuide, Plant.plant_guide_id == PlantGuide.id)
        .where(Plant.is_published.is_(True))
    )


def _summary(p: Plant, images: list[ImageOut]) -> dict:
    return dict(
        id=p.id, name=p.name, summary=p.summary, thumbnail_url=images[0].image_url if images else None,
        purposes=p.purposes, sale_status=p.sale_status, price=p.price, size=p.size,
        is_featured=p.is_featured, updated_at=p.updated_at,
    )


@router.get("/plants")
def plants(db: Session = Depends(get_db)) -> list[PlantOut]:
    rows = db.execute(_query().order_by(Plant.sort_order, Plant.id.desc())).all()
    images = images_by_owner(db, Image.plant_id, [p.id for p, _ in rows])
    return [PlantOut(**_summary(p, images[p.id])) for p, _ in rows]


@router.get("/plants/{plant_id}")
def plant(plant_id: int, db: Session = Depends(get_db)) -> PlantDetail:
    row = db.execute(_query().where(Plant.id == plant_id)).one_or_none()
    if row is None:
        raise HTTPException(status_code=404)
    p, guide_slug = row
    images = images_by_owner(db, Image.plant_id, [p.id])[p.id]
    return PlantDetail(
        **_summary(p, images), description=p.description, watering=p.watering, light=p.light,
        temperature=p.temperature, care_tips=p.care_tips, notes=p.notes, store_url=p.store_url,
        guide_slug=guide_slug, images=images,
    )

