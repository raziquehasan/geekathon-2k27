import { Suspense } from "react";
import localFont from "next/font/local";
import { Toaster } from "sonner";
import Footer from "@/app/components/Footer";
import Navbar from "@/app/components/Navbar";
import { readPublicSettings } from "@/app/components/PublicContent";
import { formatEventDates } from "@/lib/event-dates";
import { defaultSettings } from "@/lib/events";

const orbitron = localFont({
  src: "../fonts/orbitron-latin.woff2",
  variable: "--font-orbitron",
  display: "swap",
  weight: "400 900",
});

async function FooterDates() {
  const { settings } = await readPublicSettings();
  return formatEventDates(settings.eventDates);
}

export default function PublicLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className={`public-shell ${orbitron.variable}`}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Suspense fallback={<div className="nav-reserve" aria-hidden="true" />}>
        <Navbar />
      </Suspense>
      <main id="main-content">{children}</main>
      <Footer eventDates={<Suspense fallback={formatEventDates(defaultSettings.eventDates)}><FooterDates /></Suspense>} />
      <Toaster theme="dark" position="bottom-right" />
    </div>
  );
}
