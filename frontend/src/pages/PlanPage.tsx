import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ListTodo,
  Pencil,
  Plus,
  RotateCcw,
  TriangleAlert,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api, errorMessage } from "../api/client";
import type { Goal, Profile, Task } from "../api/client";
import { addDays, duration, shortDate, todayInZone, weekRange, weekStart, weekdays } from "../calendar";
import { Dialog } from "../components/Dialog";
import { ErrorNotice, Loading } from "../components/Feedback";

type TaskDialog = { mode: "create"; date: string } | { mode: "edit" | "delete"; task: Task };
type WeekResult = { key: string; tasks: Task[]; error?: string };

export function PlanPage({ profile, goals }: { profile: Profile; goals: Goal[] }) {
  const { date: today, usedUtcFallback } = todayInZone(profile.timezone);
  const currentMonday = weekStart(today);
  const [monday, setMonday] = useState(currentMonday);
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<WeekResult>();
  const [dialog, setDialog] = useState<TaskDialog>();
  const [busy, setBusy] = useState(false);
  const [pageError, setPageError] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [actionStatus, setActionStatus] = useState("");
  const requestKey = `${monday}/${reload}`;

  useEffect(() => {
    const controller = new AbortController();
    void api.tasks(monday, controller.signal).then(
      (tasks) => {
        if (!controller.signal.aborted) setResult({ key: requestKey, tasks });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setResult({ key: requestKey, tasks: [], error: errorMessage(error) });
        }
      },
    );
    return () => controller.abort();
  }, [monday, requestKey]);

  const activeWeek = result?.key === requestKey ? result : undefined;
  const tasks = activeWeek?.tasks ?? [];
  const doneCount = tasks.filter(({ status }) => status === "done").length;
  const plannedMinutes = tasks.reduce((total, item) => total + item.estimated_minutes, 0);
  const goalNames = new Map(goals.map(({ id, title }) => [id, title]));
  const defaultTaskDate = currentMonday === monday ? today : monday;
  const hasGoals = goals.length > 0;

  function refresh() {
    setReload((value) => value + 1);
  }

  function changeWeek(next: string) {
    setPageError("");
    setMonday(next);
  }

  function openDialog(next: TaskDialog) {
    setDialogError("");
    setDialog(next);
  }

  async function saveTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dialog || dialog.mode === "delete" || busy) return;
    const data = new FormData(event.currentTarget);
    const taskFields = {
      title: String(data.get("title")).trim(),
      description: String(data.get("description")).trim(),
      scheduled_date: String(data.get("date")),
      estimated_minutes: Number(data.get("minutes")),
    };
    if (!taskFields.title) {
      setDialogError("Введите название задачи.");
      return;
    }
    if (!Number.isSafeInteger(taskFields.estimated_minutes) || taskFields.estimated_minutes < 1) {
      setDialogError("Укажите положительное целое количество минут.");
      return;
    }
    setBusy(true);
    setDialogError("");
    setActionStatus("");
    try {
      const saved = dialog.mode === "create"
        ? await api.createTask({ ...taskFields, goal_id: String(data.get("goal")) })
        : await api.updateTask(dialog.task.id, taskFields);
      setDialog(undefined);
      changeWeek(weekStart(saved.scheduled_date));
      refresh();
      setActionStatus(dialog.mode === "create" ? "Задача добавлена." : "Задача сохранена.");
    } catch (error) {
      setDialogError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function toggleStatus(task: Task) {
    if (busy) return;
    setBusy(true);
    setPageError("");
    setActionStatus("");
    try {
      const saved = await api.updateTask(task.id, { status: task.status === "done" ? "open" : "done" });
      refresh();
      setActionStatus(saved.status === "done" ? "Задача выполнена." : "Задача возвращена в план.");
    } catch (error) {
      setPageError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function deleteTask() {
    if (!dialog || dialog.mode !== "delete" || busy) return;
    setBusy(true);
    setDialogError("");
    setActionStatus("");
    try {
      await api.deleteTask(dialog.task.id);
      refresh();
      setDialog(undefined);
      setActionStatus("Задача удалена.");
    } catch (error) {
      setDialogError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="page-heading">
        <div>
          <h1>План на неделю</h1>
          <p>Распределите учебные задачи по дням и следите за нагрузкой.</p>
        </div>
        <button
          className="button primary"
          type="button"
          disabled={busy || !hasGoals}
          onClick={() => openDialog({ mode: "create", date: defaultTaskDate })}
        >
          <Plus size={19} aria-hidden="true" /> Добавить задачу
        </button>
      </header>

      <section className="week-toolbar" aria-label="Навигация по неделям">
        <div className="week-period">
          <CalendarDays size={22} aria-hidden="true" />
          <h2 aria-live="polite">{weekRange(monday)}</h2>
        </div>
        <div className="period-actions">
          <button
            className="icon-button"
            type="button"
            aria-label="Предыдущая неделя"
            onClick={() => changeWeek(addDays(monday, -7))}
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <button className="button secondary week-jump" type="button" onClick={() => changeWeek(currentMonday)}>
            Эта неделя
          </button>
          <button
            className="icon-button"
            type="button"
            aria-label="Следующая неделя"
            onClick={() => changeWeek(addDays(monday, 7))}
          >
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </div>
      </section>

      {usedUtcFallback && (
        <p className="timezone-notice">Браузер не поддерживает часовой пояс профиля. Текущий день в календаре определяется по UTC.</p>
      )}
      {!hasGoals && (
        <aside className="empty-banner">
          <div>
            <h2>Начните с учебной цели</h2>
            <p>Каждая задача относится к цели. Создайте первую, чтобы добавить задачу в план.</p>
          </div>
          <a className="button secondary" href="#goals">Перейти к целям</a>
        </aside>
      )}

      <p className="sr-only" role="status">{actionStatus}</p>
      {pageError && <ErrorNotice message={pageError} />}
      {!activeWeek ? (
        <Loading text="Загружаем неделю…" />
      ) : activeWeek.error ? (
        <ErrorNotice message={activeWeek.error} onRetry={refresh} />
      ) : (
        <>
          <div className="weekly-summary" aria-label="Итоги недели">
            <SummaryStat icon={<ListTodo size={20} aria-hidden="true" />} label="Всего задач" value={String(tasks.length)} />
            <SummaryStat icon={<Check size={20} aria-hidden="true" />} label="Выполнено" value={String(doneCount)} />
            <SummaryStat icon={<Clock3 size={20} aria-hidden="true" />} label="Запланировано" value={duration(plannedMinutes)} />
          </div>
          <div className="calendar">
            {weekdays.map(({ key, name }, index) => {
              const date = addDays(monday, index);
              const dayTasks = tasks.filter(({ scheduled_date }) => scheduled_date === date);
              const planned = dayTasks.reduce((total, item) => total + item.estimated_minutes, 0);
              const limit = profile.available_minutes[key];
              const progressMax = limit || 1;
              return (
                <section
                  className="day"
                  data-today={date === today || undefined}
                  key={date}
                  aria-labelledby={`day-${date}`}
                >
                  <header className="day-heading">
                    <div className="day-name" id={`day-${date}`}>{name}</div>
                    <div className="day-date">
                      <time dateTime={date}>{shortDate(date)}</time>
                      {date === today && (
                        <>
                          <span className="today-dot" aria-hidden="true" />
                          <span className="sr-only">Сегодня</span>
                        </>
                      )}
                    </div>
                    <div className="day-budget" data-over={planned > limit || undefined}>
                      <span aria-label={`Запланировано ${planned} из ${limit} минут`}>{planned} / {limit} мин</span>
                      <progress max={progressMax} value={Math.min(planned, progressMax)} aria-label={`Нагрузка на ${name.toLowerCase()}`} />
                      {planned > limit && (
                        <span className="overload"><TriangleAlert size={14} aria-hidden="true" /> Лимит превышен</span>
                      )}
                    </div>
                  </header>
                  <div className="day-content">
                    {dayTasks.length === 0 ? (
                      <p className="day-empty">Нет задач</p>
                    ) : (
                      dayTasks.map((task) => (
                        <article className="task-card" data-done={task.status === "done" || undefined} key={task.id}>
                          <p className="task-goal">{goalNames.get(task.goal_id)}</p>
                          <h3>{task.title}</h3>
                          {task.description && <p className="task-description">{task.description}</p>}
                          <div className="task-duration"><Clock3 size={14} aria-hidden="true" /> {duration(task.estimated_minutes)}</div>
                          {task.status === "done" && <div className="done-label">Выполнено</div>}
                          <div className="task-actions">
                            <button
                              className="icon-button task-toggle"
                              type="button"
                              disabled={busy}
                              title={task.status === "done" ? "Вернуть в план" : "Завершить задачу"}
                              aria-label={task.status === "done" ? `Вернуть в план «${task.title}»` : `Завершить задачу «${task.title}»`}
                              onClick={() => void toggleStatus(task)}
                            >
                              {task.status === "done" ? <RotateCcw size={16} aria-hidden="true" /> : <Check size={17} aria-hidden="true" />}
                            </button>
                            <button
                              className="icon-button"
                              type="button"
                              disabled={busy}
                              title="Редактировать"
                              aria-label={`Редактировать задачу «${task.title}»`}
                              onClick={() => openDialog({ mode: "edit", task })}
                            >
                              <Pencil size={15} aria-hidden="true" />
                            </button>
                            <button
                              className="icon-button task-delete"
                              type="button"
                              disabled={busy}
                              title="Удалить"
                              aria-label={`Удалить задачу «${task.title}»`}
                              onClick={() => openDialog({ mode: "delete", task })}
                            >
                              <Trash2 size={15} aria-hidden="true" />
                            </button>
                          </div>
                        </article>
                      ))
                    )}
                    {hasGoals && (
                      <button
                        className="day-add"
                        type="button"
                        disabled={busy}
                        aria-label={`Добавить задачу на ${shortDate(date)}`}
                        onClick={() => openDialog({ mode: "create", date })}
                      >
                        <Plus size={17} aria-hidden="true" /> Добавить
                      </button>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}

      {dialog?.mode === "delete" ? (
        <Dialog title="Удалить задачу?" busy={busy} onClose={() => setDialog(undefined)}>
          <p className="dialog-description">«{dialog.task.title}» будет удалена из плана.</p>
          {dialogError && <ErrorNotice message={dialogError} />}
          <div className="form-actions">
            <button className="button secondary" type="button" disabled={busy} autoFocus onClick={() => setDialog(undefined)}>Отмена</button>
            <button className="button danger" type="button" disabled={busy} onClick={() => void deleteTask()}>
              {busy ? "Удаляем…" : "Удалить"}
            </button>
          </div>
        </Dialog>
      ) : dialog && (
        <Dialog title={dialog.mode === "create" ? "Новая задача" : "Редактировать задачу"} busy={busy} onClose={() => setDialog(undefined)}>
          <form className="form" onSubmit={(event) => void saveTask(event)}>
            {dialog.mode === "create" && (
              <label className="field">
                Учебная цель
                <select name="goal" defaultValue={goals.find(({ status }) => status === "active")?.id ?? goals[0]?.id} required>
                  {goals.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
                </select>
              </label>
            )}
            <label className="field">
              Название задачи
              <input name="title" defaultValue={dialog.mode === "edit" ? dialog.task.title : ""} required autoFocus />
            </label>
            <label className="field">
              Описание задачи
              <textarea name="description" defaultValue={dialog.mode === "edit" ? dialog.task.description : ""} rows={3} />
            </label>
            <div className="form-row">
              <label className="field">
                Дата
                <input type="date" name="date" defaultValue={dialog.mode === "create" ? dialog.date : dialog.task.scheduled_date} required />
              </label>
              <label className="field">
                Время, мин
                <input type="number" name="minutes" min={1} step={1} defaultValue={dialog.mode === "edit" ? dialog.task.estimated_minutes : profile.preferred_task_minutes} required />
              </label>
            </div>
            {dialogError && <ErrorNotice message={dialogError} />}
            <div className="form-actions">
              <button className="button secondary" type="button" disabled={busy} onClick={() => setDialog(undefined)}>Отмена</button>
              <button className="button primary" type="submit" disabled={busy}>
                {busy ? "Сохраняем…" : dialog.mode === "create" ? "Создать задачу" : "Сохранить задачу"}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}

function SummaryStat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="summary-stat">
      <span className="stat-icon">{icon}</span>
      <div>
        <p>{label}</p>
        <strong>{value}</strong>
      </div>
    </div>
  );
}
