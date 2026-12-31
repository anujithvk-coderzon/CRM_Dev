"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { api, errorMessage } from "../../../_lib/api";
import { RequirePermission } from "../../_components/Can";
import { PROJECT_ACCESS, can, useUser } from "../../_components/UserContext";
import app from "../../_components/app.module.css";
import TaskPanel from "../_components/TaskPanel";
import { TASK_PRIORITY, TASK_STATUS, taskBody, type Task } from "../_components/TaskDialog";
import s from "../[projectId]/project.module.css";

type MyTask = Task & { project: { id: string; name: string } };
const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

export default function MyTasksPage() {
  return (
    <RequirePermission permission={PROJECT_ACCESS}>
      <MyTasks />
    </RequirePermission>
  );
}

// Every task given to me, across the projects of my branch: the place to start the day.
function MyTasks() {
  const me = useUser();
  const [tasks, setTasks] = useState<MyTask[] | null>(null);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState("");
  // every task here is mine, so either edit permission lets me report progress
  const canProgress = can(me, "tasks.edit.own") || can(me, "tasks.edit.all") || can(me, "branches.management");

  const load = useCallback(() => {
    api
      .get("/tasks/mine")
      .then((res) => setTasks(res.data.tasks))
      .catch((err) => setError(errorMessage(err)));
  }, []);
  useEffect(load, [load]);

  async function toggle(t: MyTask) {
    setBusyId(t.id);
    try {
      await api.put(`/tasks/${t.id}`, taskBody(t, t.status === "DONE" ? "TODO" : "DONE"));
      load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId("");
    }
  }

  const today = new Date(new Date().toDateString()).getTime();
  const late = (t: MyTask) => t.status !== "DONE" && !!t.dueDate && new Date(t.dueDate).getTime() < today;
  // unfinished first, then the earliest due date
  const sorted = [...(tasks ?? [])].sort((a, b) => Number(a.status === "DONE") - Number(b.status === "DONE") || (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9"));
  const open = sorted.filter((t) => t.status !== "DONE").length;

  return (
    <>
      <header className={app.pageHead}>
        <div>
          <Link href="/projects" className={s.back}>
            ← Projects
          </Link>
          <h1 className={app.title}>My tasks</h1>
          <p className={app.sub}>{tasks ? (open ? `${open} to finish across your projects.` : "Nothing waiting on you.") : "Everything assigned to you, across your projects."}</p>
        </div>
      </header>
      <TaskPanel taskId={openId} onClose={() => setOpenId(null)} onChanged={load} />

      {error ? (
        <div className={app.empty} role="alert">
          <p className={app.emptyTitle}>Couldn’t load your tasks</p>
          <p className={app.emptyText}>{error}</p>
        </div>
      ) : tasks === null ? (
        <div className={s.card} aria-busy="true" style={{ padding: "1.25rem" }}>
          <div className={app.skeleton} style={{ width: "45%" }} />
          <div className={app.skeleton} style={{ width: "65%", marginTop: 12 }} />
        </div>
      ) : tasks.length === 0 ? (
        <div className={app.empty}>
          <p className={app.emptyTitle}>No tasks yet</p>
          <p className={app.emptyText}>Tasks given to you on any project will appear here.</p>
        </div>
      ) : (
        <ul className={`${s.card} ${s.list}`} style={{ borderRadius: "calc(var(--radius) + 6px)" }}>
          {sorted.map((t) => {
            const done = t.status === "DONE";
            const mark = done && (
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                <path d="M2.5 6.2 5 8.6l4.5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            );
            return (
              <li key={t.id} className={s.task} data-done={done || undefined} onClick={() => setOpenId(t.id)}>
                {canProgress ? (
                  <button type="button" className={s.check} data-status={t.status} disabled={busyId === t.id} onClick={(e) => (e.stopPropagation(), toggle(t))} aria-label={done ? `Reopen ${t.title}` : `Mark ${t.title} done`}>
                    {mark}
                  </button>
                ) : (
                  <span className={s.check} data-status={t.status} aria-hidden="true">
                    {mark}
                  </span>
                )}
                <div className={s.taskMain}>
                  <button type="button" className={s.taskOpen} onClick={() => setOpenId(t.id)}>
                    <strong className={s.taskTitle}>{t.title}</strong>
                  </button>
                  <div className={s.taskMeta}>
                    <Link href={`/projects/${t.project.id}`} data-tone="ink" onClick={(e) => e.stopPropagation()}>
                      {t.project.name}
                    </Link>
                    {t.dueDate && <span data-tone={late(t) ? "danger" : undefined}>{late(t) ? `Overdue since ${shortDate(t.dueDate)}` : `Due ${shortDate(t.dueDate)}`}</span>}
                    {t.priority !== "NORMAL" && <span data-tone={t.priority === "HIGH" && !done ? "danger" : undefined}>{TASK_PRIORITY[t.priority]} priority</span>}
                  </div>
                </div>
                <span className={s.chev} aria-hidden="true">
                            <svg width="16" height="16" viewBox="0 0 16 16">
                              <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          </span>
                          <div className={s.taskSide}>
                  <span className={s.status} data-tone={done ? "ok" : t.status === "IN_PROGRESS" ? "focus" : undefined}>
                    {TASK_STATUS[t.status]}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
