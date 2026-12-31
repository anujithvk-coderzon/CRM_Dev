"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { api, errorMessage } from "../../_lib/api";
import { RequirePermission } from "../_components/Can";
import { PlusIcon } from "../_components/icons";
import { PROJECT_ACCESS, can, useUser } from "../_components/UserContext";
import app from "../_components/app.module.css";
import roles from "../settings/roles/_components/roles.module.css";
import users from "../settings/users/_components/users.module.css";
import ProjectDialog, { STATUS, type Project } from "./_components/ProjectDialog";
import styles from "./projects.module.css";

const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
// Past its due date and still open.
const isOverdue = (p: Project) => !!p.dueDate && p.status !== "COMPLETED" && p.status !== "CANCELLED" && new Date(p.dueDate) < new Date(new Date().toDateString());

const doneOf = (p: Project) => p.tasks?.filter((t) => t.status === "DONE").length ?? 0;

export default function ProjectsPage() {
  return (
    <RequirePermission permission={PROJECT_ACCESS}>
      <ProjectsView />
    </RequirePermission>
  );
}

function ProjectsView() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null); // row waiting for "Yes, delete"
  const [deleting, setDeleting] = useState(false);
  const me = useUser();
  const router = useRouter();
  // the same rule as the backend route: head office or a role that creates projects
  const canCreate = can(me, "projects.create") || can(me, "branches.management");

  const load = useCallback(() => {
    api
      .get("/projects")
      .then((res) => setProjects(res.data.projects))
      .catch((err) => setError(errorMessage(err)));
  }, []);
  useEffect(load, [load]);

  // the same rules as the backend: edit all, or edit the ones you manage
  const editAll = can(me, "projects.edit.all") || can(me, "branches.management");
  const canEdit = (p: Project) => editAll || (can(me, "projects.edit.own") && p.manager?.id === me?.id);
  const canDelete = can(me, "projects.delete") || can(me, "branches.management");
  // the same rule as the backend: these roles see everyone's tasks, the rest only their own
  const seesAllTasks = ["tasks.view.all", "tasks.create", "tasks.edit.all", "tasks.delete", "tasks.assign", "branches.management"].some((key) => can(me, key));

  async function remove(p: Project) {
    setDeleting(true);
    try {
      const res = await api.delete(`/projects/${p.id}`);
      toast.success(res.data.message);
      setConfirmId(null);
      load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <header className={app.pageHead}>
        <div>
          <p className={app.eyebrow}>Workspace</p>
          <h1 className={app.title}>Projects</h1>
          <p className={app.sub}>The work this branch is delivering, and where each project stands.</p>
        </div>
        <div className={app.actions}>
          <Link href="/projects/mine" className={app.btnGhost}>
            My tasks
          </Link>
          {canCreate && (
            <button type="button" className={app.btn} onClick={() => setCreating(true)}>
              <PlusIcon className={styles.btnIcon} />
              New project
            </button>
          )}
        </div>
      </header>
      <ProjectDialog
        open={creating || !!editing}
        project={editing}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        onSaved={load}
      />

      {error ? (
        <div className={app.empty} role="alert">
          <p className={app.emptyTitle}>Couldn’t load projects</p>
          <p className={app.emptyText}>{error}</p>
        </div>
      ) : projects === null ? (
        <div className={app.tableWrap} aria-busy="true" style={{ padding: "1.25rem" }}>
          <div className={app.skeleton} style={{ width: "45%" }} />
          <div className={app.skeleton} style={{ width: "65%", marginTop: 12 }} />
        </div>
      ) : projects.length === 0 ? (
        <div className={app.empty}>
          <p className={app.emptyTitle}>No projects yet</p>
          <p className={app.emptyText}>{canCreate ? "Create the first one with New project." : "Projects you lead or are a member of will appear here."}</p>
        </div>
      ) : (
        <div className={app.tableWrap}>
          <table className={`${app.table} ${app.cards}`}>
            <thead>
              <tr>
                <th scope="col">Project</th>
                <th scope="col">Manager</th>
                <th scope="col">Status</th>
                <th scope="col">Progress</th>
                <th scope="col">Due</th>
                <th scope="col">
                  <span className={users.srOnly}>Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                // the whole row opens the project; the name stays a real link for the keyboard
                <tr key={p.id} className={app.rowLink} onClick={() => router.push(`/projects/${p.id}`)}>
                  <td>
                    <Link href={`/projects/${p.id}`} className={styles.nameLink}>
                      {p.name}
                    </Link>
                    {p.description && <p className={styles.description}>{p.description}</p>}
                  </td>
                  <td data-label="Manager" className={p.manager ? undefined : app.muted}>{p.manager?.name ?? "No manager"}</td>
                  <td>
                    <span className={styles.status} data-status={p.status}>
                      {STATUS[p.status]}
                    </span>
                  </td>
                  <td>
                    {p.tasks?.length ? (
                      <span className={styles.progress}>
                        <span className={styles.progressBar} aria-hidden="true">
                          <span style={{ width: `${(doneOf(p) / p.tasks.length) * 100}%` }} />
                        </span>
                        {doneOf(p)} of {seesAllTasks ? "" : "your "}{p.tasks.length} done
                      </span>
                    ) : (
                      <span className={app.muted}>{seesAllTasks ? "No tasks" : "No tasks for you"}</span>
                    )}
                  </td>
                  <td data-label="Due" className={p.dueDate ? undefined : app.muted}>
                    {p.dueDate ? shortDate(p.dueDate) : "Not set"}
                    {isOverdue(p) && <span className={styles.overdue}>Overdue</span>}
                  </td>
                  {/* clicks on Edit and Delete must not open the project */}
                  <td onClick={(e) => e.stopPropagation()} className={styles.actionsCell}>
                    <div className={roles.rowActions}>
                      {confirmId === p.id ? (
                        <>
                          <span className={roles.confirmText}>{p._count?.tasks ? `Delete this project and its ${p._count.tasks} ${p._count.tasks === 1 ? "task" : "tasks"}?` : "Delete this project?"}</span>
                          <button type="button" className={`${app.btnGhost} ${roles.small} ${roles.dangerSolid}`} onClick={() => remove(p)} disabled={deleting}>
                            {deleting ? "Deleting…" : "Yes, delete"}
                          </button>
                          <button type="button" className={`${app.btnGhost} ${roles.small}`} onClick={() => setConfirmId(null)}>
                            Keep
                          </button>
                        </>
                      ) : (
                        <>
                          {canEdit(p) && (
                            <button type="button" className={users.link} onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`}>
                              Edit
                            </button>
                          )}
                          {canDelete && (
                            <button type="button" className={`${users.link} ${users.linkDanger}`} onClick={() => setConfirmId(p.id)} aria-label={`Delete ${p.name}`}>
                              Delete
                            </button>
                          )}
                        </>
                      )}
                      <Link href={`/projects/${p.id}`} className={styles.chevron} aria-label={`Open ${p.name}`} tabIndex={-1}>
                        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                          <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
