"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, errorMessage } from "../../_lib/api";
import { Can } from "../_components/Can";
import styles from "../_components/app.module.css";
import { can, useUser } from "../_components/UserContext";
import YourDay, { UPCOMING_DAYS, type DayCounts, type DayData } from "./_components/YourDay";
import NeedsAttention, { type Attention } from "./_components/NeedsAttention";
import home from "./home.module.css";

type Form = {
  id: string;
  name: string;
  description: string | null;
  _count: { fields: number; leads: number };
};

function greeting(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

// One line that says what matters today, from the follow-up counts.
function summary(c: DayCounts | null) {
  if (!c) return "Your follow-ups and leads at a glance.";
  if (!c.overdue && !c.today) return c.noFollowUp ? "Nothing due today. Some leads still need a follow-up planned." : "Nothing due today. You're all caught up.";
  const parts = [];
  if (c.overdue) parts.push(`${c.overdue} overdue`);
  if (c.today) parts.push(`${c.today} due today`);
  return `You have ${parts.join(" and ")}.`;
}

export default function HomePage() {
  const user = useUser();
  const [forms, setForms] = useState<Form[] | null>(null);
  const [day, setDay] = useState<DayData | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [attention, setAttention] = useState<Attention | null>(null);
  const [team, setTeam] = useState(false);
  const [counts, setCounts] = useState<DayCounts | null>(null);
  // Read the clock in the browser only: the server's locale and time zone would render a different date and greeting.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);

  const seesLeads = can(user, "leads.view.own") || can(user, "leads.view.all");
  const seesAll = can(user, "leads.view.all");

  // One request for the whole page: forms, follow-ups (mine or the team's), and leads needing attention.
  // People who can't see leads only get the forms list.
  function load(forTeam = team) {
    setFailed(null);
    setDay(null);
    if (!seesLeads) {
      api
        .get("/forms")
        .then((res) => setForms(res.data.forms ?? []))
        .catch(() => setForms([]));
      return;
    }
    // The window ends in the user's own time zone.
    const end = new Date();
    end.setDate(end.getDate() + UPCOMING_DAYS);
    end.setHours(23, 59, 59, 999);
    const to = end.toISOString();
    api
      .get("/home", { params: { to, team: forTeam } })
      .then((res) => {
        setForms(res.data.forms ?? []);
        setDay({ activities: res.data.activities ?? [], nextCursor: res.data.nextCursor ?? null, noFollowUp: res.data.noFollowUp ?? [], to });
        setAttention(res.data.attention ?? null);
      })
      .catch((err) => {
        setForms((prev) => prev ?? []);
        setDay({ activities: [], nextCursor: null, noFollowUp: [], to: new Date().toISOString() });
        setFailed(errorMessage(err));
      });
  }

  useEffect(() => {
    if (user) load(); // wait for the user, so we know whether they can see leads
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const totalLeads = forms?.reduce((sum, f) => sum + f._count.leads, 0) ?? 0;
  const firstName = user?.name.split(" ")[0] ?? "";

  // The numbers that drive the day; "—" until they load.
  const tiles = [
    { label: "Overdue", value: counts?.overdue, hint: "Follow-ups past their time", alert: !!counts?.overdue },
    { label: "Due today", value: counts?.today, hint: "On today's plan" },
    { label: "Need a plan", value: counts?.noFollowUp, hint: team ? "Open leads with no follow-up" : "Your leads with no follow-up" },
    { label: can(user, "leads.view.all") ? "Total leads" : "Your leads", value: forms ? totalLeads : undefined, hint: "Across every form" },
  ];

  return (
    <>
      <header className={styles.pageHead}>
        <div>
          <p className={styles.eyebrow}>{now ? now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }) : " "}</p>
          <h1 className={styles.title}>
            {now ? greeting(now.getHours()) : "Welcome"}, <em>{firstName}.</em>
          </h1>
          <p className={styles.sub}>{seesLeads ? summary(counts) : "Here are your lead forms."}</p>
        </div>
        <div className={styles.actions}>
          <Can permission="forms.create">
            <Link href="/leads/new" className={styles.btnGhost}>
              New form
            </Link>
          </Can>
        </div>
      </header>

      {seesLeads && (
        <section className={home.tiles} aria-label="Today at a glance">
          {tiles.map((t) => (
            <div key={t.label} className={home.tile} data-alert={t.alert || undefined}>
              <p className={home.tileLabel}>{t.label}</p>
              <p className={home.tileValue}>
                {t.value === undefined ? "—" : t.value}
              </p>
              <p className={home.tileHint}>{t.hint}</p>
            </div>
          ))}
        </section>
      )}

      <div className={seesLeads ? home.layout : undefined}>
        {seesLeads && (
          <div className={home.main}>
            <YourDay
              data={day}
              failed={failed}
              onRetry={() => load()}
              onCounts={setCounts}
              team={team}
              onTeamChange={
                seesAll
                  ? (t) => {
                      setTeam(t);
                      load(t);
                    }
                  : undefined
              }
            />
            {attention && <NeedsAttention attention={attention} />}
          </div>
        )}

        <aside className={home.aside} aria-labelledby="home-forms">
          <section className={styles.section}>
            <div className={styles.sectionHead}>
              <h2 id="home-forms" className={styles.sectionTitle}>
                Lead forms
              </h2>
              {forms && forms.length > 0 && (
                <Link href="/leads" className={styles.sectionLink}>
                  View all →
                </Link>
              )}
            </div>

            {forms === null ? (
              <div className={home.formList} aria-busy="true">
                <div className={styles.skeleton} style={{ width: "60%", margin: "1rem" }} />
              </div>
            ) : forms.length === 0 ? (
              <div className={styles.empty}>
                <p className={styles.emptyTitle}>No forms yet</p>
                <p className={styles.emptyText}>A form decides which details you keep for each lead: name, phone, course, budget.</p>
                <Can permission="forms.create">
                  <Link href="/leads/new" className={styles.btn}>
                    Create your first form
                  </Link>
                </Can>
              </div>
            ) : (
              <ul className={home.formList}>
                {forms.slice(0, 6).map((form) => (
                  <li key={form.id}>
                    <Link href={`/leads/${form.id}`} className={home.formRow}>
                      <span className={home.formName}>
                        {form.name}
                        {form.description && <small>{form.description}</small>}
                      </span>
                      <span className={home.formCount}>
                        {form._count.leads}
                        <small>{form._count.leads === 1 ? "lead" : "leads"}</small>
                      </span>
                      <span className={home.formArrow} aria-hidden="true">
                        ›
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
