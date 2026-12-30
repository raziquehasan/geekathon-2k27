import Link from "next/link";
import { ArrowRight, MapPinOff } from "lucide-react";

export default function NotFound() {
  return (
    <main className="public-issue page-gutter not-found">
      <div className="shell-width">
        <MapPinOff className="issue-icon" aria-hidden="true" />
        <p className="eyebrow">404</p>
        <h1 className="page-title">Page not found</h1>
        <p className="section-copy">The page you’re looking for may have moved or been removed.</p>
        <div className="actions">
          <Link className="button" href="/">Back to home <ArrowRight size={17} aria-hidden="true" /></Link>
          <Link className="button button-quiet" href="/events">Explore events</Link>
        </div>
      </div>
    </main>
  );
}
