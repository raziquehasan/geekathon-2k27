import { Suspense } from "react";
import type { Metadata } from "next";
import { PageIntro } from "@/app/components/EventPresentation";
import { readPublicSettings, SettingsUnavailable } from "@/app/components/PublicContent";
import { LoadingPanel } from "@/app/components/PublicStates";
import RegistrationForm from "@/app/components/RegistrationForm";
import { eventSlugs } from "@/lib/events";

export const metadata: Metadata = {
  title: "Register",
  description: "Register for one or more Geekathon 2K27 competitions using a single form.",
};

async function RegistrationOptions({ searchParams }: Pick<PageProps<"/register">, "searchParams">) {
  const [{ settings, available }, { event }] = await Promise.all([readPublicSettings(), searchParams]);
  const preselected = eventSlugs.find((slug) => slug === event);
  const openEvents = available ? eventSlugs.filter((slug) => settings.events[slug].registrationOpen) : [];
  return (
    <>
      {!available && <SettingsUnavailable />}
      <div className="registration-panel unified-registration">
        <RegistrationForm key={preselected ?? "register"} available={openEvents} preselected={preselected} />
      </div>
    </>
  );
}

export default function RegisterPage({ searchParams }: PageProps<"/register">) {
  return (
    <>
      <PageIntro label="Geekathon 2K27" title="Competition registration"
        description="Choose your competitions and enter your student details once. You'll receive a registration ID for each competition." />
      <section className="shell-width page-gutter" aria-label="Competition registration form">
        <Suspense fallback={<LoadingPanel label="Checking registration availability…" />}><RegistrationOptions searchParams={searchParams} /></Suspense>
      </section>
    </>
  );
}
