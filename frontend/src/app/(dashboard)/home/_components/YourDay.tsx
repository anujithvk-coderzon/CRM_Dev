"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { api, errorMessage } from "../../../_lib/api";
import app from "../../_components/app.module.css";
import { can, useUser } from "../../_components/UserContext";
import { when, type Activity } from "../../leads/_components/FollowUp";
import styles from "./yourDay.module.css";

// The follow-up part of GET /home (the page loads it and passes it in).
// Only what's shown: the lead's stored name and its form's name.
type Person = { id: string; name: string };
type LeadRef = { id: string; formId: string; name: string; assignedTo: Person | null; form: { name: string } };
export type MyActivity = Activity & { assignedTo: Person; lead: LeadRef };
export type LeadSummary = LeadRef;

export const UPCOMING_DAYS = 7;
// a lead's "task" follow-up is called a to-do here, so it isn't confused with a project task
const TYPE_LABEL: Record<Activity["type"], string> = { CALL: "Call", MEETING: "Meeting", TASK: "To-do" };

const openHref = (lead: LeadRef) => `/leads/${lead.formId}?lead=${lead.id}`;

// "What do I do today?": overdue, today, the next few days, and my leads nobody has planned a follow-up for.
export type DayCounts = { overdue: number; today: number; noFollowUp: number };

// What the page loaded: the first page of follow-ups, where the next page starts, and the window end.
export type DayData = { activities: MyActivity[]; nextCursor: string | null; noFollowUp: LeadRef[]; to: string };

type Props = {
  data: DayData | null; // null while loading
  failed: string | null; // the server's reason, shown so it can be fixed
  onRetry: () => void;
  onCounts?: (counts: DayCounts | null) => void;
  team: boolean; // showing everyone's follow-ups (only for people who see all leads)
  onTeamChange?: (team: boolean) => void; // given = show the Mine / Team switch
  // my project tasks due today or earlier: they share the list, each row tagged "Task"
  tasks?: DayTask[];
  canFinishTasks?: boolean;
  busyTaskId?: string;
  onTaskDone?: (id: string) => void;
  onTaskOpen?: (id: string) => void;
};
export type DayTask = { id: string; title: string; dueDate: string | null; priority: string; project: { id: string; name: string } };

export default function YourDay({ data, failed, onRetry, onCounts, team, onTeamChange, tasks = [], canFinishTasks, busyTaskId, onTaskDone, onTaskOpen }: Props) {
  const me = useUser();
  // Same rule as the backend: edit all leads, or it's your own follow-up.
  const canComplete = (a: MyActivity) => can(me, "leads.edit.all") || (can(me, "leads.edit.own") && a.lead.assignedTo?.id === me?.id);
  const [activities, setActivities] = useState<MyActivity[] | null>(null);
  const [noFollowUp, setNoFollowUp] = useState<LeadRef[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  // Local copies, so "Done" can update the list straight away.
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  useEffect(() => {
    setActivities(data ? data.activities : null);
    setNoFollowUp(data ? data.noFollowUp : []);
    setCursor(data ? data.nextCursor : null);
  }, [data]);

  // Next page from the server, added after what's already shown (the list is sorted by time).
  async function loadMore() {
    if (!cursor || !data) return;
    setLoadingMore(true);
    try {
      const res = await api.get("/home", { params: { to: data.to, team, cursor } });
      const page: MyActivity[] = res.data.activities ?? [];
      setActivities((prev) => [...(prev ?? []), ...page.filter((a) => !(prev ?? []).some((x) => x.id === a.id))]);
      setCursor(res.data.nextCursor ?? null);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setLoadingMore(false);
    }
  }

  const [confirmId, setConfirmId] = useState<string | null>(null); // row asking "Mark as done?"
  const [completedId, setCompletedId] = useState<string | null>(null); // row showing "Completed" before it leaves

  async function done(a: MyActivity) {
    setBusyId(a.id);
    try {
      const res = await api.put(`/activities/${a.id}/done`);
      const next: Activity | null = res.data.next;
      setConfirmId(null);
      setCompletedId(a.id);
      toast.success(next ? `Completed · ${a.lead.name}'s next follow-up: ${when(next.dueAt)}` : `Completed · ${a.lead.name}`);
      await new Promise((r) => setTimeout(r, 1400)); // let the "Completed" row be seen
      setCompletedId(null);
      setActivities((prev) => {
        const rest = (prev ?? []).filter((x) => x.id !== a.id);
        // The lead's next follow-up may already be in the list; add it only if it's new.
        if (next && !rest.some((x) => x.id === next.id)) rest.push({ ...next, assignedTo: a.assignedTo, lead: a.lead });
        return rest.sort((x, y) => +new Date(x.dueAt) - +new Date(y.dueAt));
      });
      if (!next) setNoFollowUp((prev) => [a.lead, ...prev.filter((l) => l.id !== a.lead.id)]);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  const endOfToday = new Date(now).setHours(23, 59, 59, 999);
  const overdue = (activities ?? []).filter((a) => +new Date(a.dueAt) < now);
  const today = (activities ?? []).filter((a) => +new Date(a.dueAt) >= now && +new Date(a.dueAt) <= endOfToday);

  // Tell the page the numbers for its summary line and tiles (from what's loaded so far).
  const ready = activities !== null && !failed;
  useEffect(() => {
    onCounts?.(ready ? { overdue: overdue.length, today: today.length, noFollowUp: noFollowUp.length } : null);
  }, [ready, overdue.length, today.length, noFollowUp.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const upcoming = (activities ?? []).filter((a) => +new Date(a.dueAt) > endOfToday);


  // a task is due on a day, not at a time: before today is overdue
  const startOfToday = new Date(now).setHours(0, 0, 0, 0);
  const taskLate = (t: DayTask) => !!t.dueDate && new Date(t.dueDate).setHours(0, 0, 0, 0) < startOfToday;
  const lateTasks = tasks.filter(taskLate);
  const todayTasks = tasks.filter((t) => !taskLate(t));
  // the same row shape as a follow-up: when | what | done
  const taskRow = (t: DayTask) => (
    <li key={t.id} className={styles.item}>
      <span className={styles.time}>{taskLate(t) ? new Date(t.dueDate!).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "Today"}</span>
      <button type="button" className={`${styles.main} ${styles.mainBtn}`} onClick={() => onTaskOpen?.(t.id)}>
        <span className={styles.name}>
          <span className={styles.kind} data-kind="task">
            Task
          </span>
          {t.title}
        </span>
        <span className={styles.meta}>
          {t.project.name}
          {t.priority === "HIGH" ? " · High priority" : ""}
        </span>
      </button>
      {!canFinishTasks ? (
        <span />
      ) : confirmId === t.id ? (
        <span className={styles.confirm} role="group" aria-label={`Mark ${t.title} as done?`}>
          <span className={styles.confirmText}>Mark as done?</span>
          <button type="button" className={styles.confirmNo} onClick={() => setConfirmId(null)} disabled={busyTaskId === t.id}>
            Cancel
          </button>
          <button type="button" className={styles.confirmYes} onClick={() => onTaskDone?.(t.id)} disabled={busyTaskId === t.id} autoFocus>
            {busyTaskId === t.id ? "Saving…" : "Yes, done"}
          </button>
        </span>
      ) : (
        <button type="button" className={styles.done} onClick={() => setConfirmId(t.id)} aria-label={`Mark as done: ${t.title}`}>
          ✓<span className={styles.doneLabel}> Mark as done</span>
        </button>
      )}
    </li>
  );

  const row = (a: MyActivity, showDay: boolean) => {
    const d = new Date(a.dueAt);
    if (completedId === a.id) {
      return (
        <li key={a.id} className={styles.item} data-completed role="status">
          <span className={styles.time}>✓</span>
          <span className={styles.main}>
            <span className={styles.name}>Completed</span>
            <span className={styles.meta}>
              {TYPE_LABEL[a.type]} with {a.lead.name}
            </span>
          </span>
        </li>
      );
    }
    return (
      <li key={a.id} className={styles.item}>
        <span className={styles.time}>
          {showDay ? when(a.dueAt).split(", ")[0] : d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
          {showDay && <small>{d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</small>}
        </span>
        <Link href={openHref(a.lead)} className={styles.main}>
          <span className={styles.name}>
            <span className={styles.kind} data-kind="lead">
              Lead
            </span>
            <span className={styles.type} data-type={a.type}>
              {TYPE_LABEL[a.type]}
            </span>
            {a.lead.name}
          </span>
          <span className={styles.meta}>
            {a.note ? `${a.note} · ` : ""}
            {a.lead.form.name}
            {team && <span className={styles.owner}> · {a.assignedTo.id === me?.id ? "You" : a.assignedTo.name}</span>}
          </span>
        </Link>
        {!canComplete(a) ? (
          <span />
        ) : confirmId === a.id ? (
          <span className={styles.confirm} role="group" aria-label={`Mark ${TYPE_LABEL[a.type].toLowerCase()} with ${a.lead.name} as done?`}>
            <span className={styles.confirmText}>Mark as done?</span>
            <button type="button" className={styles.confirmNo} onClick={() => setConfirmId(null)} disabled={busyId === a.id}>
              Cancel
            </button>
            <button type="button" className={styles.confirmYes} onClick={() => done(a)} disabled={busyId === a.id} autoFocus>
              {busyId === a.id ? "Saving…" : "Yes, done"}
            </button>
          </span>
        ) : (
          <button type="button" className={styles.done} onClick={() => setConfirmId(a.id)} aria-label={`Mark as done: ${TYPE_LABEL[a.type]} with ${a.lead.name}`}>
            ✓<span className={styles.doneLabel}> Mark as done</span>
          </button>
        )}
      </li>
    );
  };

  return (
    <section className={app.section} aria-labelledby="your-day">
      <div className={app.sectionHead}>
        <h2 id="your-day" className={app.sectionTitle}>
          {team ? "Team today" : "Today"}
        </h2>
        {onTeamChange && (
          <div className={styles.scope} role="radiogroup" aria-label="Whose follow-ups">
            {([false, true] as const).map((t) => (
              <button key={String(t)} type="button" role="radio" aria-checked={team === t} className={styles.scopeBtn} onClick={() => onTeamChange(t)}>
                {t ? "Team" : "Mine"}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className={styles.board}>
        {activities === null ? (
          <div className={styles.loading} aria-busy="true">
            <div className={app.skeleton} style={{ width: "40%" }} />
            <div className={app.skeleton} style={{ width: "70%", marginTop: 12 }} />
          </div>
        ) : failed ? (
          <div className={styles.failed}>
            <p className={styles.quiet}>
              Couldn&apos;t load your follow-ups. <span className={styles.reason}>{failed}</span>
            </p>
            <button type="button" className={styles.retry} onClick={onRetry}>
              Try again
            </button>
          </div>
        ) : (
          <>
            {(overdue.length > 0 || lateTasks.length > 0) && (
              <div className={styles.group} data-group="overdue">
                <p className={styles.groupLabel}>Overdue</p>
                <ul className={styles.list}>
                  {lateTasks.map(taskRow)}
                  {overdue.map((a) => row(a, true))}
                </ul>
              </div>
            )}

            <div className={styles.group} data-group="today">
              <p className={styles.groupLabel}>Today</p>
              {today.length > 0 || todayTasks.length > 0 ? (
                <ul className={styles.list}>
                  {todayTasks.map(taskRow)}
                  {today.map((a) => row(a, false))}
                </ul>
              ) : (
                <p className={styles.quiet}>{overdue.length || lateTasks.length ? "Nothing else due today." : "Nothing due today. You’re all caught up."}</p>
              )}
            </div>

            {upcoming.length > 0 && (
              <details className={styles.group} data-group="upcoming">
                <summary className={styles.groupLabel}>
                  Next {UPCOMING_DAYS} days <span className={styles.count}>{upcoming.length}</span>
                </summary>
                <ul className={styles.list}>{upcoming.map((a) => row(a, true))}</ul>
              </details>
            )}

            {cursor && (
              <div className={styles.moreRow}>
                <button type="button" className={styles.retry} onClick={loadMore} disabled={loadingMore}>
                  {loadingMore ? "Loading…" : "Load more follow-ups"}
                </button>
              </div>
            )}

            {noFollowUp.length > 0 && (
              <div className={styles.group} data-group="none">
                <p className={styles.groupLabel}>
                  No follow-up yet <span className={styles.count}>{noFollowUp.length}</span>
                </p>
                <ul className={styles.chips}>
                  {noFollowUp.map((lead) => (
                    <li key={lead.id}>
                      <Link href={openHref(lead)} className={styles.leadChip} title={`${lead.form.name} · open to schedule a follow-up`}>
                        {lead.name}
                        {team && lead.assignedTo && <small className={styles.owner}>{lead.assignedTo.id === me?.id ? "You" : lead.assignedTo.name}</small>}
                        <span aria-hidden="true">›</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
