import type { components, operations } from "./schema";

export type Profile = components["schemas"]["Profile"];
export type ProfileFields = components["schemas"]["ProfileFields"];
export type Goal = components["schemas"]["Goal"];
export type GoalFields = components["schemas"]["GoalFields"];
export type Task = components["schemas"]["Task"];
export type NewTask = components["schemas"]["NewTask"];
export type TaskPatch = components["schemas"]["TaskPatch"];
type GoalRequest = operations["createGoal"]["requestBody"]["content"]["application/json"] &
  Required<Pick<GoalFields, "title">>;
type ErrorResponse = components["schemas"]["ErrorEnvelope"];

async function request<Result>(path: string, options?: RequestInit): Promise<Result> {
  let response: Response;
  try {
    response = await fetch(path, options);
  } catch (error) {
    if (options?.signal?.aborted) throw error;
    throw new Error("Не удалось связаться с сервером. Проверьте, запущен ли backend.");
  }

  if (!response.ok) {
    const body: ErrorResponse | undefined = await response.json().catch(() => undefined);
    throw new Error(body?.error?.message ?? "Сервер не смог выполнить запрос. Попробуйте ещё раз.");
  }

  return response.status === 204 ? (undefined as Result) : response.json();
}

function json(method: "POST" | "PATCH", data: object): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  };
}

export const api = {
  profile: (signal: AbortSignal) => request<Profile>("/api/profile", { signal }),
  updateProfile: (data: ProfileFields) => request<Profile>("/api/profile", json("PATCH", data)),
  goals: (signal: AbortSignal) => request<Goal[]>("/api/goals", { signal }),
  createGoal: (data: GoalRequest) => request<Goal>("/api/goals", json("POST", data)),
  updateGoal: (id: string, data: GoalFields) =>
    request<Goal>(`/api/goals/${encodeURIComponent(id)}`, json("PATCH", data)),
  tasks: (weekStart: string, signal: AbortSignal) =>
    request<Task[]>(`/api/tasks?week_start=${encodeURIComponent(weekStart)}`, { signal }),
  createTask: (data: NewTask) => request<Task>("/api/tasks", json("POST", data)),
  updateTask: (id: string, data: TaskPatch) =>
    request<Task>(`/api/tasks/${encodeURIComponent(id)}`, json("PATCH", data)),
  deleteTask: (id: string) =>
    request<void>(`/api/tasks/${encodeURIComponent(id)}`, { method: "DELETE" }),
};

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Произошла ошибка. Попробуйте ещё раз.";
}
