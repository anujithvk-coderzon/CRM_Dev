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
import TaskPanel from "../_components/TaskPanel";
import TaskDialog, { TASK_PRIORITY, TASK_STATUS, taskBody, type Task, type TaskStatus } from "../_components/TaskDialog";
import s from "./project.module.css";

type Person = { id: string; name: string; email?: string; role: { name: string } };
type ProjectDetail = Project & { createdAt: string; manager: Person | null; members: { user: Person }[]; branch?: { name: string } | null };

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
  const [openTaskId, setOpenTaskId] = useState<string | null>(null); // the task shown in the side panel
  const [confirmTaskId, setConfirmTaskId] = useState(""); // the task waiting for "Yes, delete"
  const [busyTaskId, setBusyTaskId] = useState(""); // the task being saved or deleted right now
  const [taskFilter, setTaskFilter] = useState<"ALL" | "MINE" | TaskStatus>("ALL");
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
    <Link href="/projects" className={s.back}>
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
      loadTasks();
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
  // the same list as the backend: these roles get every task of the project, the rest only their own
  const seesAllTasks = ["tasks.view.all", "tasks.create", "tasks.edit.all", "tasks.delete", "tasks.assign", "branches.management"].some((key) => can(me, key));
  const when = schedule(project);
  const DAY = 864e5;
  const today = new Date(new Date().toDateString()).getTime();
  const dayOf = (iso: string) => new Date(new Date(iso).toDateString()).getTime();
  const isLate = (t: Task) => t.status !== "DONE" && !!t.dueDate && dayOf(t.dueDate) < today;
  const isMine = (t: Task) => !!me && t.assignedTo?.id === me.id;
  const all = tasks ?? [];
  const doneCount = all.filter((t) => t.status === "DONE").length;
  const workPct = all.length ? Math.round((doneCount / all.length) * 100) : null;

  // One word for "how is it going": the status if it isn't running, else time used against work done.
  const verdict: { text: string; tone?: string } =
    project.status === "COMPLETED" ? { text: "Completed", tone: "ok" }
    : project.status === "CANCELLED" ? { text: "Cancelled", tone: "danger" }
    : project.status === "ON_HOLD" ? { text: "On hold", tone: "signal" }
    : project.status === "PLANNED" ? { text: "Planned" }
    : when.tone === "danger" ? { text: "Overdue", tone: "danger" }
    : seesAllTasks && all.length > 0 && doneCount === all.length ? { text: "All tasks done", tone: "ok" }
    : !project.dueDate ? { text: "No deadline" }
    : seesAllTasks && workPct !== null && when.percent !== null ? (workPct + 15 < when.percent ? { text: "Behind", tone: "warn" } : { text: "On track", tone: "ok" })
    : { text: "Running", tone: "focus" };

  // what to say about a task's due date, and how loudly
  const due = (t: Task): { text: string; tone?: string } | null => {
    if (!t.dueDate) return null;
    const left = Math.round((dayOf(t.dueDate) - today) / DAY);
    if (t.status === "DONE" || left > 1) return { text: `Due ${longDate(t.dueDate)}` };
    if (left < 0) return { text: `Overdue since ${longDate(t.dueDate)}`, tone: "danger" };
    return { text: left === 0 ? "Due today" : "Due tomorrow", tone: "warn" };
  };
  const afterProject = (t: Task) => t.status !== "DONE" && !!t.dueDate && !!project.dueDate && dayOf(t.dueDate) > dayOf(project.dueDate);

  const RANK = { HIGH: 0, NORMAL: 1, LOW: 2 };
  // open work first (late on top, then by priority), finished work last; the filter narrows it
  const shownTasks = all
    .filter((t) => taskFilter === "ALL" || (taskFilter === "MINE" ? isMine(t) : t.status === taskFilter))
    .sort((a, b) => Number(a.status === "DONE") - Number(b.status === "DONE") || Number(isLate(b)) - Number(isLate(a)) || RANK[a.priority] - RANK[b.priority]);
  const filters: ("ALL" | "MINE" | TaskStatus)[] = ["ALL", ...(seesAllTasks && all.some(isMine) ? (["MINE"] as const) : []), ...(Object.keys(TASK_STATUS) as TaskStatus[])];
  const filterName = (key: (typeof filters)[number]) => (key === "ALL" ? "All" : key === "MINE" ? "Mine" : TASK_STATUS[key]);
  const filterCount = (key: (typeof filters)[number]) => (key === "ALL" ? all.length : key === "MINE" ? all.filter(isMine).length : all.filter((t) => t.status === key).length);

  // the manager first, then the members who aren't the manager
  const members = project.members.map((m) => m.user).filter((u) => u.id !== project.manager?.id);
  const everyone = [...(project.manager ? [project.manager] : []), ...members];
  // who can still be added: not the manager, not already a member
  const addable = people?.filter((u) => u.id !== project.manager?.id && !project.members.some((m) => m.user.id === u.id));
  const statusTone = { PLANNED: undefined, ACTIVE: "focus", ON_HOLD: "signal", COMPLETED: "ok", CANCELLED: "danger" }[project.status];
  const taskTone = { TODO: undefined, IN_PROGRESS: "focus", DONE: "ok" };

  return (
    <div className={s.page}>
      {back}
      <header className={`${s.hero} ${s.rise}`} data-status={project.status}>
        <div className={s.heroText}>
          <div className={s.titleRow}>
            <h1 className={s.title}>{project.name}</h1>
            <span className={s.status} data-tone={statusTone}>
              {STATUS[project.status]}
            </span>
          </div>
          <p className={s.lead} data-empty={!project.description || undefined}>
            {project.description || "No description yet."}
          </p>
          <ul className={s.facts}>
            <li className={s.fact}>
              {project.manager ? (
                <>
                  <span className={s.dot} aria-hidden="true">
                    {initials(project.manager.name)}
                  </span>
                  Managed by <b>{project.manager.id === me?.id ? "you" : project.manager.name}</b>
                </>
              ) : (
                "No manager yet"
              )}
            </li>
            {/* people who work across branches need to know which one this is */}
            {!me?.branch && project.branch && <li className={s.fact}>{project.branch.name}</li>}
            {project.dueDate && (
              <li className={s.fact}>
                Due <b>{longDate(project.dueDate)}</b>
              </li>
            )}
            <li className={s.fact}>Created {longDate(project.createdAt)}</li>
          </ul>
        </div>
        {canEdit && (
          <button type="button" className={app.btnGhost} onClick={() => setEditing(true)}>
            Edit project
          </button>
        )}
      </header>

      <TaskPanel taskId={openTaskId} onClose={() => setOpenTaskId(null)} onChanged={loadTasks} />
      <TaskDialog
        open={addingTask || !!editingTask}
        projectId={projectId}
        projectName={project.name}
        task={editingTask}
        members={everyone} // the manager can be given a task too
        canAssign={can(me, "tasks.assign") || can(me, "branches.management")}
        onClose={() => {
          setAddingTask(false);
          setEditingTask(null);
        }}
        onSaved={loadTasks}
      />
      <ProjectDialog open={editing} project={project} onClose={() => setEditing(false)} onSaved={load} />

      {/* the work on the left, the project's facts on the right; one column on small screens */}
      <div className={s.layout} data-solo={!canSeeTasks || undefined}>
        {canSeeTasks && (
          <section className={s.rise} style={{ "--i": 1 } as React.CSSProperties} aria-labelledby="tasks-title">
            <div className={s.sectionHead}>
              <h2 id="tasks-title" className={s.sectionTitle}>
                {seesAllTasks ? "Tasks" : "Your tasks"}
                {all.length > 0 && <span className={s.count}>{all.length}</span>}
              </h2>
              {canCreateTask && (
                <button type="button" className={`${app.btn} ${s.small}`} onClick={() => setAddingTask(true)}>
                  + New task
                </button>
              )}
            </div>
            {tasksError ? (
              <div className={s.blank} role="alert">
                <strong>Couldn’t load the tasks</strong>
                <span>{tasksError}</span>
              </div>
            ) : !tasks ? (
              <div className={s.card} aria-busy="true" style={{ padding: "1.1rem 1.5rem" }}>
                <div className={app.skeleton} style={{ width: "55%" }} />
                <div className={app.skeleton} style={{ width: "35%", marginTop: 12 }} />
              </div>
            ) : tasks.length === 0 ? (
              <div className={s.blank}>
                <strong>{seesAllTasks ? "No tasks yet" : "Nothing assigned to you here"}</strong>
                <span>{canCreateTask ? "Break the project into tasks and give each one to a person." : "Tasks given to you on this project will appear here."}</span>
              </div>
            ) : (
              <>
                {/* a short list needs no filter */}
                {tasks.length > 3 && (
                  <div className={s.chips} role="group" aria-label="Show tasks">
                    {filters.map((key) => (
                      <button key={key} type="button" className={s.chip} aria-pressed={taskFilter === key} onClick={() => setTaskFilter(key)}>
                        {filterName(key)} <span>{filterCount(key)}</span>
                      </button>
                    ))}
                  </div>
                )}
                {shownTasks.length === 0 ? (
                  <div className={s.blank}>
                    <strong>Nothing here</strong>
                    <span>No tasks match “{filterName(taskFilter)}” right now.</span>
                  </div>
                ) : (
                  <ul className={`${s.card} ${s.list}`}>
                    {shownTasks.map((t) => {
                      const when = due(t);
                      const done = t.status === "DONE";
                      const mark = (
                        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                          <path d="M2.5 6.2 5 8.6l4.5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      );
                      return (
                        // the whole row opens the task; the title stays a real button for the keyboard
                        <li key={t.id} className={s.task} data-done={done || undefined} onClick={() => setOpenTaskId(t.id)}>
                          {canEditTask(t) ? (
                            <button type="button" className={s.check} data-status={t.status} onClick={(e) => (e.stopPropagation(), taskAction(t, done ? "TODO" : "DONE"))} disabled={busyTaskId === t.id} aria-label={done ? `Reopen ${t.title}` : `Mark ${t.title} done`}>
                              {mark}
                            </button>
                          ) : (
                            <span className={s.check} data-status={t.status} aria-hidden="true">
                              {mark}
                            </span>
                          )}
                          <div className={s.taskMain}>
                            {/* the title opens the task: its comments and history */}
                            <button type="button" className={s.taskOpen} onClick={() => setOpenTaskId(t.id)}>
                              <strong className={s.taskTitle}>{t.title}</strong>
                            </button>
                            {t.description && <span className={s.taskDesc}>{t.description}</span>}
                            <div className={s.taskMeta}>
                              <span data-tone={t.assignedTo ? "ink" : undefined}>
                                {t.assignedTo && (
                                  <span className={s.dot} aria-hidden="true">
                                    {initials(t.assignedTo.name)}
                                  </span>
                                )}
                                {t.assignedTo ? (isMine(t) ? "You" : t.assignedTo.name) : "Unassigned"}
                              </span>
                              {when && <span data-tone={when.tone}>{when.text}</span>}
                              {/* "Normal" is the quiet default, so only High and Low are marked */}
                              {t.priority !== "NORMAL" && (
                                <span data-tone={t.priority === "HIGH" && !done ? "danger" : undefined} data-flag={t.priority === "HIGH" || undefined}>
                                  {TASK_PRIORITY[t.priority]} priority
                                </span>
                              )}
                              {afterProject(t) && <span data-tone="warn">After the project’s due date</span>}
                              {!!t._count?.comments && <span>{t._count.comments} {t._count.comments === 1 ? "comment" : "comments"}</span>}
                            </div>
                          </div>
                          <span className={s.chev} aria-hidden="true">
                            <svg width="16" height="16" viewBox="0 0 16 16">
                              <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          </span>
                          <div className={s.taskSide} onClick={(e) => e.stopPropagation()}>
                            {confirmTaskId === t.id ? (
                              <span className={s.confirm}>
                                <span>Delete this task?</span>
                                <button type="button" className={`${app.btnGhost} ${s.small} ${s.solidDanger}`} onClick={() => taskAction(t)} disabled={busyTaskId === t.id}>
                                  {busyTaskId === t.id ? "Deleting…" : "Yes, delete"}
                                </button>
                                <button type="button" className={`${app.btnGhost} ${s.small}`} onClick={() => setConfirmTaskId("")}>
                                  Keep
                                </button>
                              </span>
                            ) : (
                              <>
                                {canEditTask(t) ? (
                                  <select className={s.select} data-status={t.status} value={t.status} onChange={(e) => taskAction(t, e.target.value as TaskStatus)} disabled={busyTaskId === t.id} aria-label={`Status of ${t.title}`}>
                                    {(Object.keys(TASK_STATUS) as TaskStatus[]).map((key) => (
                                      <option key={key} value={key}>
                                        {TASK_STATUS[key]}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <span className={s.status} data-tone={taskTone[t.status]}>
                                    {TASK_STATUS[t.status]}
                                  </span>
                                )}
                                {canEditAllTasks && (
                                  <button type="button" className={s.quiet} onClick={() => setEditingTask(t)} aria-label={`Edit ${t.title}`}>
                                    Edit
                                  </button>
                                )}
                                {canDeleteTask && (
                                  <button type="button" className={s.quiet} data-danger onClick={() => setConfirmTaskId(t.id)} aria-label={`Delete ${t.title}`}>
                                    Delete
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            )}
          </section>
        )}

        <aside className={s.rail} aria-label="About this project">
          <section className={`${s.card} ${s.health} ${s.rise}`} style={{ "--i": 2 } as React.CSSProperties} aria-labelledby="health-title">
            <div className={s.healthTop}>
              <h2 id="health-title" className={s.eyebrow}>
                Health
              </h2>
              <span className={s.status} data-tone={verdict.tone}>
                {verdict.text}
              </span>
            </div>
            {canSeeTasks && workPct !== null ? (
              <p className={s.big}>
                <b>{workPct}%</b>
                <span>
                  of {seesAllTasks ? "the" : "your"} work
                  <br />
                  is done
                </span>
              </p>
            ) : (
              <p className={s.big}>
                <b style={{ fontSize: "1.5rem", letterSpacing: "-0.02em" }}>{when.text}</b>
              </p>
            )}
            <div className={s.bars}>
              {canSeeTasks && workPct !== null && (
                <div>
                  <div className={s.barHead}>
                    <span>Work</span>
                    <span>
                      {doneCount} of {all.length} tasks
                    </span>
                  </div>
                  <div className={s.bar} aria-hidden="true">
                    <i data-tone="ok" style={{ width: `${workPct}%` }} />
                  </div>
                </div>
              )}
              <div>
                {/* without a task percentage the sentence is already the headline above */}
                {canSeeTasks && workPct !== null && (
                  <div className={s.barHead}>
                    <span>Time</span>
                    <span data-tone={when.tone === "danger" ? "danger" : undefined}>{when.text}</span>
                  </div>
                )}
                {when.percent !== null && (
                  <div className={s.bar} aria-hidden="true">
                    <i data-tone={when.tone === "danger" ? "danger" : when.tone === "ok" ? "ok" : undefined} style={{ width: `${when.percent}%` }} />
                  </div>
                )}
                {project.startDate || project.dueDate ? (
                  <p className={s.ends}>
                    <span>{project.startDate ? longDate(project.startDate) : "No start date"}</span>
                    <span>{project.dueDate ? longDate(project.dueDate) : "No due date"}</span>
                  </p>
                ) : (
                  <p className={s.ends}>
                    <span>{canEdit ? "Add a start and due date in Edit project to track time." : "No dates have been set for this project."}</span>
                  </p>
                )}
              </div>
            </div>
            {canSeeTasks && all.length > 0 && (
              <dl className={s.tiles}>
                <div>
                  <dt>In progress</dt>
                  <dd>{all.filter((t) => t.status === "IN_PROGRESS").length}</dd>
                </div>
                <div>
                  <dt>Overdue</dt>
                  <dd data-tone={all.some(isLate) ? "danger" : undefined}>{all.filter(isLate).length}</dd>
                </div>
                {seesAllTasks ? (
                  <div>
                    <dt>Unassigned</dt>
                    <dd data-tone={all.some((t) => !t.assignedTo && t.status !== "DONE") ? "warn" : undefined}>{all.filter((t) => !t.assignedTo && t.status !== "DONE").length}</dd>
                  </div>
                ) : (
                  <div>
                    <dt>To do</dt>
                    <dd>{all.filter((t) => t.status === "TODO").length}</dd>
                  </div>
                )}
              </dl>
            )}
          </section>

          <section className={s.rise} style={{ "--i": 3 } as React.CSSProperties} aria-labelledby="people-title">
            <div className={s.sectionHead}>
              <h2 id="people-title" className={s.sectionTitle}>
                People <span className={s.count}>{everyone.length}</span>
              </h2>
              {canManageMembers && !picking && (
                <button type="button" className={`${app.btnGhost} ${s.small}`} onClick={() => setPicking(true)}>
                  + Add member
                </button>
              )}
            </div>

            {canManageMembers && picking && (
              <form
                className={`${s.card} ${s.addMember}`}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (memberId) addMember();
                }}
              >
                <label htmlFor="add-member" className={app.label}>
                  Add a member from this branch
                </label>
                <div className={s.addRow}>
                  <select id="add-member" className={app.select} value={memberId} onChange={(e) => setMemberId(e.target.value)} disabled={!addable || addable.length === 0} autoFocus>
                    <option value="">{!addable ? "Loading people…" : addable.length === 0 ? "Everyone in this branch is already on the project" : "Choose a person"}</option>
                    {addable?.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} · {u.role.name}{people?.some((o) => o.id !== u.id && o.name === u.name) && u.email ? ` · ${u.email}` : ""}
                      </option>
                    ))}
                  </select>
                  <button type="submit" className={`${app.btn} ${s.small}`} disabled={!memberId || adding}>
                    {adding ? "Adding…" : "Add"}
                  </button>
                  <button type="button" className={`${app.btnGhost} ${s.small}`} onClick={() => setPicking(false)}>
                    Done
                  </button>
                </div>
              </form>
            )}

            {everyone.length === 0 ? (
              <div className={s.blank}>
                <strong>Nobody is on this project yet</strong>
                <span>{canManageMembers ? "Add the people who will work on it." : "People added to it will appear here."}</span>
              </div>
            ) : (
              <ul className={`${s.card} ${s.list}`}>
                {everyone.map((u) => {
                  const sameName = (x: Person) => everyone.some((o) => o.id !== x.id && o.name === x.name);
                  const theirs = all.filter((t) => t.assignedTo?.id === u.id);
                  const open = theirs.filter((t) => t.status !== "DONE").length;
                  return (
                    <li key={u.id} className={s.person}>
                      <span className={s.dot} style={{ "--size": "34px" } as React.CSSProperties} aria-hidden="true">
                        {initials(u.name)}
                      </span>
                      <span className={s.who}>
                        <strong>
                          {u.name}
                          {u.id === me?.id && <span className={s.you}>You</span>}
                        </strong>
                        <span>
                          {sameName(u) && u.email ? `${u.email} · ` : ""}
                          {u.role.name}
                          {/* workload only when this viewer can see everyone's tasks, or it would mislead */}
                          {seesAllTasks && theirs.length > 0 && ` · ${open} open, ${theirs.length - open} done`}
                        </span>
                      </span>
                      {u.id === project.manager?.id && <span className={s.lead2}>Project manager</span>}
                      {/* the manager is changed in Edit project, not here */}
                      {canManageMembers &&
                        u.id !== project.manager?.id &&
                        (confirmId === u.id ? (
                          <span className={s.confirm}>
                            <span>{seesAllTasks && open > 0 ? `Remove? Their ${open} unfinished ${open === 1 ? "task becomes" : "tasks become"} unassigned.` : "Remove from this project?"}</span>
                            <button type="button" className={`${app.btnGhost} ${s.small} ${s.solidDanger}`} onClick={() => removeMember(u)} disabled={removingId === u.id}>
                              {removingId === u.id ? "Removing…" : "Yes, remove"}
                            </button>
                            <button type="button" className={`${app.btnGhost} ${s.small}`} onClick={() => setConfirmId("")}>
                              Keep
                            </button>
                          </span>
                        ) : (
                          <button type="button" className={s.quiet} data-danger onClick={() => setConfirmId(u.id)} aria-label={`Remove ${u.name} from the project`}>
                            Remove
                          </button>
                        ))}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
