from datetime import UTC, date, datetime
from typing import Annotated, Literal, TypedDict
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    with_config,
)


def validate_timezone(value: str) -> str:
    try:
        ZoneInfo(value)
    except (ValueError, ZoneInfoNotFoundError) as exc:
        raise ValueError("Укажите часовой пояс IANA, например Europe/Moscow.") from exc
    return value


def validate_calendar_date(value: object) -> date:
    if isinstance(value, str):
        try:
            parsed = date.fromisoformat(value)
        except ValueError:
            pass
        else:
            if parsed.isoformat() == value:
                return parsed
    raise ValueError("Укажите календарную дату в формате ГГГГ-ММ-ДД.")


ResourceId = Annotated[str, StringConstraints(min_length=1)]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
Timezone = Annotated[str, AfterValidator(validate_timezone)]
CalendarDate = Annotated[date, BeforeValidator(validate_calendar_date)]
DailyMinutes = Annotated[int, Field(strict=True, ge=0, le=1440)]
PreferredMinutes = Annotated[int, Field(strict=True, ge=1, le=1440)]
TaskMinutes = Annotated[int, Field(strict=True, ge=1)]
GoalStatus = Literal["active", "completed", "archived"]
TaskStatus = Literal["open", "done"]


@with_config(ConfigDict(extra="forbid"))
class WeekdayLimits(TypedDict):
    monday: DailyMinutes
    tuesday: DailyMinutes
    wednesday: DailyMinutes
    thursday: DailyMinutes
    friday: DailyMinutes
    saturday: DailyMinutes
    sunday: DailyMinutes


@with_config(ConfigDict(extra="forbid"))
class ProfileFields(TypedDict, total=False):
    display_name: str
    timezone: Timezone
    skill_level: str
    available_minutes: WeekdayLimits
    preferred_task_minutes: PreferredMinutes


class Profile(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: ResourceId
    display_name: str
    timezone: str
    skill_level: str
    available_minutes: WeekdayLimits
    preferred_task_minutes: PreferredMinutes


@with_config(ConfigDict(extra="forbid"))
class GoalFields(TypedDict, total=False):
    title: Title
    description: str
    starting_level: str
    status: GoalStatus


class GoalCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Title
    description: str = ""
    starting_level: str = ""
    status: GoalStatus = "active"


class Goal(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: ResourceId
    title: str
    description: str
    starting_level: str
    status: GoalStatus


class NewTask(BaseModel):
    model_config = ConfigDict(extra="forbid")

    goal_id: ResourceId
    title: Title
    scheduled_date: CalendarDate
    estimated_minutes: TaskMinutes
    description: str = ""
    material_id: ResourceId | None = None


@with_config(ConfigDict(extra="forbid"))
class TaskPatch(TypedDict, total=False):
    title: Title
    description: str
    scheduled_date: CalendarDate
    estimated_minutes: TaskMinutes
    material_id: ResourceId | None
    status: TaskStatus


class Task(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: ResourceId
    goal_id: ResourceId
    title: str
    description: str
    scheduled_date: date
    estimated_minutes: TaskMinutes
    material_id: ResourceId | None
    status: TaskStatus
    source: Literal["manual", "ai"]
    completed_at: datetime | None
    completed_local_date: date | None

    @field_validator("completed_at")
    @classmethod
    def restore_utc_timezone(cls, value: datetime | None) -> datetime | None:
        # SQLite DateTime stores the UTC wall time without a timezone offset.
        return value.replace(tzinfo=UTC) if value is not None else None


class Health(BaseModel):
    status: Literal["ok"]
