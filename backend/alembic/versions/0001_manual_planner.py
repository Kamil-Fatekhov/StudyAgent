"""Create the profile, goals, and tasks for the manual planner."""

import json
from datetime import UTC, datetime

import sqlalchemy as sa
from alembic import op


revision = "0001_manual_planner"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    profile = op.create_table(
        "profile",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("display_name", sa.String(), nullable=False),
        sa.Column("timezone", sa.String(), nullable=False),
        sa.Column("skill_level", sa.Text(), nullable=False),
        sa.Column("available_minutes", sa.JSON(), nullable=False),
        sa.Column("preferred_task_minutes", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("id = 'local'", name="ck_profile_local"),
        sa.CheckConstraint(
            "preferred_task_minutes BETWEEN 1 AND 1440", name="ck_profile_minutes"
        ),
    )
    weekdays = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")
    now = datetime.now(UTC)
    op.execute(
        profile.insert().values(
            id="local",
            display_name="",
            timezone="UTC",
            skill_level="",
            available_minutes=op.inline_literal(
                json.dumps(dict.fromkeys(weekdays, 0)), type_=sa.Text()
            ),
            preferred_task_minutes=30,
            created_at=now,
            updated_at=now,
        )
    )
    op.create_table(
        "goals",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("title", sa.String(), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("starting_level", sa.Text(), nullable=False),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("status IN ('active', 'completed', 'archived')", name="ck_goal_status"),
    )
    op.create_table(
        "tasks",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("goal_id", sa.String(), sa.ForeignKey("goals.id"), nullable=False),
        sa.Column("title", sa.String(), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("scheduled_date", sa.Date(), nullable=False),
        sa.Column("estimated_minutes", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("source", sa.String(), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True)),
        sa.Column("completed_local_date", sa.Date()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("estimated_minutes > 0", name="ck_task_minutes"),
        sa.CheckConstraint("source IN ('manual', 'ai')", name="ck_task_source"),
        sa.CheckConstraint(
            "(status = 'open' AND completed_at IS NULL AND completed_local_date IS NULL)"
            " OR (status = 'done' AND completed_at IS NOT NULL AND completed_local_date IS NOT NULL)",
            name="ck_task_completion",
        ),
    )
    op.create_index("ix_tasks_scheduled_date", "tasks", ["scheduled_date"])


def downgrade() -> None:
    op.drop_index("ix_tasks_scheduled_date", table_name="tasks")
    op.drop_table("tasks")
    op.drop_table("goals")
    op.drop_table("profile")
