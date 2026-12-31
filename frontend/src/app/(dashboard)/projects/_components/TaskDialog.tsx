"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { raiseToasts } from "../../../_components/AppToaster";
import { api, errorMessage } from "../../../_lib/api";
import app from "../../_components/app.module.css";
import dialog from "../../settings/users/_components/users.module.css";

type Person = { id: string; name: string; role: { name: string } };
export type TaskStatus = "TODO" | "IN_PROGRESS" | "DONE";
export type TaskPriority = "LOW" | "NORMAL" | "HIGH";
export type Task = { _count?: { comments: number }; id: string; title: string; description: string | null; status: TaskStatus; priority: TaskPriority; dueDate: string | null; assignedTo: { id: string; name: string } | null };
export const TASK_PRIORITY: Record<TaskPriority, string> = { HIGH: "High", NORMAL: "Normal", LOW: "Low" };
export const TASK_STATUS: Record<TaskStatus, string> = { TODO: "To do", IN_PROGRESS: "In progress", DONE: "Done" };
// what PUT /tasks/:id expects: the whole task
export const taskBody = (t: Task, status: TaskStatus = t.status) => ({ title: t.title, description: t.description || undefined, dueDate: t.dueDate ?? "", assignedToId: t.assignedTo?.id ?? "", status });
type Props = {
  open: boolean;
  projectId: string;
  projectName: string;
  task?: Task | null; // set = edit it
  members: Person[]; // who a task can be given to: the backend accepts project members only
  canAssign: boolean;
  onClose: () => void;
  onSaved: () => void;
};

// Add or edit a task. Only the title is required; a new task starts as "to do".
export default function TaskDialog({ open, projectId, projectName, task, members, canAssign, onClose, onSaved }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignedToId, setAssignedToId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [status, setStatus] = useState<TaskStatus>("TODO");
  const [priority, setPriority] = useState<TaskPriority>("NORMAL");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // native dialog: focus trap and Escape for free
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setTitle(task?.title ?? "");
      setDescription(task?.description ?? "");
      setAssignedToId(task?.assignedTo?.id ?? "");
      setDueDate(task?.dueDate?.slice(0, 10) ?? "");
      setStatus(task?.status ?? "TODO");
      setPriority(task?.priority ?? "NORMAL");
      setError("");
      d.showModal();
      raiseToasts();
      titleRef.current?.focus();
    }
    if (!open && d.open) d.close();
  }, [open, task]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (title.trim().length < 2) {
      setError("Say what needs to be done");
      titleRef.current?.focus();
      return;
    }
    setSaving(true);
    try {
      const body = { title: title.trim(), description: description.trim() || undefined, dueDate, assignedToId, priority };
      if (task) await api.put(`/tasks/${task.id}`, { ...body, status });
      else await api.post(`/tasks/create/${projectId}`, body);
      toast.success(task ? "Task updated" : "Task created");
      onClose();
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog ref={ref} className={`${dialog.dialog} ${dialog.dialogNarrow}`} aria-labelledby="task-title" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <form className={dialog.form} onSubmit={handleSubmit} noValidate>
        <div className={dialog.head}>
          <div>
            <p className={dialog.eyebrow}>{projectName}</p>
            <h2 id="task-title" className={dialog.title}>
              {task ? "Edit task" : "New task"}
            </h2>
            <p className={dialog.headSub}>One piece of work for one person. Split bigger work into several tasks.</p>
          </div>
          <button type="button" className={dialog.close} onClick={onClose} aria-label="Close">
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M2 2l10 10M12 2 2 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className={`${dialog.body} ${dialog.bodySingle}`}>
          <div className={dialog.fields}>
            <div className={dialog.group}>
              <label htmlFor="task-name" className={app.label}>
                What needs to be done
              </label>
              <input
                ref={titleRef}
                id="task-name"
                className={`${app.input} ${error ? dialog.invalid : ""}`}
                placeholder="Design the homepage"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setError("");
                }}
                aria-invalid={!!error}
                aria-describedby={error ? "task-name-error" : undefined}
                autoComplete="off"
                maxLength={150}
              />
              {error && (
                <p id="task-name-error" className={dialog.error}>
                  {error}
                </p>
              )}
            </div>

            <div className={dialog.group}>
              <label htmlFor="task-description" className={app.label}>
                Details (optional)
              </label>
              <textarea id="task-description" className={app.textarea} placeholder="Anything the person needs to know to do it" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} />
            </div>

            {canAssign && (
              <div className={dialog.group}>
                <label htmlFor="task-assignee" className={app.label}>
                  Assign to (optional)
                </label>
                <select id="task-assignee" className={app.select} value={assignedToId} onChange={(e) => setAssignedToId(e.target.value)} disabled={members.length === 0 && !assignedToId} aria-describedby="task-assignee-hint">
                  <option value="">{members.length === 0 ? "No members on this project yet" : "Nobody yet"}</option>
                  {/* keep the current person selectable even if they left the project */}
                  {task?.assignedTo && !members.some((p) => p.id === task.assignedTo!.id) && <option value={task.assignedTo.id}>{task.assignedTo.name}</option>}
                  {members.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.role.name}
                    </option>
                  ))}
                </select>
                <p id="task-assignee-hint" className={app.hint}>
                  {members.length === 0 ? "Add members to the project first, then you can give them tasks." : "Only members of this project are listed."}
                </p>
              </div>
            )}

            {task && (
              <div className={dialog.group}>
                <label htmlFor="task-status" className={app.label}>
                  Status
                </label>
                <select id="task-status" className={app.select} value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
                  {(Object.keys(TASK_STATUS) as TaskStatus[]).map((key) => (
                    <option key={key} value={key}>
                      {TASK_STATUS[key]}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={dialog.group}>
              <label htmlFor="task-priority" className={app.label}>
                Priority
              </label>
              <select id="task-priority" className={app.select} value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
                {(Object.keys(TASK_PRIORITY) as TaskPriority[]).map((key) => (
                  <option key={key} value={key}>
                    {TASK_PRIORITY[key]}
                  </option>
                ))}
              </select>
            </div>

            <div className={dialog.group}>
              <label htmlFor="task-due" className={app.label}>
                Due date (optional)
              </label>
              <input id="task-due" type="date" className={app.input} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
          </div>
        </div>

        <div className={dialog.foot}>
          <button type="button" className={app.btnGhost} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={app.btn} disabled={saving}>
            {saving ? "Saving…" : task ? "Save changes" : "Create task"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
