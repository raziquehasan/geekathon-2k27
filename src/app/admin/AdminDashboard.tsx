"use client";

import Image from "next/image";
import {
  Activity, Bell, Braces, ClipboardCheck, ClipboardList, FileText, LayoutDashboard,
  LogOut, Menu, MicVocal, Settings, UserRound, Users, UsersRound, X, UserSearch,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { events } from "@/lib/events";
import {
  adminRequest, errorMessage, formatTimestamp, useAdminData, type Stats,
} from "./admin-data";
import { DataState } from "./AdminUi";
import { Registrations, Teams } from "./RegistrationManagement";
import { ContentManagement, SettingsManagement } from "./EventManagement";
import { CoreTeamManagement } from "./CoreTeamManagement";
import { ChangeRequests, StudentRecords } from "./StudentManagement";
import { AwaitingTeam, OrganizerNotifications, TeamApplications, TeamRecruitment } from "./RecruitmentManagement";
import { participationStatus } from "./StudentEditor";
import styles from "./admin.module.css";

const navigation = [
  { id: "overview", title: "Overview", icon: LayoutDashboard },
  { id: "registrations", title: "All Registrations", icon: ClipboardList },
  { id: "students", title: "Student records", icon: UserRound },
  { id: "requests", title: "Change requests", icon: ClipboardCheck },
  { id: "recruitment", title: "Team recruitment", icon: UsersRound },
  { id: "applications", title: "Team applications", icon: ClipboardCheck },
  { id: "awaiting", title: "Awaiting team", icon: UserSearch },
  { id: "notifications", title: "Notifications", icon: Bell },
  { id: "agentic", title: `${events["agentic-ai"].title} participants`, icon: Activity },
  { id: "teams", title: `${events["agentic-ai"].title} teams`, icon: UsersRound },
  { id: "dsa", title: `${events["dsa-challenge"].title} participants`, icon: Braces },
  { id: "english", title: `${events["english-speaking"].title} participants`, icon: MicVocal },
  { id: "problems", title: "Problem Statements", icon: FileText },
  { id: "announcements", title: "Announcements", icon: Bell },
  { id: "core-team", title: "Core Team", icon: Users },
  { id: "settings", title: "Event Settings", icon: Settings },
] as const;

type Section = (typeof navigation)[number]["id"];

const metrics = [
  { key: "uniqueParticipants", label: "Unique active participants", icon: Users },
  { key: "totalRegistrations", label: "Active event registrations", icon: ClipboardList },
  { key: "withdrawnRegistrations", label: "Withdrawn registrations", icon: ClipboardCheck },
  { key: "totalTeams", label: `${events["agentic-ai"].title} active teams`, icon: UsersRound },
  { key: "cancelledTeams", label: `${events["agentic-ai"].title} closed teams`, icon: UsersRound },
  { key: "agenticParticipants", label: `${events["agentic-ai"].title} active registrations`, icon: Activity },
  { key: "dsaRegistrations", label: `${events["dsa-challenge"].title} active registrations`, icon: Braces },
  { key: "englishRegistrations", label: `${events["english-speaking"].title} active registrations`, icon: MicVocal },
  { key: "awaitingTeam", label: "Awaiting-team students", icon: UserSearch },
  { key: "recruitingTeams", label: "Recruiting teams", icon: UsersRound },
  { key: "pausedRecruitmentTeams", label: "Paused recruitment teams", icon: UsersRound },
  { key: "fullTeams", label: "Full teams", icon: UsersRound },
  { key: "pendingApplications", label: "Pending team applications", icon: ClipboardCheck },
] as const;

function Overview({ onInspect, onAll }: { onInspect: (id: string) => void; onAll: () => void }) {
  const stats = useAdminData<Stats>("stats");
  if (!stats.data) return <DataState {...stats} />;
  const data = stats.data;

  return (
    <div className={styles.stack}>
      <section className={styles.metrics} aria-label="Registration totals">
        {metrics.map(({ key, label, icon: Icon }) => (
          <article className={styles.metric} key={key}>
            <Icon size={19} aria-hidden="true" />
            <p>{label}</p>
            <strong>{data[key].toLocaleString("en-IN")}</strong>
          </article>
        ))}
      </section>
      <section className={styles.panel} aria-labelledby="recent-title">
        <div className={styles.panelHeading}>
          <h2 id="recent-title">Recent registrations</h2>
          <button type="button" className={styles.secondary} onClick={onAll}>All registrations</button>
        </div>
        {data.recent.length ? (
          <div className={styles.tableScroll} role="region" aria-label="Recent registration table" tabIndex={0}>
            <table className={styles.table}>
              <thead><tr><th scope="col">Participant</th><th scope="col">Competition</th><th scope="col">Status</th><th scope="col">Course</th><th scope="col">Registered (IST)</th><th scope="col">Registration ID</th></tr></thead>
              <tbody>
                {data.recent.map((registration) => (
                  <tr key={registration._id}>
                    <td><strong>{registration.student?.fullName || "Participant unavailable"}</strong></td>
                    <td>{events[registration.event === "dsa" ? "dsa-challenge" : registration.event].title}</td>
                    <td>{participationStatus(registration.status)}</td>
                    <td>{registration.student?.course || "Not recorded"}</td>
                    <td>{formatTimestamp(registration.createdAt)}</td>
                    <td><button type="button" className={styles.codeAction} onClick={() => onInspect(registration.registrationId)}>{registration.registrationId}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className={styles.empty}>New registrations will appear here as students sign up.</p>}
      </section>
    </div>
  );
}

export default function AdminDashboard() {
  const router = useRouter();
  const [view, setView] = useState<{ section: Section; parameter: string }>({ section: "overview", parameter: "" });
  const [expanded, setExpanded] = useState(false);
  const [notice, setNotice] = useState("");
  const [sessionError, setSessionError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const active = navigation.find(({ id }) => id === view.section) ?? navigation[0];

  function navigate(section: Section, parameter = "") {
    setView({ section, parameter });
    setExpanded(false);
    setNotice("");
    requestAnimationFrame(() => heading.current?.focus());
  }

  async function logout() {
    setSigningOut(true);
    setSessionError("");
    try {
      await adminRequest("logout", { method: "POST" });
      router.refresh();
    } catch (reason) {
      setSessionError(errorMessage(reason));
      setSigningOut(false);
    }
  }

  return (
    <div className={styles.dashboard}>
      <aside className={styles.sidebar} data-expanded={expanded}>
        <div className={styles.sidebarTop}>
          <div className={styles.brand}>
            <Image className={styles.brandMark} src="/images/macet-logo.png" alt="MACET" width={38} height={38} />
            <div><strong>GEEKATHON <span>2K27</span></strong><small>Organizer dashboard</small></div>
          </div>
          <button
            type="button"
            className={`${styles.iconButton} ${styles.menuToggle}`}
            aria-label={expanded ? "Close dashboard menu" : "Open dashboard menu"}
            aria-expanded={expanded}
            aria-controls="admin-navigation"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
        <nav className={styles.nav} id="admin-navigation" aria-label="Dashboard sections">
          {navigation.map(({ id, title, icon: Icon }) => (
            <button type="button" key={id} aria-current={active.id === id ? "page" : undefined} onClick={() => navigate(id)}>
              <Icon size={18} aria-hidden="true" /><span>{title}</span>
            </button>
          ))}
          <button type="button" className={styles.logout} onClick={logout} disabled={signingOut}>
            <LogOut size={18} aria-hidden="true" /><span>{signingOut ? "Signing out…" : "Logout"}</span>
          </button>
        </nav>
      </aside>

      <main className={styles.workspace} aria-labelledby="admin-section-title">
        <header className={styles.workspaceHeader}>
          <h1 id="admin-section-title" ref={heading} tabIndex={-1}>{active.title}</h1>
        </header>
        {sessionError && <p className={styles.errorText} role="alert">{sessionError}</p>}
        <div className={styles.notice} role="status" hidden={!notice}>{notice}</div>
        {view.section === "overview" && (
          <Overview onInspect={(id) => navigate("registrations", id)} onAll={() => navigate("registrations")} />
        )}
        {view.section === "students" && <StudentRecords key={view.parameter} initialStudentId={view.parameter} notify={setNotice} />}
        {view.section === "requests" && <ChangeRequests notify={setNotice} />}
        {view.section === "recruitment" && <TeamRecruitment notify={setNotice} />}
        {view.section === "applications" && (
          <TeamApplications notify={setNotice} onManageStudent={(studentId) => navigate("students", studentId)} />
        )}
        {view.section === "awaiting" && <AwaitingTeam onManageStudent={(studentId) => navigate("students", studentId)} />}
        {view.section === "notifications" && <OrganizerNotifications notify={setNotice} />}
        {(view.section === "registrations" || view.section === "agentic" || view.section === "dsa" || view.section === "english") && (
          <Registrations
            key={`${view.section}-${view.parameter}`}
            initialSearch={view.parameter}
            fixedEvent={view.section === "agentic" ? "agentic-ai" : view.section === "dsa" ? "dsa-challenge" : view.section === "english" ? "english-speaking" : undefined}
            notify={setNotice}
            onManage={(studentId) => navigate("students", studentId)}
          />
        )}
        {view.section === "teams" && <Teams onInspect={(studentId) => navigate("students", studentId)} />}
        {view.section === "problems" && <ContentManagement key="problems" resource="problems" notify={setNotice} />}
        {view.section === "announcements" && <ContentManagement key="announcements" resource="announcements" notify={setNotice} />}
        {view.section === "core-team" && <CoreTeamManagement notify={setNotice} />}
        {view.section === "settings" && <SettingsManagement notify={setNotice} />}
      </main>
    </div>
  );
}
