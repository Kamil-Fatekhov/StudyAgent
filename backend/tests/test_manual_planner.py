import asyncio
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from itertools import count

import httpx
import pytest
from alembic import command
from alembic.config import Config

from app.config import BACKEND_DIR, Settings
from app.main import create_app
from app.services import planner


WEEK = "2026-12-07"
NEXT_WEEK = "2026-12-14"


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
def settings(tmp_path, monkeypatch):
    database_url = f"sqlite:///{(tmp_path / 'test.sqlite3').as_posix()}"
    monkeypatch.setenv("STUDYAGENT_DATABASE_URL", database_url)
    monkeypatch.setenv("STUDYAGENT_FRONTEND_ORIGIN", "http://127.0.0.1:5173")
    return Settings.from_environment()


@pytest.fixture
def migrated(settings):
    command.upgrade(Config(str(BACKEND_DIR / "alembic.ini")), "head")
    return settings


@asynccontextmanager
async def connect(settings):
    app = create_app(settings)
    async with app.router.lifespan_context(app):
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            yield client


async def create_goal(client, title="Изучить FastAPI"):
    response = await client.post("/api/goals", json={"title": title})
    assert response.status_code == 201
    return response.json()


def task_request(goal_id, **fields):
    return {
        "goal_id": goal_id,
        "title": "Прочитать документацию",
        "scheduled_date": WEEK,
        "estimated_minutes": 45,
        **fields,
    }


async def create_task(client, goal_id, **fields):
    response = await client.post("/api/tasks", json=task_request(goal_id, **fields))
    assert response.status_code == 201
    return response.json()


def assert_error(response, status, code):
    assert response.status_code == status
    error = response.json()["error"]
    assert error["code"] == code
    assert error["message"]
    assert isinstance(error["details"], dict)


@pytest.mark.anyio
async def test_health_checks_migrations(settings):
    async with connect(settings) as client:
        response = await client.get("/health")
        assert_error(response, 503, "DATABASE_NOT_READY")

    command.upgrade(Config(str(BACKEND_DIR / "alembic.ini")), "head")
    async with connect(settings) as client:
        response = await client.get("/health")
        assert response.status_code == 200
        assert response.json() == {"status": "ok"}

        headers = {"Access-Control-Request-Method": "PATCH"}
        response = await client.options(
            "/api/profile", headers={**headers, "Origin": settings.frontend_origin}
        )
        assert response.headers["access-control-allow-origin"] == settings.frontend_origin
        response = await client.options(
            "/api/profile", headers={**headers, "Origin": "https://example.org"}
        )
        assert "access-control-allow-origin" not in response.headers


@pytest.mark.anyio
async def test_profile_and_goals_survive_new_app(migrated):
    async with connect(migrated) as client:
        default = (await client.get("/api/profile")).json()
        assert default["timezone"] == "UTC"
        assert default["id"] == "local"
        assert len(default["available_minutes"]) == 7
        assert not any(default["available_minutes"].values())

        profile = {
            "display_name": "Алекс",
            "timezone": "Europe/Moscow",
            "skill_level": "Начальный",
            "available_minutes": {**default["available_minutes"], "monday": 120},
            "preferred_task_minutes": 35,
        }
        response = await client.patch("/api/profile", json=profile)
        assert response.status_code == 200
        assert response.json() == {"id": default["id"], **profile}

        goal = await create_goal(client)
        assert goal["status"] == "active"
        response = await client.patch(f"/api/goals/{goal['id']}", json={"status": "completed"})
        assert response.status_code == 200
        assert response.json() == {**goal, "status": "completed"}
        archived = response.json()

    async with connect(migrated) as restarted:
        assert (await restarted.get("/api/profile")).json() == {"id": default["id"], **profile}
        assert (await restarted.get("/api/goals")).json() == [archived]


@pytest.mark.anyio
async def test_week_task_crud_and_completed_timestamp_survive_new_app(migrated, monkeypatch):
    completed_at = datetime(2026, 12, 8, 12, 15, tzinfo=UTC)
    monkeypatch.setattr(planner, "utc_now", lambda: completed_at)

    async with connect(migrated) as client:
        assert (await client.patch("/api/profile", json={"timezone": "Pacific/Kiritimati"})).is_success
        first_goal = await create_goal(client)
        second_goal = await create_goal(client, "Вторая цель")
        task = await create_task(client, first_goal["id"])
        sunday = await create_task(client, second_goal["id"], scheduled_date="2026-12-13")
        before = await create_task(client, second_goal["id"], scheduled_date="2026-12-06")
        assert task["source"] == "manual"
        assert task["material_id"] is None
        assert task["completed_at"] is None
        assert (await client.get("/api/tasks", params={"week_start": WEEK})).json() == [task, sunday]
        assert (await client.get("/api/tasks", params={"week_start": "2026-11-30"})).json() == [before]

        task_path = f"/api/tasks/{task['id']}"
        edit = {
            "title": "Создать healthcheck",
            "description": "Проверить ответ API",
            "scheduled_date": NEXT_WEEK,
            "estimated_minutes": 55,
        }
        response = await client.patch(task_path, json=edit)
        assert response.status_code == 200
        assert response.json() == {**task, **edit}
        assert (await client.get("/api/tasks", params={"week_start": WEEK})).json() == [sunday]

        response = await client.patch(task_path, json={"status": "done"})
        assert response.status_code == 200
        done = response.json()
        assert done["status"] == "done"
        assert datetime.fromisoformat(done["completed_at"]) == completed_at
        assert done["completed_local_date"] == "2026-12-09"
        assert (await client.patch("/api/profile", json={"timezone": "UTC"})).is_success
        repeat = await client.patch(task_path, json={"status": "done"})
        assert repeat.json() == done

    async with connect(migrated) as restarted:
        response = await restarted.get("/api/tasks", params={"week_start": NEXT_WEEK})
        assert response.json() == [done]
        reopened = await restarted.patch(task_path, json={"status": "open"})
        assert reopened.status_code == 200
        assert reopened.json() == {
            **done,
            "status": "open",
            "completed_at": None,
            "completed_local_date": None,
        }
        response = await restarted.delete(task_path)
        assert response.status_code == 204
        assert response.content == b""
        assert (await restarted.get("/api/tasks", params={"week_start": NEXT_WEEK})).json() == []
        assert_error(await restarted.delete(task_path), 404, "TASK_NOT_FOUND")


@pytest.mark.anyio
async def test_concurrent_completions_write_the_timestamp_once(migrated, monkeypatch):
    completed_at = datetime(2026, 12, 8, tzinfo=UTC)
    completions = count()
    monkeypatch.setattr(
        planner, "utc_now", lambda: completed_at + timedelta(seconds=next(completions))
    )

    async with connect(migrated) as client:
        goal = await create_goal(client)
        task = await create_task(client, goal["id"])
        path = f"/api/tasks/{task['id']}"
        results = await asyncio.gather(
            client.patch(path, json={"status": "done"}),
            client.patch(path, json={"status": "done"}),
        )
        assert all(response.status_code == 200 for response in results)
        assert results[0].json() == results[1].json()
        assert datetime.fromisoformat(results[0].json()["completed_at"]) == completed_at
        assert next(completions) == 1


@pytest.mark.anyio
async def test_validation_and_unknown_objects_use_error_envelope(migrated):
    async with connect(migrated) as client:
        profile = (await client.get("/api/profile")).json()
        for input in (
            {"timezone": "Mars/Olympus"},
            {"available_minutes": {"monday": 10}},
            {"available_minutes": {**profile["available_minutes"], "monday": 1441}},
            {"preferred_task_minutes": 0},
            {"display_name": None},
        ):
            assert_error(await client.patch("/api/profile", json=input), 422, "VALIDATION_ERROR")
        assert (await client.get("/api/profile")).json() == profile

        assert_error(await client.post("/api/goals", json={"title": " "}), 422, "VALIDATION_ERROR")
        assert_error(await client.patch("/api/goals/missing", json={}), 404, "GOAL_NOT_FOUND")
        goal = await create_goal(client)

        assert_error(
            await client.post("/api/tasks", json=task_request("missing")), 404, "GOAL_NOT_FOUND"
        )
        assert_error(
            await client.post("/api/tasks", json=task_request(goal["id"], material_id="missing")),
            404,
            "MATERIAL_NOT_FOUND",
        )
        for fields in (
            {"estimated_minutes": 0},
            {"estimated_minutes": 1 << 63},
            {"estimated_minutes": "30"},
            {"scheduled_date": "2026-02-30"},
            {"scheduled_date": "20261207"},
            {"source": "ai"},
        ):
            response = await client.post("/api/tasks", json=task_request(goal["id"], **fields))
            assert_error(response, 422, "VALIDATION_ERROR")
        assert_error(
            await client.get("/api/tasks", params={"week_start": "2026-12-08"}),
            422,
            "INVALID_WEEK_START",
        )
        assert_error(await client.get("/api/tasks"), 422, "VALIDATION_ERROR")
        assert (await client.get("/api/tasks", params={"week_start": WEEK})).json() == []
