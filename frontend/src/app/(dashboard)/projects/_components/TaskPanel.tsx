"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { raiseToasts } from "../../../_components/AppToaster";
import { api, errorMessage } from "../../../_lib/api";
import { can, useUser } from "../../_components/UserContext";
import app from "../../_components/app.module.css";
import { TASK_PRIORITY, TASK_STATUS, taskBody, type Task, type TaskStatus } from "./TaskDialog";
import s from "./taskPanel.module.css";

type Who = { id: string; name: string } | null;
type Detail = Task & {
  project: { id: string; name: string };
  comments: { id: string; text: string; createdAt: string; author: Who }[];
  activity: { id: string; text: string; createdAt: string; user: Who }[];
};
type Props = { taskId: string | null; onClose: () => void; onChanged: () => void };

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const initials = (name: string) => name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase();

// Everything about one task in a side panel: the talk about it and what happened to it.
export default function TaskPanel({ taskId, onClose, onChanged }: Props) {
  const me = useUser();
  const ref = useRef<HTMLDialogElement>(null);
  const [task, setTask] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    if (!taskId) return;
    api
      .get(`/tasks/detail/${taskId}`)
      .then((res) => {
        setTask(res.data.task);
        setError("");
      })
      .catch((err) => setError(errorMessage(err)));
  }, [taskId]);

  // native dialog: focus trap and Escape for free
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (taskId && !d.open) {
      setTask(null);
      setError("");
      setComment("");
      d.showModal();
      raiseToasts();
    }
    if (!taskId && d.open) d.close();
    load();
  }, [taskId, load]);

  // the same rules as the backend: edit all, or report progress on a task assigned to you
  const canEditAll = can(me, "tasks.edit.all") || can(me, "branches.management");
  const canProgress = canEditAll || (can(me, "tasks.edit.own") && !!task && task.assignedTo?.id === me?.id);

  // one place for every change: run it, then show the fresh task here and in the list behind
  async function change(run: () => Promise<unknown>) {
    setBusy(true);
    try {
      await run();
      load();
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function sendComment(e: FormEvent) {
    e.preventDefault();
    if (!comment.trim()) return;
    change(() => api.post(`/tasks/${taskId}/comments`, { text: comment.trim() }).then(() => setComment("")));
  }

  return (
    <dialog ref={ref} className={s.panel} aria-labelledby="task-panel-title" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <div className={s.inner}>
        <header className={s.head}>
          <div>
            <p className={s.eyebrow}>{task?.project.name ?? "Task"}</p>
            <h2 id="task-panel-title" className={s.title}>
              {task?.title ?? (error ? "Couldn’t open this task" : "Loading…")}
            </h2>
          </div>
          <button type="button" className={s.close} onClick={onClose} aria-label="Close">
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M2 2l10 10M12 2 2 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        {error ? (
          <p className={s.note} role="alert">
            {error}
          </p>
        ) : !task ? (
          <div className={s.body} aria-busy="true">
            <div className={app.skeleton} style={{ width: "60%" }} />
            <div className={app.skeleton} style={{ width: "40%", marginTop: 12 }} />
          </div>
        ) : (
          <div className={s.body}>
            <dl className={s.facts}>
              <div>
                <dt>Status</dt>
                <dd>
                  {canProgress ? (
                    <select className={s.select} data-status={task.status} value={task.status} disabled={busy} aria-label="Status" onChange={(e) => change(() => api.put(`/tasks/${task.id}`, taskBody(task, e.target.value as TaskStatus)))}>
                      {(Object.keys(TASK_STATUS) as TaskStatus[]).map((key) => (
                        <option key={key} value={key}>
                          {TASK_STATUS[key]}
                        </option>
                      ))}
                    </select>
                  ) : (
                    TASK_STATUS[task.status]
                  )}
                </dd>
              </div>
              <div>
                <dt>Priority</dt>
                <dd data-high={task.priority === "HIGH" || undefined}>{TASK_PRIORITY[task.priority]}</dd>
              </div>
              <div>
                <dt>Assigned to</dt>
                <dd>{task.assignedTo ? (task.assignedTo.id === me?.id ? "You" : task.assignedTo.name) : "Nobody yet"}</dd>
              </div>
              <div>
                <dt>Due</dt>
                <dd>{task.dueDate ? day(task.dueDate) : "No due date"}</dd>
              </div>
            </dl>

            {task.description && <p className={s.description}>{task.description}</p>}

            <section aria-labelledby="comments-title">
              <h3 id="comments-title" className={s.sectionTitle}>
                Comments {task.comments.length > 0 && <span>{task.comments.length}</span>}
              </h3>
              {task.comments.length === 0 && <p className={s.note}>No comments yet. Ask a question or leave an update.</p>}
              <ul className={s.comments}>
                {task.comments.map((c) => (
                  <li key={c.id}>
                    <span className={s.dot} aria-hidden="true">
                      {initials(c.author?.name ?? "?")}
                    </span>
                    <div>
                      <p className={s.by}>
                        <strong>{c.author ? (c.author.id === me?.id ? "You" : c.author.name) : "Someone who left"}</strong>
                        <time dateTime={c.createdAt}>{when(c.createdAt)}</time>
                      </p>
                      <p className={s.text}>{c.text}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <form className={s.commentForm} onSubmit={sendComment}>
                <textarea className={app.textarea} placeholder="Write a comment" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} aria-label="New comment" rows={2} />
                <button type="submit" className={app.btn} disabled={busy || !comment.trim()}>
                  Send
                </button>
              </form>
            </section>

            <section aria-labelledby="history-title">
              <h3 id="history-title" className={s.sectionTitle}>
                History
              </h3>
              {task.activity.length === 0 ? (
                <p className={s.note}>Nothing has changed yet.</p>
              ) : (
                <ul className={s.history}>
                  {task.activity.map((a) => (
                    <li key={a.id}>
                      <span>
                        <strong>{a.user ? (a.user.id === me?.id ? "You" : a.user.name) : "Someone"}</strong> {a.text}
                      </span>
                      <time dateTime={a.createdAt}>{when(a.createdAt)}</time>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>
    </dialog>
  );
}
