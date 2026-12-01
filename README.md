# StudyAgent

StudyAgent — локальный планировщик самостоятельного обучения. В текущей версии (T01–T03) можно настроить профиль и доступные минуты, создать учебную цель и вести недельный план. Приложение предупреждает о превышении дневного лимита. Профиль, цели и задачи сохраняются в SQLite.

## Локальный запуск

Команды ниже предназначены для PowerShell и проверены на Python 3.14 и Node.js 24 с npm. Откройте два терминала в корне репозитория, где находится этот README.

### Backend

```powershell
python -m venv .venv
& .\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
& .\.venv\Scripts\python.exe -m alembic -c backend/alembic.ini upgrade head
& .\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

Миграция создаёт `data/studyagent.sqlite3`. После запуска [проверка готовности](http://127.0.0.1:8000/health) возвращает `{"status":"ok"}`. Доступна [интерактивная документация API](http://127.0.0.1:8000/docs).

Настройки по умолчанию подходят для локального запуска. Для переопределения скопируйте `.env.example` в `.env` в корне. Переменная `STUDYAGENT_DATABASE_URL` задаёт SQLite, `STUDYAGENT_FRONTEND_ORIGIN` задаёт разрешённый origin интерфейса. Запускайте Alembic и backend с одинаковой конфигурацией.

### Frontend

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev
```

Откройте [StudyAgent](http://127.0.0.1:5173). Vite проксирует запросы API в backend на `127.0.0.1:8000`.

Если backend запущен на другом порту, перед запуском Vite задайте `VITE_API_PROXY_TARGET` в окружении или в `frontend/.env`.

## Проверка вручную

1. В профиле измените имя, часовой пояс и лимит на один из дней. Сохраните изменения и обновите страницу.
2. Создайте учебную цель и перейдите к недельному плану. Добавьте задачу с этой целью и длительностью выше лимита выбранного дня. У дня должно появиться предупреждение.
3. Отредактируйте название и минуты задачи, затем перенесите её на другой день. Отметьте выполнение и проверьте, что задачу можно вернуть в работу. Снова отметьте её выполненной.
4. Остановите backend сочетанием Ctrl+C и снова запустите его командой Uvicorn из раздела выше. Обновите страницу. Профиль, цель, дата, минуты и статус задачи должны сохраниться.
5. Удалите задачу с подтверждением и обновите страницу. Задача должна исчезнуть из плана.

## Автоматические проверки

Из корня репозитория:

```powershell
& .\.venv\Scripts\python.exe -m pip install -r backend/requirements-dev.txt
& .\.venv\Scripts\python.exe -m pytest backend
```

Из каталога `frontend` после `npm.cmd ci`:

```powershell
npm.cmd run typecheck
npm.cmd run build
```

После изменения `docs/openapi.yaml` обновите TypeScript-типы командой `npm.cmd run generate:api` из каталога `frontend`.

## Структура проекта

- `backend/app/main.py` — приложение FastAPI, локальный CORS и `/health`.
- `backend/app/api` — маршруты, модели запросов и ответов Pydantic, формат ошибок.
- `backend/app/services/planner.py` — операции профиля, целей и задач. Здесь рассчитываются границы недели и локальная дата завершения.
- `backend/app/config.py`, `backend/app/db` и `backend/alembic` — настройки, сессии и модели SQLAlchemy, миграции SQLite.
- `backend/tests` — проверки API, миграций и сохранения данных.
- `frontend/src` — интерфейс React на TypeScript и HTTP-клиент.
- [Архитектура](docs/architecture.md) и [контракт OpenAPI](docs/openapi.yaml) — устройство проекта и спецификация MVP.

## Ограничения текущей версии

Приложение рассчитано на одного пользователя и локальный запуск. Реализован ручной план. AI-планирование, материалы, чат и геймификация относятся к следующим этапам. Полная спецификация OpenAPI также описывает маршруты этих этапов. Документация FastAPI показывает доступные маршруты текущей версии.
