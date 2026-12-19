import type { ReactNode } from "react";
import { CircleAlert, CircleCheck, X } from "lucide-react";

type NoticeProps = {
  label: string;
  title?: string;
  children: ReactNode;
  icon?: ReactNode;
  error?: boolean;
  dismiss?: () => void;
  dismissLabel?: string;
};

export function Notice({ label, title, children, icon, error = false, dismiss, dismissLabel }: NoticeProps) {
  return (
    <div className="bmg-notice" data-error={error}>
      <div className="bmg-notice-art" aria-hidden="true">
        {icon ?? (error ? <CircleAlert size={24} /> : <CircleCheck size={24} />)}
      </div>
      <div role={error ? "alert" : "status"}>
        <div className="bmg-station">{label}</div>
        {title && <strong>{title}</strong>}
        <div className="bmg-notice-copy">{children}</div>
      </div>
      {dismiss && (
        <button type="button" aria-label={dismissLabel ?? `Dismiss ${label}`} onClick={dismiss}>
          <X size={17} />
        </button>
      )}
    </div>
  );
}
