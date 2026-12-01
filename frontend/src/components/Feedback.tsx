import { AlertCircle, LoaderCircle } from "lucide-react";

export function ErrorNotice({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="error-notice" role="alert">
      <AlertCircle size={19} aria-hidden="true" />
      <span>{message}</span>
      {onRetry && (
        <button className="text-button" type="button" onClick={onRetry}>
          Повторить
        </button>
      )}
    </div>
  );
}

export function Loading({ text = "Загрузка…" }: { text?: string }) {
  return (
    <div className="loading-state" role="status">
      <LoaderCircle size={21} aria-hidden="true" />
      {text}
    </div>
  );
}
