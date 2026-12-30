import { LoaderCircle } from "lucide-react";

export function LoadingPanel({ label = "Loading event information…" }: { label?: string }) {
  return (
    <div className="status-panel" role="status">
      <LoaderCircle className="spinner" size={19} aria-hidden="true" /> {label}
    </div>
  );
}
