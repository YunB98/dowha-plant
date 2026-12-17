"""seed purchase options setting

식물 상세 정보 표의 "추가 옵션" (사장님 요청 2026-12-17: 리본, 메시지 카드).
설정 키 notice.options의 처음 값을 넣는다. 관리 화면(가게 정보 → 구매 옵션)에서 바꾸거나 비울 수 있다.
이미 값이 있으면 건드리지 않는다.

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-17
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB, insert

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

settings = sa.table(
    "settings",
    sa.column("key", sa.String),
    sa.column("value", JSONB),
    sa.column("description", sa.String),
)

KEY = "notice.options"


def upgrade() -> None:
    op.execute(
        insert(settings)
        .values(key=KEY, value="리본, 메시지 카드", description="구매할 때 고를 수 있는 추가 옵션 (쉼표로 나눔)")
        .on_conflict_do_nothing(index_elements=["key"])
    )


def downgrade() -> None:
    op.execute(settings.delete().where(settings.c.key == KEY))
