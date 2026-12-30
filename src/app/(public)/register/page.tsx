import { Suspense } from "react";
import type { Metadata } from "next";
import { EventGrid, PageIntro } from "@/app/components/EventPresentation";
import { readPublicSettings, SettingsUnavailable } from "@/app/components/PublicContent";
import { LoadingPanel } from "@/app/components/PublicStates";

export const metadata: Metadata = {
  title: "Register",
  description: "Check which Geekathon 2K27 competitions are accepting registrations and choose an event.",
};

async function RegistrationOptions() {
  const { settings, available } = await readPublicSettings();
  return <>{!available && <SettingsUnavailable />}<EventGrid settings={settings} /></>;
}

export default function RegisterPage() {
  return (
    <>
      <PageIntro label="Registration" title="Choose your event"
        description="No student account is required. You can register once per competition and save your registration ID from the confirmation screen." />
      <section className="shell-width page-gutter" aria-label="Registration options">
        <Suspense fallback={<LoadingPanel label="Checking registration availability…" />}><RegistrationOptions /></Suspense>
      </section>
    </>
  );
}
