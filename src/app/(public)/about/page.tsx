import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ExternalLink, MapPin } from "lucide-react";
import { PageIntro } from "@/app/components/EventPresentation";

export const metadata: Metadata = {
  title: "About",
  description: "Learn about Geekathon 2K27, its organizer Geeky MACET, and the host college in Patna.",
};

export default function AboutPage() {
  return (
    <>
      <PageIntro label="Organized by Geeky MACET" title="About Geekathon 2K27"
        description="A college event for students to build, solve, and speak at Maulana Azad College of Engineering & Technology in Patna." />
      <div className="shell-width page-gutter about-layout">
        <div className="about-copy">
          <section>
            <h2>What you’ll do</h2>
            <p>The Agentic AI Project Showcase focuses on building and demonstrating a working prototype. The DSA Coding Challenge tests how students reason through programming problems. The English Speaking Competition focuses on clarity, confidence, and presentation.</p>
          </section>
          <section>
            <h2>Meet Geeky MACET</h2>
            <p>Geeky MACET organizes Geekathon 2K27 to give students a place to apply classroom learning, collaborate with peers, and present their work.</p>
          </section>
          <Link href="/events" className="button">Explore the events <ArrowRight size={17} /></Link>
        </div>
        <aside className="college-panel">
          <Image src="/images/macet-logo.png" alt="MACET logo" width={70} height={70} unoptimized />
          <p className="eyebrow">Host institution</p>
          <h2>Maulana Azad College of Engineering &amp; Technology</h2>
          <p><MapPin size={17} aria-hidden="true" />Gorhna, Neora, Patna, Bihar – 801113</p>
          <a className="text-link" href="http://www.macet.net.in" target="_blank" rel="noopener noreferrer">College website <ExternalLink size={16} /></a>
        </aside>
      </div>
    </>
  );
}
