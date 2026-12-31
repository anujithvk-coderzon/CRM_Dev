"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { raiseToasts } from "../../../_components/AppToaster";
import { api, errorMessage } from "../../../_lib/api";
import { can, useUser } from "../../_components/UserContext";
import app from "../../_components/app.module.css";
import dialog from "../../settings/users/_components/users.module.css";
import styles from "../projects.module.css";

export type Status = "PLANNED" | "ACTIVE" | "ON_HOLD" | "COMPLETED" | "CANCELLED";
export type Project = {
  id: string;
  name: string;
  description: string | null;
  status: Status;
  startDate: string | null;
  dueDate: string | null;
  manager: { id: string; name: string } | null;
  tasks?: { status: string; dueDate: string | null }[]; // only the list sends these: the tasks this person can see
  _count?: { tasks: number }; // every task of the project, for the delete question
};
export const STATUS: Record<Status, string> = { PLANNED: "Planned", ACTIVE: "Active", ON_HOLD: "On hold", COMPLETED: "Completed", CANCELLED: "Cancelled" };

type Person = { id: string; name: string; role: { name: string } };
type Props = { open: boolean; project?: Project | null; onClose: () => void; onSaved: () => void }; // project set = edit it
type Errors = { name?: string; dueDate?: string };

const day = (iso: string | null) => (iso ? iso.slice(0, 10) : ""); // what <input type="date"> wants

// Create or edit a project. Only the name is required; with no manager picked, the creator manages it.
export default function ProjectDialog({ open, project, onClose, onSaved }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [managerId, setManagerId] = useState("");
  const me = useUser();
  // the same rule as the backend: an existing project's manager is changed only by edit-all, head office or the owner
  const lockManager = !!project && !can(me, "projects.edit.all") && !can(me, "branches.management");
  const [status, setStatus] = useState<Status>("ACTIVE");
  const [people, setPeople] = useState<Person[] | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  // native dialog: focus trap and Escape for free
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      raiseToasts();
      nameRef.current?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);

  // Each time it opens: fill the form (blank, or the project being edited) and load the branch's people.
  useEffect(() => {
    if (!open) return;
    setName(project?.name ?? "");
    setDescription(project?.description ?? "");
    setStartDate(day(project?.startDate ?? null));
    setDueDate(day(project?.dueDate ?? null));
    setManagerId(project?.manager?.id ?? "");
    setStatus(project?.status ?? "ACTIVE");
    setErrors({});
    setPeople(null);
    api
      .get("/projects/people")
      .then((res) => setPeople(res.data.people))
      .catch(() => setPeople([]));
  }, [open, project]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const found: Errors = {};
    if (name.trim().length < 2) found.name = "Give the project a name";
    if (startDate && dueDate && dueDate < startDate) found.dueDate = "Due date can’t be before the start date";
    setErrors(found);
    if (Object.keys(found).length) return;

    setSaving(true);
    try {
      const body = { name: name.trim(), description: description.trim() || undefined, startDate, dueDate, managerId };
      const res = project ? await api.put(`/projects/${project.id}`, { ...body, status }) : await api.post("/projects/create", body);
      toast.success(res.data.message);
      onClose();
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={ref}
      className={`${dialog.dialog} ${dialog.dialogNarrow}`}
      aria-labelledby="project-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <form className={dialog.form} onSubmit={handleSubmit} noValidate>
        <div className={dialog.head}>
          <div>
            <p className={dialog.eyebrow}>Projects</p>
            <h2 id="project-title" className={dialog.title}>
              {project ? "Edit project" : "New project"}
            </h2>
            <p className={dialog.headSub}>
              {project ? "Change its details, its manager, or where it stands." : "A piece of work this branch is delivering. You can add people and tasks afterwards."}
            </p>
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
              <label htmlFor="project-name" className={app.label}>
                Project name
              </label>
              <input
                ref={nameRef}
                id="project-name"
                className={`${app.input} ${errors.name ? dialog.invalid : ""}`}
                placeholder="Website for ABC Traders"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setErrors((prev) => ({ ...prev, name: undefined }));
                }}
                aria-invalid={!!errors.name}
                aria-describedby={errors.name ? "project-name-error" : undefined}
                autoComplete="off"
                maxLength={100}
              />
              {errors.name && (
                <p id="project-name-error" className={dialog.error}>
                  {errors.name}
                </p>
              )}
            </div>

            <div className={dialog.group}>
              <label htmlFor="project-description" className={app.label}>
                Description (optional)
              </label>
              <textarea
                id="project-description"
                className={app.textarea}
                placeholder="What is being delivered, and for whom"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={1000}
              />
            </div>

            <div className={dialog.group}>
              <label htmlFor="project-manager" className={app.label}>
                Project manager
              </label>
              <select id="project-manager" className={app.select} value={managerId} onChange={(e) => setManagerId(e.target.value)} disabled={people === null || lockManager} aria-describedby="project-manager-hint">
                <option value="">{people === null ? "Loading people…" : project ? "No manager" : "Me (the person creating it)"}</option>
                {/* keep the current manager selectable even if they are no longer in the list */}
                {project?.manager && !people?.some((p) => p.id === project.manager!.id) && <option value={project.manager.id}>{project.manager.name}</option>}
                {people?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.role.name}
                  </option>
                ))}
              </select>
              <p id="project-manager-hint" className={app.hint}>
                {lockManager ? "Only a branch manager can change who manages this project." : "The person responsible for this project. Only active people of this branch are listed."}
              </p>
            </div>

            {project && (
              <div className={dialog.group}>
                <label htmlFor="project-status" className={app.label}>
                  Status
                </label>
                <select id="project-status" className={app.select} value={status} onChange={(e) => setStatus(e.target.value as Status)}>
                  {(Object.keys(STATUS) as Status[]).map((key) => (
                    <option key={key} value={key}>
                      {STATUS[key]}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={styles.dates}>
              <div className={dialog.group}>
                <label htmlFor="project-start" className={app.label}>
                  Start date (optional)
                </label>
                <input id="project-start" type="date" className={app.input} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>
              <div className={dialog.group}>
                <label htmlFor="project-due" className={app.label}>
                  Due date (optional)
                </label>
                <input
                  id="project-due"
                  type="date"
                  className={`${app.input} ${errors.dueDate ? dialog.invalid : ""}`}
                  min={startDate || undefined}
                  value={dueDate}
                  onChange={(e) => {
                    setDueDate(e.target.value);
                    setErrors((prev) => ({ ...prev, dueDate: undefined }));
                  }}
                  aria-invalid={!!errors.dueDate}
                  aria-describedby={errors.dueDate ? "project-due-error" : undefined}
                />
                {errors.dueDate && (
                  <p id="project-due-error" className={dialog.error}>
                    {errors.dueDate}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className={dialog.foot}>
          <button type="button" className={app.btnGhost} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={app.btn} disabled={saving}>
            {saving ? "Saving…" : project ? "Save changes" : "Create project"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
