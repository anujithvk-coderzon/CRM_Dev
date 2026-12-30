"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { api, errorMessage } from "../../../_lib/api";
import { RequirePermission } from "../../_components/Can";
import { PROJECT_ACCESS, TASK_ACCESS, can, useUser } from "../../_components/UserContext";
import app from "../../_components/app.module.css";
import ProjectDialog, { STATUS, type Project } from "../_components/ProjectDialog";
import TaskDialog, { TASK_STATUS, taskBody, type Task, type TaskStatus } from "../_components/TaskDialog";
import styles from "../projects.module.css";

type Person = { id: string; name: string; role: { name: string } };
type ProjectDetail = Project & { createdAt: string; manager: Person | null; members: { user: Person }[] };

const longDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "Not set");

const initials = (name: string) => name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase();
const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

// Where the project stands in time: a sentence, how full the bar is (null = no bar), and its colour.
function schedule(p: Project): { text: string; percent: number | null; tone: "plain" | "ok" | "danger" | "muted" } {
  if (p.status === "COMPLETED") return { text: "Completed", percent: 100, tone: "ok" };
  if (p.status === "CANCELLED") return { text: "Cancelled", percent: null, tone: "muted" };
  if (!p.dueDate) return { text: "No due date set", percent: null, tone: "muted" };
  const DAY = 864e5;
  const today = new Date(new Date().toDateString()).getTime();
  const due = new Date(new Date(p.dueDate).toDateString()).getTime();
  const start = p.startDate ? new Date(new Date(p.startDate).toDateString()).getTime() : null;
  const left = Math.round((due - today) / DAY);
  if (left < 0) return { text: `${days(-left)} overdue`, percent: 100, tone: "danger" };
  if (start !== null && today < start) return { text: `Starts in ${days(Math.round((start - today) / DAY))}`, percent: 0, tone: "plain" };
  const percent = start !== null && due > start ? Math.min(100, Math.round(((today - start) / (due - start)) * 100)) : null;
  return { text: left === 0 ? "Due today" : `${days(left)} left`, percent, tone: "plain" };
}

export default function ProjectPage() {
  return (
    <RequirePermission permission={PROJECT_ACCESS}>
      <ProjectView />
    </RequirePermission>
  );
}

function ProjectView() {
  const { projectId } = useParams<{ projectId: string }>();
  const me = useUser();
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [addingTask, setAddingTask] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [confirmTaskId, setConfirmTaskId] = useState(""); // the task waiting for "Yes, delete"
  const [busyTaskId, setBusyTaskId] = useState(""); // the task being saved or deleted right now
  // the same rules as the backend: edit all, or the tasks assigned to you; one delete permission
  const canEditAllTasks = can(me, "tasks.edit.all") || can(me, "branches.management");
  const canEditTask = (t: Task) => canEditAllTasks || (can(me, "tasks.edit.own") && t.assignedTo?.id === me?.id);
  const canDeleteTask = can(me, "tasks.delete") || can(me, "branches.management");
  // the same rule as the backend route: head office or a role that creates tasks
  const canCreateTask = can(me, "tasks.create") || can(me, "branches.management");
  // the same rule as the backend routes: head office or a role that manages project members
  const canManageMembers = can(me, "projects.members") || can(me, "branches.management");
  const [people, setPeople] = useState<Person[] | null>(null); // the branch's active people
  const [memberId, setMemberId] = useState("");
  const [adding, setAdding] = useState(false);
  const [removingId, setRemovingId] = useState(""); // the member being removed right now
  const [confirmId, setConfirmId] = useState(""); // the member waiting for "Yes, remove"
  const [picking, setPicking] = useState(false); // the "add a member" row is open

  useEffect(() => {
    if (!canManageMembers) return;
    api
      .get("/projects/people")
      .then((res) => setPeople(res.data.people))
      .catch(() => setPeople([]));
  }, [canManageMembers]);

  async function addMember() {
    setAdding(true);
    try {
      const res = await api.post(`/projects/members/add/${projectId}/${memberId}`);
      toast.success(res.data.message);
      setMemberId("");
      load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setAdding(false);
    }
  }

  const load = useCallback(() => {
    api
      .get(`/projects/${projectId}`)
      .then((res) => setProject(res.data.project))
      .catch((err) => setError(errorMessage(err)));
  }, [projectId]);
  useEffect(load, [load]);

  const canSeeTasks = TASK_ACCESS.some((key) => can(me, key));
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [tasksError, setTasksError] = useState("");
  const loadTasks = useCallback(() => {
    if (!canSeeTasks) return;
    api
      .get(`/tasks/${projectId}`)
      .then((res) => {
        setTasks(res.data.tasks);
        setTasksError("");
      })
      .catch((err) => setTasksError(errorMessage(err)));
  }, [projectId, canSeeTasks]);
  useEffect(loadTasks, [loadTasks]);

  // one request for both: change a task's status, or delete it
  async function taskAction(t: Task, status?: TaskStatus) {
    setBusyTaskId(t.id);
    try {
      if (status) await api.put(`/tasks/${t.id}`, taskBody(t, status));
      else await api.delete(`/tasks/${t.id}`);
      toast.success(status ? `Marked “${TASK_STATUS[status]}”` : "Task deleted");
      setConfirmTaskId("");
      loadTasks();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyTaskId("");
    }
  }

  const back = (
    <Link href="/projects" className={styles.back}>
      <span aria-hidden="true">←</span> Projects
    </Link>
  );

  if (error)
    return (
      <>
        {back}
        <div className={app.empty} role="alert">
          <p className={app.emptyTitle}>Couldn’t open this project</p>
          <p className={app.emptyText}>{error}</p>
        </div>
      </>
    );
  if (!project)
    return (
      <div className={app.tableWrap} aria-busy="true" style={{ padding: "1.25rem" }}>
        <div className={app.skeleton} style={{ width: "40%" }} />
        <div className={app.skeleton} style={{ width: "65%", marginTop: 12 }} />
      </div>
    );

  async function removeMember(u: Person) {
    setRemovingId(u.id);
    try {
      const res = await api.delete(`/projects/members/remove/${projectId}/${u.id}`);
      toast.success(res.data.message);
      setConfirmId("");
      load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setRemovingId("");
    }
  }

  // the same rule as the backend: edit all, or edit the ones you manage
  const canEdit = can(me, "projects.edit.all") || can(me, "branches.management") || (can(me, "projects.edit.own") && project.manager?.id === me?.id);
  const when = schedule(project);
  // the manager first, then the members who aren't the manager
  const members = project.members.map((m) => m.user).filter((u) => u.id !== project.manager?.id);
  // who can still be added: not the manager, not already a member
  const addable = people?.filter((u) => u.id !== project.manager?.id && !project.members.some((m) => m.user.id === u.id));

  return (
    <>
      {back}
      <header className={`${app.pageHead} ${styles.head}`}>
        <div>
          <div className={styles.titleRow}>
            <h1 className={app.title}>{project.name}</h1>
            <span className={styles.status} data-status={project.status}>
              {STATUS[project.status]}
            </span>
          </div>
          <p className={`${styles.lead} ${project.description ? "" : app.muted}`}>{project.description || "No description yet."}</p>
          <p className={styles.meta}>
            {project.manager ? (
              <>
                Managed by <strong>{project.manager.name}</strong>
              </>
            ) : (
              "No manager yet"
            )}{" "}
            · Created {longDate(project.createdAt)}
          </p>
        </div>
        {canEdit && (
          <div className={app.actions}>
            <button type="button" className={app.btnGhost} onClick={() => setEditing(true)}>
              Edit project
            </button>
          </div>
        )}
      </header>
      <TaskDialog
        open={addingTask || !!editingTask}
        projectId={projectId}
        projectName={project.name}
        task={editingTask}
        members={project.members.map((m) => m.user)}
        canAssign={can(me, "tasks.assign") || can(me, "branches.management")}
        onClose={() => {
          setAddingTask(false);
          setEditingTask(null);
        }}
        onSaved={loadTasks}
      />
      <ProjectDialog open={editing} project={project} onClose={() => setEditing(false)} onSaved={load} />

      <section className={`${app.card} ${styles.schedule}`} aria-labelledby="schedule-title">
        <div className={styles.scheduleHead}>
          <h2 id="schedule-title" className={styles.cardTitle}>
            Schedule
          </h2>
          <p className={styles.when} data-tone={when.tone}>
            {when.text}
          </p>
        </div>
        {when.percent !== null && (
          <div className={styles.track} aria-hidden="true">
            <div className={styles.fill} data-tone={when.tone} style={{ width: `${when.percent}%` }} />
          </div>
        )}
        <dl className={styles.ends}>
          <div>
            <dt>Start</dt>
            <dd className={project.startDate ? undefined : app.muted}>{longDate(project.startDate)}</dd>
          </div>
          <div>
            <dt>Due</dt>
            <dd className={project.dueDate ? undefined : app.muted}>{longDate(project.dueDate)}</dd>
          </div>
        </dl>
      </section>

      {canSeeTasks && (
        <section className={app.section} aria-labelledby="tasks-title">
          <div className={app.sectionHead}>
            <h2 id="tasks-title" className={app.sectionTitle}>
              Tasks {tasks && tasks.length > 0 && <span className={styles.count}>{tasks.filter((t) => t.status === "DONE").length} of {tasks.length} done</span>}
            </h2>
            {canCreateTask && (
              <button type="button" className={`${app.btn} ${styles.smallBtn}`} onClick={() => setAddingTask(true)}>
                + New task
              </button>
            )}
          </div>
          {tasksError ? (
            <div className={app.empty} role="alert">
              <p className={app.emptyTitle}>Couldn’t load the tasks</p>
              <p className={app.emptyText}>{tasksError}</p>
            </div>
          ) : !tasks ? (
            <div className={app.card} aria-busy="true" style={{ padding: "1rem 1.25rem" }}>
              <div className={app.skeleton} style={{ width: "55%" }} />
            </div>
          ) : tasks.length === 0 ? (
            <div className={app.empty}>
              <p className={app.emptyTitle}>No tasks yet</p>
              <p className={app.emptyText}>{canCreateTask ? "Break the project into tasks and give each one to a person." : "Tasks given to you on this project will appear here."}</p>
            </div>
          ) : (
            <ul className={`${app.card} ${styles.people} ${styles.tasks}`}>
              {tasks.map((t) => {
                const late = t.status !== "DONE" && !!t.dueDate && new Date(t.dueDate).getTime() < new Date(new Date().toDateString()).getTime();
                return (
                  <li key={t.id} data-done={t.status === "DONE" || undefined}>
                    <span className={styles.person}>
                      <strong>{t.title}</strong>
                      {t.description && <span className={styles.personRole}>{t.description}</span>}
                    </span>
                    <span className={styles.taskMeta}>
                      <span className={t.assignedTo ? undefined : app.muted}>{t.assignedTo ? t.assignedTo.name : "Unassigned"}</span>
                      {t.dueDate && (
                        <span data-late={late || undefined}>
                          {late ? "Overdue · " : "Due "}
                          {longDate(t.dueDate)}
                        </span>
                      )}
                    </span>
                    {canEditTask(t) ? (
                      <select className={styles.statusSelect} data-status={t.status} value={t.status} onChange={(e) => taskAction(t, e.target.value as TaskStatus)} disabled={busyTaskId === t.id} aria-label={`Status of ${t.title}`}>
                        {(Object.keys(TASK_STATUS) as TaskStatus[]).map((key) => (
                          <option key={key} value={key}>
                            {TASK_STATUS[key]}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className={styles.status} data-status={t.status}>
                        {TASK_STATUS[t.status]}
                      </span>
                    )}
                    {confirmTaskId === t.id ? (
                      <span className={styles.confirm}>
                        <span className={styles.confirmText}>Delete this task?</span>
                        <button type="button" className={`${app.btnGhost} ${styles.smallBtn} ${styles.removeSolid}`} onClick={() => taskAction(t)} disabled={busyTaskId === t.id}>
                          {busyTaskId === t.id ? "Deleting…" : "Yes, delete"}
                        </button>
                        <button type="button" className={`${app.btnGhost} ${styles.smallBtn}`} onClick={() => setConfirmTaskId("")}>
                          Keep
                        </button>
                      </span>
                    ) : (
                      (canEditTask(t) || canDeleteTask) && (
                        <span className={styles.taskActions}>
                          {canEditTask(t) && (
                            <button type="button" className={`${app.btnGhost} ${styles.smallBtn}`} onClick={() => setEditingTask(t)} aria-label={`Edit ${t.title}`}>
                              Edit
                            </button>
                          )}
                          {canDeleteTask && (
                            <button type="button" className={`${app.btnGhost} ${styles.smallBtn} ${styles.remove}`} onClick={() => setConfirmTaskId(t.id)} aria-label={`Delete ${t.title}`}>
                              Delete
                            </button>
                          )}
                        </span>
                      )
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <section className={app.section} aria-labelledby="people-title">
        <div className={app.sectionHead}>
          <h2 id="people-title" className={app.sectionTitle}>
            People <span className={styles.count}>{members.length + (project.manager ? 1 : 0)}</span>
          </h2>
          {canManageMembers && !picking && (
            <button type="button" className={`${app.btnGhost} ${styles.smallBtn}`} onClick={() => setPicking(true)}>
              + Add member
            </button>
          )}
        </div>

        {canManageMembers && picking && (
          <form
            className={`${app.card} ${styles.addMember}`}
            onSubmit={(e) => {
              e.preventDefault();
              if (memberId) addMember();
            }}
          >
            <label htmlFor="add-member" className={app.label}>
              Add a member from this branch
            </label>
            <div className={styles.addMemberRow}>
              <select id="add-member" className={app.select} value={memberId} onChange={(e) => setMemberId(e.target.value)} disabled={!addable || addable.length === 0} autoFocus>
                <option value="">{!addable ? "Loading people…" : addable.length === 0 ? "Everyone in this branch is already on the project" : "Choose a person"}</option>
                {addable?.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} · {u.role.name}
                  </option>
                ))}
              </select>
              <button type="submit" className={app.btn} disabled={!memberId || adding}>
                {adding ? "Adding…" : "Add"}
              </button>
              <button type="button" className={app.btnGhost} onClick={() => setPicking(false)}>
                Done
              </button>
            </div>
          </form>
        )}

        {!project.manager && members.length === 0 ? (
          <div className={app.empty}>
            <p className={app.emptyTitle}>Nobody is on this project yet</p>
            <p className={app.emptyText}>{canManageMembers ? "Add the people who will work on it." : "People added to it will appear here."}</p>
          </div>
        ) : (
          <ul className={`${app.card} ${styles.people}`}>
            {[...(project.manager ? [project.manager] : []), ...members].map((u) => (
              <li key={u.id}>
                <span className={styles.avatar} aria-hidden="true">
                  {initials(u.name)}
                </span>
                <span className={styles.person}>
                  <strong>{u.name}</strong>
                  <span className={styles.personRole}>{u.role.name}</span>
                </span>
                <span className={styles.tag} data-manager={u.id === project.manager?.id || undefined}>
                  {u.id === project.manager?.id ? "Project manager" : "Member"}
                </span>
                {/* the manager is changed in Edit project, not removed here */}
                {canManageMembers &&
                  u.id !== project.manager?.id &&
                  (confirmId === u.id ? (
                    <span className={styles.confirm}>
                      <span className={styles.confirmText}>Remove from this project?</span>
                      <button type="button" className={`${app.btnGhost} ${styles.smallBtn} ${styles.removeSolid}`} onClick={() => removeMember(u)} disabled={removingId === u.id}>
                        {removingId === u.id ? "Removing…" : "Yes, remove"}
                      </button>
                      <button type="button" className={`${app.btnGhost} ${styles.smallBtn}`} onClick={() => setConfirmId("")}>
                        Keep
                      </button>
                    </span>
                  ) : (
                    <button type="button" className={`${app.btnGhost} ${styles.smallBtn} ${styles.remove}`} onClick={() => setConfirmId(u.id)} aria-label={`Remove ${u.name} from the project`}>
                      Remove
                    </button>
                  ))}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
