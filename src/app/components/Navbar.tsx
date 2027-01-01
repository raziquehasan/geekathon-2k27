"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, Menu, X } from "lucide-react";

const links = [
  ["/", "Home"],
  ["/events", "Events"],
  ["/find-a-team", "Find a Team"],
  ["/#core-team", "Team"],
  ["/#prizes", "Rewards"],
  ["/problem-statements", "Problem Statements"],
  ["/schedule", "Schedule"],
  ["/#faq", "FAQ"],
  ["#contact", "Contact"],
] as const;

export default function Navbar() {
  const pathname = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [section, setSection] = useState("");
  const menuToggle = useRef<HTMLButtonElement>(null);
  const opened = openOn === pathname;
  const home = pathname === "/";

  useEffect(() => {
    let frame = 0;
    const observed = home ? ["contact", "core-team", "faq", "prizes", "events"] : ["contact"];
    const sections = observed.flatMap((id) => {
      const element = document.getElementById(id);
      return element ? [[id, element] as const] : [];
    });

    function update() {
      const pastTop = window.scrollY > 16;
      setScrolled(pastTop);
      const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 8;
      if (pastTop && atBottom && sections[0]?.[0] === "contact") {
        setSection("contact");
        return;
      }
      const threshold = Math.min(170, window.innerHeight * 0.25);
      const active = sections.find(([, element]) => element.getBoundingClientRect().top <= threshold);
      setSection(active?.[0] ?? "");
    }

    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    }

    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [home, pathname]);

  function activeLink(href: (typeof links)[number][0]) {
    if (section === "contact") return href === "#contact";
    if (home && section) return section === "events" ? href === "/events" : href === `/#${section}`;
    return href === pathname || (href !== "/" && pathname.startsWith(`${href}/`));
  }

  const close = () => setOpenOn(null);
  const eventsLink = home ? "#events" : "/events";

  return (
    <header
      className="site-header"
      data-home={home}
      data-filled={!home || scrolled || opened}
      onKeyDown={(event) => {
        if (event.key === "Escape" && opened) {
          close();
          menuToggle.current?.focus();
        }
      }}
    >
      <div className="nav-inner">
        <Link href="/" className="nav-logo" onClick={close}>
          <span className="nav-mark"><Image src="/images/macet-logo.png" alt="" width={40} height={40} unoptimized /></span>
          <span className="nav-wordmark">GEEKATHON <b>2K27</b></span>
        </Link>
        <nav id="site-navigation" className="site-nav" data-open={opened} aria-label="Main navigation">
          {links.map(([href, name]) => {
            const active = activeLink(href);
            const target = href === "/events" && home ? "#events" : href;
            return (
              <Link key={href} href={target} className={active ? "active" : undefined}
                aria-current={active ? target.includes("#") ? "location" : "page" : undefined} onClick={close}>
                {name}
              </Link>
            );
          })}
          <div className="nav-mobile-actions">
            <Link className="button button-quiet" href={eventsLink} onClick={close}>Explore Events <ArrowRight size={15} /></Link>
            <Link className="button" href="/register" onClick={close}>Register Now <ArrowUpRight size={16} /></Link>
          </div>
        </nav>
        <div className="nav-desktop-actions">
          <Link className="button button-quiet" href={eventsLink}>Explore Events</Link>
          <Link className="button" href="/register">Register Now <ArrowUpRight size={15} /></Link>
        </div>
        <button ref={menuToggle} className="menu-toggle" type="button" aria-label={opened ? "Close menu" : "Open menu"}
          aria-expanded={opened} aria-controls="site-navigation" onClick={() => setOpenOn(opened ? null : pathname)}>
          {opened ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
        </button>
      </div>
    </header>
  );
}
