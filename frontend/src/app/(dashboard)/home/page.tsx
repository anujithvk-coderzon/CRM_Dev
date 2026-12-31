"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { api, errorMessage } from "../../_lib/api";
import { Can } from "../_components/Can";
import styles from "../_components/app.module.css";
import { PROJECT_ACCESS, can, useUser } from "../_components/UserContext";
import YourDay, { UPCOMING_DAYS, type DayCounts, type DayData } from "./_components/YourDay";
import NeedsAttention, { type Attention } from "./_components/NeedsAttention";
import home from "./home.module.css";
import TaskPanel from "../projects/_components/TaskPanel";
import { taskBody, type Task } from "../projects/_components/TaskDialog";

type MyTask = Task & { project: { id: string; name: string } };
// people without lead access still get the Today list, for their tasks
const NO_LEADS: DayData = { activities: [], nextCursor: null, noFollowUp: [], to: "" };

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
  // projects and the caller's own tasks, for the Projects summary card
  const seesProjects = PROJECT_ACCESS.some((key) => can(user, key));
  const [work, setWork] = useState<{ projects: { status: string; dueDate: string | null }[]; tasks: MyTask[] } | null>(null);
  const loadWork = useCallback(() => {
    if (!seesProjects) return;
    Promise.all([api.get("/projects").then((r) => r.data.projects), api.get("/tasks/mine").then((r) => r.data.tasks, () => [])])
      .then(([projects, tasks]) => setWork({ projects, tasks }))
      .catch(() => setWork(null));
  }, [seesProjects]);
  useEffect(loadWork, [loadWork]);
  const [openTaskId, setOpenTaskId] = useState<string | null>(null); // the task shown in the side panel
  const [busyTaskId, setBusyTaskId] = useState("");
  const canProgress = can(user, "tasks.edit.own") || can(user, "tasks.edit.all") || can(user, "branches.management");
  async function finish(t: MyTask) {
    setBusyTaskId(t.id);
    try {
      await api.put(`/tasks/${t.id}`, taskBody(t, "DONE"));
      toast.success("Marked “Done”");
      loadWork();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyTaskId("");
    }
  }
  const todayStart = new Date(new Date().toDateString()).getTime();
  const dayOf = (iso: string) => new Date(new Date(iso).toDateString()).getTime();
  const late = (x: { dueDate: string | null }) => !!x.dueDate && dayOf(x.dueDate) < todayStart;
  const running = work?.projects.filter((p) => p.status === "ACTIVE") ?? [];
  const myOpen = work?.tasks.filter((t) => t.status !== "DONE") ?? [];
  // what needs doing now: overdue first (oldest first), then today's
  const dueNow = myOpen.filter((t) => !!t.dueDate && dayOf(t.dueDate) <= todayStart).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
  // one sentence for the whole day: tasks and lead follow-ups counted together
  const followUps = (counts?.overdue ?? 0) + (counts?.today ?? 0);
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const dayLine =
    dueNow.length + followUps === 0
      ? seesLeads && !counts
        ? "Your day at a glance."
        : "Nothing due today. You’re all caught up."
      : `${[dueNow.length && plural(dueNow.length, "task"), followUps && plural(followUps, "follow-up")].filter(Boolean).join(" and ")} to finish today.`;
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

  // One card per area, so every number says what it counts. "—" until the numbers load.
  const lateTasks = myOpen.filter(late).length;
  const cards = [
    seesLeads && {
      title: "Leads",
      href: "/leads",
      link: "Lead forms",
      big: counts?.today,
      bigLabel: counts?.today === 1 ? "follow-up due today" : "follow-ups due today",
      stats: [
        { label: "Overdue follow-ups", value: counts?.overdue, alert: !!counts?.overdue },
        { label: "No follow-up planned", value: counts?.noFollowUp },
        { label: seesAll ? "Total leads" : "Your leads", value: forms ? totalLeads : undefined },
      ],
    },
    seesProjects && {
      title: "Projects",
      href: "/projects/mine",
      link: "My tasks",
      big: work ? dueNow.length - lateTasks : undefined,
      bigLabel: dueNow.length - lateTasks === 1 ? "task due today" : "tasks due today",
      stats: [
        { label: "Overdue tasks", value: work ? lateTasks : undefined, alert: lateTasks > 0 },
        { label: "Your open tasks", value: work ? myOpen.length : undefined },
        { label: "Projects running", value: work ? running.length : undefined },
        { label: "Projects overdue", value: work ? running.filter(late).length : undefined, alert: running.some(late) },
      ],
    },
  ].filter((c) => !!c);

  return (
    <>
      <header className={styles.pageHead}>
        <div>
          <p className={styles.eyebrow}>{now ? now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }) : " "}</p>
          <h1 className={styles.title}>
            {now ? greeting(now.getHours()) : "Welcome"}, <em>{firstName}.</em>
          </h1>
          {/* tasks due now lead the sentence, so it never says "all caught up" above a list of work */}
          <p className={styles.sub}>{dayLine}</p>
        </div>
        <div className={styles.actions}>
          <Can permission="forms.create">
            <Link href="/leads/new" className={styles.btnGhost}>
              New form
            </Link>
          </Can>
        </div>
      </header>

      {cards.length > 0 && (
        <section className={home.summary} aria-label="At a glance">
          {cards.map((c) => (
            <article key={c.title} className={home.sum}>
              <header className={home.sumHead}>
                <h2 className={home.sumTitle}>{c.title}</h2>
                <Link href={c.href} className={styles.sectionLink}>
                  {c.link} →
                </Link>
              </header>
              <p className={home.sumBig} data-zero={c.big === 0 || undefined}>
                <strong>{c.big ?? "—"}</strong> {c.bigLabel}
              </p>
              <dl className={home.stats}>
                {c.stats.map((st) => (
                  <div key={st.label} data-alert={st.alert || undefined} data-zero={st.value === 0 || undefined}>
                    <dt>{st.label}</dt>
                    <dd>{st.value ?? "—"}</dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
        </section>
      )}
      <TaskPanel taskId={openTaskId} onClose={() => setOpenTaskId(null)} onChanged={loadWork} />

      <div className={home.layout}>
        <div className={home.main}>
          {(seesLeads || seesProjects) && (
            <>
            {/* one list for the day: lead follow-ups and my project tasks, each row tagged */}
            <YourDay
              tasks={dueNow}
              canFinishTasks={canProgress}
              busyTaskId={busyTaskId}
              onTaskDone={(id) => finish(dueNow.find((t) => t.id === id)!)}
              onTaskOpen={setOpenTaskId}
              data={seesLeads ? day : NO_LEADS}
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
            </>
          )}
        </div>

        <aside className={home.aside}>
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
