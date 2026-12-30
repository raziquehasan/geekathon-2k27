import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight, CalendarDays, Code2, Globe, MapPin } from "lucide-react";
import { eventSlugs, events } from "@/lib/events";

const campus = "Maulana Azad College of Engineering and Technology, Gorhna, Neora, Patna";
const links = [
  ["/", "Home"],
  ["/events", "Events"],
  ["/#core-team", "Team"],
  ["/register", "Registration"],
  ["/problem-statements", "Problem Statements"],
  ["/schedule", "Schedule"],
  ["/announcements", "Announcements"],
  ["/about", "About"],
] as const;

export default function Footer({
  eventDates = "See the event schedule for dates",
}: {
  eventDates?: ReactNode;
}) {
  return (
    <footer className="site-footer" id="contact">
      <section aria-labelledby="campus-title">
        <div className="shell-width footer-map-heading">
          <h2 id="campus-title"><MapPin size={19} aria-hidden="true" /> MACET campus</h2>
          <a className="text-link" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(campus)}`}
            target="_blank" rel="noopener noreferrer">
            Open in Google Maps <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        </div>
        <div className="footer-map">
          <iframe
            title="MACET College Location"
            src="https://maps.google.com/maps?q=Maulana%20Azad%20College%20of%20Engineering%20and%20Technology%20Gorhna%20Neora%20Patna&t=&z=14&ie=UTF8&iwloc=&output=embed"
            loading="lazy"
            allowFullScreen
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      </section>
      <div className="shell-width footer-inner">
        <div className="footer-grid">
          <div className="footer-identity">
            <Link href="/" className="nav-logo">
              <span className="nav-mark"><Image src="/images/macet-logo.png" alt="" width={48} height={48} unoptimized /></span>
              <span className="nav-wordmark">GEEKATHON <b>2K27</b></span>
            </Link>
            <p>Organized by <strong>Geeky MACET</strong></p>
            <p className="footer-dates"><CalendarDays size={16} aria-hidden="true" /> {eventDates}</p>
          </div>

          <nav className="footer-nav" aria-label="Explore Geekathon">
            <h3>Explore Geekathon</h3>
            <ul>{links.map(([href, name]) => <li key={href}><Link href={href}>{name}</Link></li>)}</ul>
          </nav>

          <nav className="footer-nav" aria-label="Competitions">
            <h3>Competitions</h3>
            <ul>{eventSlugs.map((slug) => <li key={slug}><Link href={`/events/${slug}`}>{events[slug].title}</Link></li>)}</ul>
          </nav>

          <div className="footer-contact">
            <h3>Contact &amp; venue</h3>
            <address>
              Maulana Azad College of Engineering &amp; Technology (MACET)<br />
              Gorhna, Neora, Patna, Bihar – 801113
            </address>
            <a href="http://www.macet.net.in" className="text-link" target="_blank" rel="noopener noreferrer">
              <Globe size={16} aria-hidden="true" /> College website <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
        </div>
        <div className="footer-bottom">
          <p>© 2027 Geekathon 2K27. All rights reserved.</p>
          <p><Code2 size={17} aria-hidden="true" /> Created by <strong>Razique Hasan</strong> · 2026</p>
        </div>
      </div>
    </footer>
  );
}

