from typing import Annotated

from alembic.migration import MigrationContext
from fastapi import APIRouter, Path, Query, Request
from sqlalchemy.exc import SQLAlchemyError

from app.api import schemas
from app.api.dependencies import ReadSession, WriteSession
from app.api.errors import ERROR_RESPONSE, ApiError
from app.db import models
from app.services import planner


router = APIRouter()
ResourcePath = Annotated[str, Path(min_length=1)]


@router.get(
    "/health", operation_id="getHealth", response_model=schemas.Health, responses={503: ERROR_RESPONSE}
)
def health(request: Request) -> schemas.Health:
    try:
        with request.app.state.engine.connect() as connection:
            current_heads = set(MigrationContext.configure(connection).get_current_heads())
    except SQLAlchemyError as exc:
        raise ApiError(503, "DATABASE_NOT_READY", "База данных недоступна.") from exc
    if current_heads != request.app.state.migration_heads:
        raise ApiError(503, "DATABASE_NOT_READY", "Примените миграции к базе данных.")
    return schemas.Health(status="ok")


@router.get("/api/profile", operation_id="getProfile", response_model=schemas.Profile)
def get_profile(session: ReadSession) -> models.Profile:
    return planner.get_profile(session)


@router.patch(
    "/api/profile",
    operation_id="updateProfile",
    response_model=schemas.Profile,
    responses={422: ERROR_RESPONSE},
)
def update_profile(payload: schemas.ProfileFields, session: WriteSession) -> models.Profile:
    return planner.update_profile(session, payload)


@router.get("/api/goals", operation_id="listGoals", response_model=list[schemas.Goal])
def list_goals(session: ReadSession) -> list[models.Goal]:
    return planner.list_goals(session)


@router.post(
    "/api/goals",
    operation_id="createGoal",
    response_model=schemas.Goal,
    status_code=201,
    responses={422: ERROR_RESPONSE},
)
def create_goal(payload: schemas.GoalCreate, session: WriteSession) -> models.Goal:
    return planner.create_goal(session, payload)


@router.patch(
    "/api/goals/{id}",
    operation_id="updateGoal",
    response_model=schemas.Goal,
    responses={404: ERROR_RESPONSE, 422: ERROR_RESPONSE},
)
def update_goal(id: ResourcePath, payload: schemas.GoalFields, session: WriteSession) -> models.Goal:
    return planner.update_goal(session, id, payload)


@router.get(
    "/api/tasks",
    operation_id="listTasks",
    response_model=list[schemas.Task],
    responses={422: ERROR_RESPONSE},
)
def list_tasks(
    week_start: Annotated[schemas.CalendarDate, Query(description="Понедельник выбранной недели.")],
    session: ReadSession,
) -> list[models.Task]:
    return planner.list_tasks(session, week_start)


@router.post(
    "/api/tasks",
    operation_id="createTask",
    response_model=schemas.Task,
    status_code=201,
    responses={404: ERROR_RESPONSE, 422: ERROR_RESPONSE},
)
def create_task(payload: schemas.NewTask, session: WriteSession) -> models.Task:
    return planner.create_task(session, payload)


@router.patch(
    "/api/tasks/{id}",
    operation_id="updateTask",
    response_model=schemas.Task,
    responses={404: ERROR_RESPONSE, 422: ERROR_RESPONSE},
)
def update_task(id: ResourcePath, payload: schemas.TaskPatch, session: WriteSession) -> models.Task:
    return planner.update_task(session, id, payload)


@router.delete(
    "/api/tasks/{id}",
    operation_id="deleteTask",
    status_code=204,
    responses={404: ERROR_RESPONSE, 422: ERROR_RESPONSE},
)
def delete_task(id: ResourcePath, session: WriteSession) -> None:
    planner.delete_task(session, id)
