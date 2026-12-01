from dataclasses import dataclass
from os import environ
from pathlib import Path

from dotenv import dotenv_values
from sqlalchemy.engine import URL, make_url


BACKEND_DIR = Path(__file__).resolve().parents[1]
PROJECT_DIR = BACKEND_DIR.parent


@dataclass(frozen=True)
class Settings:
    database_url: URL
    frontend_origin: str = "http://127.0.0.1:5173"

    @classmethod
    def from_environment(cls) -> "Settings":
        values = {**dotenv_values(PROJECT_DIR / ".env"), **environ}
        raw_url = values.get("STUDYAGENT_DATABASE_URL")
        database_url = make_url(raw_url or "sqlite:///data/studyagent.sqlite3")
        if (
            database_url.get_backend_name() != "sqlite"
            or not database_url.database
            or database_url.database == ":memory:"
        ):
            raise ValueError("STUDYAGENT_DATABASE_URL must point to a SQLite file")

        database_path = PROJECT_DIR / Path(database_url.database).expanduser()
        return cls(
            database_url=database_url.set(database=database_path.resolve().as_posix()),
            frontend_origin=values.get("STUDYAGENT_FRONTEND_ORIGIN") or cls.frontend_origin,
        )
