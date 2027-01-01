import { Suspense } from "react";
import Link from "next/link";
import { FilePenLine, Users } from "lucide-react";
import { PageIntro } from "@/app/components/EventPresentation";
import { readPublicSettings, SettingsUnavailable } from "@/app/components/PublicContent";
import { LoadingPanel } from "@/app/components/PublicStates";
import RegistrationForm from "@/app/components/RegistrationForm";
import { RegistrationEditingDeadline } from "@/app/components/RegistrationEditingDeadline";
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
        <div className="unified-registration mb-4 flex flex-wrap items-center gap-3">
          <Link className="button button-quiet" href="/manage-registration">
            Manage Registration <FilePenLine size={16} aria-hidden="true" />
          </Link>
          <Link className="button button-quiet" href="/find-a-team">
            Find a Team <Users size={16} aria-hidden="true" />
          </Link>
          <p className="field-hint">Editing deadline <RegistrationEditingDeadline /></p>
        </div>
        <Suspense fallback={<><RegistrationDates settings={defaultSettings} /><LoadingPanel label="Checking registration availability…" /></>}>
          <RegistrationOptions searchParams={searchParams} />
        </Suspense>
      </section>
    </>
  );
}
