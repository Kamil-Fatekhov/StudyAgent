import { Check, Save } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { api, errorMessage } from "../api/client";
import type { Profile } from "../api/client";
import { weekdays } from "../calendar";
import { ErrorNotice } from "../components/Feedback";

const suggestedZones = [
  "Europe/Moscow",
  "Europe/Kaliningrad",
  "Europe/Samara",
  "Asia/Yekaterinburg",
  "Asia/Novosibirsk",
  "Asia/Vladivostok",
  "Europe/London",
  "America/New_York",
  "UTC",
];

export function ProfilePage({ profile, onSaved }: { profile: Profile; onSaved: (profile: Profile) => void }) {
  const [timezone, setTimezone] = useState(profile.timezone);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const systemZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const limits = { ...profile.available_minutes };
    for (const { key } of weekdays) limits[key] = Number(data.get(key));

    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const updated = await api.updateProfile({
        display_name: String(data.get("name")).trim(),
        skill_level: String(data.get("level")).trim(),
        timezone: timezone.trim(),
        preferred_task_minutes: Number(data.get("duration")),
        available_minutes: limits,
      });
      onSaved(updated);
      setTimezone(updated.timezone);
      setSaved(true);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Профиль</h1>
          <p>Задайте часовой пояс и время, которое готовы выделить на учёбу.</p>
        </div>
      </header>
      <form className="form profile-form" onSubmit={(event) => void saveProfile(event)} onChange={() => setSaved(false)}>
        <section className="form-panel" aria-labelledby="profile-personal">
          <h2 id="profile-personal">Личные настройки</h2>
          <div className="form-row">
            <label className="field">
              Имя
              <input name="name" autoComplete="nickname" defaultValue={profile.display_name} />
            </label>
            <label className="field">
              Уровень подготовки
              <input name="level" defaultValue={profile.skill_level} />
            </label>
          </div>
          <div className="form-row">
            <label className="field">
              Часовой пояс
              <input name="timezone" list="zones" value={timezone} onChange={(event) => setTimezone(event.target.value)} required />
              <datalist id="zones">
                {[...new Set([profile.timezone, systemZone, ...suggestedZones])].map((zone) => <option key={zone} value={zone} />)}
              </datalist>
            </label>
            <label className="field">
              Предпочитаемое время задачи, мин
              <input name="duration" type="number" min={1} max={1440} step={1} defaultValue={profile.preferred_task_minutes} required />
            </label>
          </div>
          <button className="text-button system-zone" type="button" onClick={() => {
            setTimezone(systemZone);
            setSaved(false);
          }}>
            Использовать часовой пояс устройства
          </button>
        </section>
        <section className="form-panel" aria-labelledby="profile-limits">
          <h2 id="profile-limits">Дневные лимиты</h2>
          <p>Укажите, сколько минут можно запланировать на каждый день недели.</p>
          <div className="limit-grid">
            {weekdays.map(({ key, name }) => (
              <label className="field" key={key}>
                {name}
                <input name={key} type="number" min={0} max={1440} step={1} defaultValue={profile.available_minutes[key]} required />
              </label>
            ))}
          </div>
        </section>
        {error && <ErrorNotice message={error} />}
        <div className="profile-actions">
          <button className="button primary" type="submit" disabled={busy}>
            <Save size={18} aria-hidden="true" /> {busy ? "Сохраняем…" : "Сохранить профиль"}
          </button>
          {saved && <p className="saved-status" role="status"><Check size={18} aria-hidden="true" /> Профиль сохранён</p>}
        </div>
      </form>
    </>
  );
}
