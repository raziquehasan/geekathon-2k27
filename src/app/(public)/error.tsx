"use client";

import Link from "next/link";
import { RotateCcw, SignalZero } from "lucide-react";

export default function PublicError({ reset }: { reset: () => void }) {
  return (
    <section className="public-issue page-gutter">
      <div className="shell-width">
        <SignalZero className="issue-icon" aria-hidden="true" />
        <h1 className="page-title">This page is temporarily unavailable.</h1>
        <p className="section-copy">Try loading the page again in a moment.</p>
        <div className="actions">
          <button className="button" onClick={reset} type="button"><RotateCcw size={17} aria-hidden="true" /> Try again</button>
          <Link className="button button-quiet" href="/">Go home</Link>
        </div>
      </div>
    </section>
  );
}
