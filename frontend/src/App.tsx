import { BookOpen, CalendarDays, Target, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { api, errorMessage } from "./api/client";
import type { Goal, Profile } from "./api/client";
import { ErrorNotice, Loading } from "./components/Feedback";
import { GoalsPage } from "./pages/GoalsPage";
import { PlanPage } from "./pages/PlanPage";
import { ProfilePage } from "./pages/ProfilePage";

const navigation = [
  { page: "plan", label: "План недели", icon: CalendarDays },
  { page: "goals", label: "Учебные цели", icon: Target },
  { page: "profile", label: "Профиль", icon: UserRound },
] as const;
type Page = (typeof navigation)[number]["page"];

function pageFromHash(): Page {
  const page = window.location.hash.slice(1);
  return navigation.find((item) => item.page === page)?.page ?? "plan";
}

export function App() {
  const [page, setPage] = useState(pageFromHash);
  const [profile, setProfile] = useState<Profile>();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    const updatePage = () => setPage(pageFromHash());
    window.addEventListener("hashchange", updatePage);
    return () => window.removeEventListener("hashchange", updatePage);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([api.profile(controller.signal), api.goals(controller.signal)])
      .then(([savedProfile, savedGoals]) => {
        if (controller.signal.aborted) return;
        setProfile(savedProfile);
        setGoals(savedGoals);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setLoadError(errorMessage(error));
      });
    return () => controller.abort();
  }, [loadAttempt]);

  function refresh() {
    setLoadError("");
    setLoadAttempt((previous) => previous + 1);
  }

  function storeGoal(goal: Goal) {
    setGoals((previous) => {
      if (previous.some(({ id }) => id === goal.id)) {
        return previous.map((item) => item.id === goal.id ? goal : item);
      }
      return [...previous, goal];
    });
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content" onClick={(event) => {
        event.preventDefault();
        document.getElementById("main-content")?.focus();
      }}>Перейти к содержимому</a>
      <aside className="sidebar">
        <a className="brand" href="#plan" aria-label="StudyAgent, план недели">
          <span className="brand-icon"><BookOpen size={20} aria-hidden="true" /></span>
          <span>StudyAgent</span>
        </a>
        <nav className="navigation" aria-label="Разделы">
          {navigation.map(({ page: destination, label, icon: Icon }) => (
            <a
              key={destination}
              className="nav-item"
              href={`#${destination}`}
              aria-current={page === destination ? "page" : undefined}
            >
              <Icon size={19} aria-hidden="true" />
              <span>{label}</span>
            </a>
          ))}
        </nav>
        <a className="sidebar-profile" href="#profile">
          <span className="profile-avatar" aria-hidden="true">
            {profile?.display_name ? profile.display_name.trim().slice(0, 1).toUpperCase() : <UserRound size={17} />}
          </span>
          <span className="profile-caption">{profile?.display_name || "Мой профиль"}</span>
        </a>
      </aside>
      <main id="main-content" className="workspace" tabIndex={-1}>
        {loadError ? (
          <>
            <h1>Учебное пространство</h1>
            <ErrorNotice message={loadError} onRetry={refresh} />
          </>
        ) : !profile ? (
          <Loading text="Загружаем учебное пространство…" />
        ) : page === "profile" ? (
          <ProfilePage profile={profile} onSaved={setProfile} />
        ) : page === "goals" ? (
          <GoalsPage goals={goals} onSaved={storeGoal} />
        ) : (
          <PlanPage profile={profile} goals={goals} />
        )}
      </main>
    </div>
  );
}
