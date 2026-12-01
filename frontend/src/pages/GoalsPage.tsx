import { Pencil, Plus, Target } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { api, errorMessage } from "../api/client";
import type { Goal } from "../api/client";
import { Dialog } from "../components/Dialog";
import { ErrorNotice } from "../components/Feedback";

const statusLabels: Record<Goal["status"], string> = {
  active: "Активна",
  completed: "Достигнута",
  archived: "В архиве",
};

export function GoalsPage({ goals, onSaved }: { goals: Goal[]; onSaved: (goal: Goal) => void }) {
  const [editing, setEditing] = useState<Goal | "new">();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  function openEditor(goal: Goal | "new") {
    setError("");
    setStatus("");
    setEditing(goal);
  }

  async function saveGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || busy) return;
    const data = new FormData(event.currentTarget);
    const fields = {
      title: String(data.get("title")).trim(),
      description: String(data.get("description")).trim(),
      starting_level: String(data.get("level")).trim(),
    };
    if (!fields.title) {
      setError("Введите название цели.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const goal = editing === "new"
        ? await api.createGoal(fields)
        : await api.updateGoal(editing.id, { ...fields, status: data.get("status") as Goal["status"] });
      onSaved(goal);
      setEditing(undefined);
      setStatus(editing === "new" ? "Цель создана." : "Цель сохранена.");
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  const goalBeingEdited = editing === "new" ? undefined : editing;

  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Учебные цели</h1>
          <p>Определите, чему хотите научиться. У каждой задачи будет своя цель.</p>
        </div>
        <button className="button primary" type="button" onClick={() => openEditor("new")}>
          <Plus size={19} aria-hidden="true" /> Добавить цель
        </button>
      </header>
      <p className="sr-only" role="status">{status}</p>
      {goals.length === 0 ? (
        <section className="empty-panel">
          <span className="empty-icon"><Target size={26} aria-hidden="true" /></span>
          <h2>Пока нет целей</h2>
          <p>Например, «Освоить основы Python». После создания цели можно добавить задачи в недельный план.</p>
        </section>
      ) : (
        <div className="goals-grid">
          {goals.map((goal) => (
            <article className="goal-card" key={goal.id}>
              <div className="goal-meta">
                <span className="goal-status" data-status={goal.status}>{statusLabels[goal.status]}</span>
                <button
                  className="icon-button"
                  type="button"
                  aria-label={`Редактировать цель «${goal.title}»`}
                  onClick={() => openEditor(goal)}
                >
                  <Pencil size={18} aria-hidden="true" />
                </button>
              </div>
              <h2>{goal.title}</h2>
              {goal.description && <p>{goal.description}</p>}
              {goal.starting_level && <p className="goal-level"><strong>Исходный уровень</strong> {goal.starting_level}</p>}
            </article>
          ))}
        </div>
      )}
      {editing && (
        <Dialog title={goalBeingEdited ? "Редактировать цель" : "Новая цель"} busy={busy} onClose={() => setEditing(undefined)}>
          <form className="form" onSubmit={(event) => void saveGoal(event)}>
            <label className="field">
              Название цели
              <input name="title" defaultValue={goalBeingEdited?.title} required autoFocus />
            </label>
            <label className="field">
              Описание цели
              <textarea name="description" defaultValue={goalBeingEdited?.description} rows={3} />
            </label>
            <label className="field">
              Исходный уровень
              <input name="level" defaultValue={goalBeingEdited?.starting_level} />
            </label>
            {goalBeingEdited && (
              <label className="field">
                Статус цели
                <select name="status" defaultValue={goalBeingEdited.status}>
                  {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
            )}
            {error && <ErrorNotice message={error} />}
            <div className="form-actions">
              <button className="button secondary" type="button" disabled={busy} onClick={() => setEditing(undefined)}>Отмена</button>
              <button className="button primary" type="submit" disabled={busy}>
                {busy ? "Сохраняем…" : goalBeingEdited ? "Сохранить цель" : "Создать цель"}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
