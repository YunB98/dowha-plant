"""plants managed in admin, drop blog posts

식물을 블로그 RSS 대신 관리 화면에서 직접 등록·작성한다 (ADR 0031, ADR 0027 대체).
- plants 테이블을 새로 만들고, 사진(images)이 식물에도 달리게 한다 (주인 5개 중 정확히 하나)
- blog_posts는 지운다. 사장님 결정으로 기존 글은 옮기지 않고 새로 시작한다 (원문은 블로그에 그대로 있다)
  블로그 대표 사진 사본(media 버킷 images/blog/)은 DB에서 참조가 사라질 뿐, 파일은 남는다

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-02 10:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = '0005'
down_revision: Union[str, Sequence[str], None] = '0004'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('plants',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('name', sa.String(length=100), nullable=False),
    sa.Column('summary', sa.String(length=300), server_default='', nullable=False),
    sa.Column('description', sa.Text(), server_default='', nullable=False),
    sa.Column('watering', sa.Text(), server_default='', nullable=False),
    sa.Column('light', sa.Text(), server_default='', nullable=False),
    sa.Column('temperature', sa.Text(), server_default='', nullable=False),
    sa.Column('care_tips', sa.Text(), server_default='', nullable=False),
    sa.Column('notes', sa.Text(), server_default='', nullable=False),
    sa.Column('sale_status', sa.String(length=20), nullable=True),
    sa.Column('price', sa.Integer(), nullable=True),
    sa.Column('size', sa.String(length=50), server_default='', nullable=False),
    sa.Column('purposes', postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False),
    sa.Column('store_url', sa.String(length=500), nullable=True),
    sa.Column('plant_guide_id', sa.Integer(), nullable=True),
    sa.Column('is_featured', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('is_published', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('sort_order', sa.Integer(), server_default='0', nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("sale_status IN ('available', 'reserved', 'sold')", name=op.f('ck_plants_sale_status')),
    sa.CheckConstraint('price IS NULL OR price >= 0', name=op.f('ck_plants_price_non_negative')),
    sa.ForeignKeyConstraint(['plant_guide_id'], ['plant_guides.id'], name=op.f('fk_plants_plant_guide_id_plant_guides'), ondelete='SET NULL'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_plants'))
    )
    op.create_index('ix_plants_published_sort', 'plants', ['is_published', 'sort_order'], unique=False)

    op.add_column('images', sa.Column('plant_id', sa.Integer(), nullable=True))
    op.create_foreign_key(op.f('fk_images_plant_id_plants'), 'images', 'plants', ['plant_id'], ['id'], ondelete='CASCADE')
    op.create_index('ix_images_plant_sort', 'images', ['plant_id', 'sort_order'], unique=False)
    op.drop_constraint(op.f('ck_images_exactly_one_owner'), 'images', type_='check')
    op.create_check_constraint(op.f('ck_images_exactly_one_owner'), 'images',
                               'num_nonnulls(workshop_id, case_id, showcase_item_id, plant_guide_id, plant_id) = 1')

    op.drop_index('ix_blog_posts_kind_published_at', table_name='blog_posts')
    op.drop_table('blog_posts')


def downgrade() -> None:
    # blog_posts는 빈 테이블로 되돌린다 (지운 글은 되살리지 않는다)
    op.create_table('blog_posts',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('guid', sa.String(length=300), nullable=False),
    sa.Column('title', sa.String(length=300), nullable=False),
    sa.Column('display_name', sa.String(length=100), nullable=True),
    sa.Column('excerpt', sa.Text(), server_default='', nullable=False),
    sa.Column('kind', sa.String(length=20), server_default='other', nullable=False),
    sa.Column('tags', postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False),
    sa.Column('purposes', postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False),
    sa.Column('thumbnail_s3_key', sa.String(length=300), nullable=True),
    sa.Column('published_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('is_hidden', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('sale_status', sa.String(length=20), nullable=True),
    sa.Column('price', sa.Integer(), nullable=True),
    sa.Column('size', sa.String(length=50), server_default='', nullable=False),
    sa.Column('plant_guide_id', sa.Integer(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("kind IN ('plant', 'class', 'outreach', 'gift', 'other')", name=op.f('ck_blog_posts_kind')),
    sa.CheckConstraint("sale_status IN ('available', 'reserved', 'sold')", name=op.f('ck_blog_posts_sale_status')),
    sa.CheckConstraint('price IS NULL OR price >= 0', name=op.f('ck_blog_posts_price_non_negative')),
    sa.ForeignKeyConstraint(['plant_guide_id'], ['plant_guides.id'], name=op.f('fk_blog_posts_plant_guide_id_plant_guides'), ondelete='SET NULL'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_blog_posts')),
    sa.UniqueConstraint('guid', name=op.f('uq_blog_posts_guid'))
    )
    op.create_index('ix_blog_posts_kind_published_at', 'blog_posts', ['kind', sa.literal_column('published_at DESC')], unique=False)

    # 식물 사진을 먼저 지워야 CHECK를 예전(주인 4개)으로 되돌릴 수 있다
    op.execute('DELETE FROM images WHERE plant_id IS NOT NULL')
    op.drop_constraint(op.f('ck_images_exactly_one_owner'), 'images', type_='check')
    op.create_check_constraint(op.f('ck_images_exactly_one_owner'), 'images',
                               'num_nonnulls(workshop_id, case_id, showcase_item_id, plant_guide_id) = 1')
    op.drop_index('ix_images_plant_sort', table_name='images')
    op.drop_constraint(op.f('fk_images_plant_id_plants'), 'images', type_='foreignkey')
    op.drop_column('images', 'plant_id')
    op.drop_index('ix_plants_published_sort', table_name='plants')
    op.drop_table('plants')
