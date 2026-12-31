import { Suspense } from "react";
import { PageIntro } from "@/app/components/EventPresentation";
import { readPublicSettings, SettingsUnavailable } from "@/app/components/PublicContent";
import { LoadingPanel } from "@/app/components/PublicStates";
import RegistrationForm from "@/app/components/RegistrationForm";
import { eventDateParts, formatEventDates, formatEventTime } from "@/lib/event-dates";
import { eventMetadata } from "@/lib/event-metadata";
import { competitionNames, defaultSettings, eventSlugs, type SiteSettings } from "@/lib/events";

export const generateMetadata = eventMetadata("Register", `Use one Geekathon 2K27 form to enter ${competitionNames}`, "/register");

function RegistrationDates({ settings }: { settings: SiteSettings }) {
  const [date, time] = settings.registrationDeadline.split("T");
  return (
    <div className="section-copy">
      <p><strong>{formatEventDates(settings.eventDates)}</strong> · {settings.venue}</p>
      {date && time && <p>Registration deadline <time dateTime={`${date}T${time}+05:30`}>{eventDateParts(date).short}, {formatEventTime(time)} IST</time></p>}
    </div>
  );
}

async function RegistrationOptions({ searchParams }: Pick<PageProps<"/register">, "searchParams">) {
  const [{ settings, available }, { event }] = await Promise.all([readPublicSettings(), searchParams]);
  const preselected = eventSlugs.find((slug) => slug === event);
  const openEvents = available ? eventSlugs.filter((slug) => settings.events[slug].registrationOpen) : [];
  return (
    <>
      <RegistrationDates settings={settings} />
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
        <Suspense fallback={<><RegistrationDates settings={defaultSettings} /><LoadingPanel label="Checking registration availability…" /></>}>
          <RegistrationOptions searchParams={searchParams} />
        </Suspense>
      </section>
    </>
  );
}
