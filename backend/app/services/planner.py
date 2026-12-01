from datetime import date, timedelta
from uuid import uuid4
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.errors import ApiError
from app.api.schemas import GoalCreate, GoalFields, NewTask, ProfileFields, TaskPatch
from app.db.models import PROFILE_ID, Goal, Profile, Task, utc_now


MAX_SQLITE_INTEGER = (1 << 63) - 1


def get_profile(session: Session) -> Profile:
    profile = session.get(Profile, PROFILE_ID)
    if profile is None:
        raise ApiError(503, "DATABASE_NOT_READY", "Примените миграции к базе данных.")
    return profile


def update_profile(session: Session, changes: ProfileFields) -> Profile:
    profile = get_profile(session)
    for field, value in changes.items():
        setattr(profile, field, value)
    return profile


def list_goals(session: Session) -> list[Goal]:
    return list(session.scalars(select(Goal).order_by(Goal.created_at, Goal.id)))


def require_goal(session: Session, goal_id: str) -> Goal:
    goal = session.get(Goal, goal_id)
    if goal is None:
        raise ApiError(404, "GOAL_NOT_FOUND", "Учебная цель не найдена.")
    return goal


def create_goal(session: Session, data: GoalCreate) -> Goal:
    goal = Goal(id=str(uuid4()), **data.model_dump())
    session.add(goal)
    return goal


def update_goal(session: Session, goal_id: str, changes: GoalFields) -> Goal:
    goal = require_goal(session, goal_id)
    for field, value in changes.items():
        setattr(goal, field, value)
    return goal


def list_tasks(session: Session, week_start: date) -> list[Task]:
    if week_start.weekday() != 0:
        raise ApiError(
            422,
            "INVALID_WEEK_START",
            "Укажите дату понедельника выбранной недели.",
            {"field": "week_start"},
        )
    week_end = week_start + timedelta(days=min((date.max - week_start).days, 6))
    return list(
        session.scalars(
            select(Task)
            .where(Task.scheduled_date.between(week_start, week_end))
            .order_by(Task.scheduled_date, Task.created_at, Task.id)
        )
    )


def require_task(session: Session, task_id: str) -> Task:
    task = session.get(Task, task_id)
    if task is None:
        raise ApiError(404, "TASK_NOT_FOUND", "Учебная задача не найдена.")
    return task


def validate_task_fields(material_id: str | None, estimated_minutes: int | None) -> None:
    if material_id is not None:
        raise ApiError(404, "MATERIAL_NOT_FOUND", "Учебный материал не найден.")
    if estimated_minutes is not None and estimated_minutes > MAX_SQLITE_INTEGER:
        raise ApiError(
            422,
            "VALIDATION_ERROR",
            "Слишком большая длительность задачи.",
            {"field": "estimated_minutes"},
        )


def create_task(session: Session, data: NewTask) -> Task:
    require_goal(session, data.goal_id)
    validate_task_fields(data.material_id, data.estimated_minutes)
    task = Task(
        id=str(uuid4()),
        **data.model_dump(exclude={"material_id"}),
        status="open",
        source="manual",
    )
    session.add(task)
    return task


def update_task(session: Session, task_id: str, changes: TaskPatch) -> Task:
    task = require_task(session, task_id)
    validate_task_fields(changes.get("material_id"), changes.get("estimated_minutes"))

    target_status = changes.get("status")
    if target_status is not None and target_status != task.status:
        if target_status == "done":
            now = utc_now()
            local_date = now.astimezone(ZoneInfo(get_profile(session).timezone)).date()
            task.completed_at = now
            task.completed_local_date = local_date
        else:
            task.completed_at = None
            task.completed_local_date = None
        task.status = target_status

    for field, value in changes.items():
        if field not in {"material_id", "status"}:
            setattr(task, field, value)
    return task


def delete_task(session: Session, task_id: str) -> None:
    session.delete(require_task(session, task_id))
