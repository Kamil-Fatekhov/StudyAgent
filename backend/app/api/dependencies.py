from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.orm import Session


def get_session(request: Request) -> Iterator[Session]:
    with request.app.state.session_factory() as session:
        yield session


def get_write_session(request: Request) -> Iterator[Session]:
    with request.app.state.session_factory.begin() as session:
        # Serialize read/modify/write operations, including completion and reopening.
        session.connection().exec_driver_sql("BEGIN IMMEDIATE")
        yield session


ReadSession = Annotated[Session, Depends(get_session)]
WriteSession = Annotated[Session, Depends(get_write_session, scope="function")]
