from datetime import UTC, date, datetime

from sqlalchemy import JSON, CheckConstraint, Date, DateTime, ForeignKey, Index, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


PROFILE_ID = "local"


def utc_now() -> datetime:
    return datetime.now(UTC)


class Base(DeclarativeBase):
    pass


class Timestamps:
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now
    )


class Profile(Timestamps, Base):
    __tablename__ = "profile"
    __table_args__ = (
        CheckConstraint("id = 'local'", name="ck_profile_local"),
        CheckConstraint("preferred_task_minutes BETWEEN 1 AND 1440", name="ck_profile_minutes"),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True)
    display_name: Mapped[str] = mapped_column(String)
    timezone: Mapped[str] = mapped_column(String)
    skill_level: Mapped[str] = mapped_column(Text)
    available_minutes: Mapped[dict[str, int]] = mapped_column(JSON)
    preferred_task_minutes: Mapped[int]


class Goal(Timestamps, Base):
    __tablename__ = "goals"
    __table_args__ = (
        CheckConstraint("status IN ('active', 'completed', 'archived')", name="ck_goal_status"),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True)
    title: Mapped[str] = mapped_column(String)
    description: Mapped[str] = mapped_column(Text)
    starting_level: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String)


class Task(Timestamps, Base):
    __tablename__ = "tasks"
    __table_args__ = (
        CheckConstraint("estimated_minutes > 0", name="ck_task_minutes"),
        CheckConstraint("source IN ('manual', 'ai')", name="ck_task_source"),
        CheckConstraint(
            "(status = 'open' AND completed_at IS NULL AND completed_local_date IS NULL)"
            " OR (status = 'done' AND completed_at IS NOT NULL AND completed_local_date IS NOT NULL)",
            name="ck_task_completion",
        ),
        Index("ix_tasks_scheduled_date", "scheduled_date"),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True)
    goal_id: Mapped[str] = mapped_column(ForeignKey("goals.id"), nullable=False)
    title: Mapped[str] = mapped_column(String)
    description: Mapped[str] = mapped_column(Text)
    scheduled_date: Mapped[date] = mapped_column(Date)
    estimated_minutes: Mapped[int]
    status: Mapped[str] = mapped_column(String)
    source: Mapped[str] = mapped_column(String)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    completed_local_date: Mapped[date | None] = mapped_column(Date)

    @property
    def material_id(self) -> None:
        return None
