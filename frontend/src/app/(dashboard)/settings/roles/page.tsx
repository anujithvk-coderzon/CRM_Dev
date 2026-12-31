"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { api, errorMessage } from "../../../_lib/api";
import { Can, RequirePermission } from "../../_components/Can";
import { assignableRoles, can, roleLock, useUser } from "../../_components/UserContext";
import app from "../../_components/app.module.css";
import CoverageStrip from "./_components/CoverageStrip";
import { choiceCount, choicesOn, OWNER, type PermissionModule, type Role } from "./_components/permissions";
import styles from "./_components/roles.module.css";

export default function RolesPage() {
  return (
    <RequirePermission permission="roles.view">
      <RolesList />
    </RequirePermission>
  );
}

function RolesList() {
  const user = useUser();
  const [roles, setRoles] = useState<Role[] | null>(null);
  const [modules, setModules] = useState<PermissionModule[]>([]);
  const [confirmId, setConfirmId] = useState<string | null>(null); // row waiting for "Yes, delete"
  const [moveTo, setMoveTo] = useState(""); // where people go when their role is deleted
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    api
      .get("/roles")
      .then((res) => setRoles(res.data.roles))
      .catch((err) => {
        setRoles([]);
        toast.error(errorMessage(err));
      });
    api.get("/roles/permissions").then((res) => setModules(res.data.modules)).catch(() => {});
  }, []);

  function askDelete(role: Role) {
    setConfirmId(role.id);
    setMoveTo("");
  }

  async function remove(role: Role) {
    const inBranch = role._count?.users ?? 0;
    const people = role.totalUsers ?? inBranch; // deleting a role moves everyone who has it, in every branch
    if (people > 0 && !moveTo) {
      toast.error("Choose a role to move them to");
      return;
    }
    setDeleting(true);
    try {
      const res = await api.delete(`/roles/${role.id}`, { data: people > 0 ? { moveToRoleId: moveTo } : {} });
      // Remove the role; the people now count under the role they moved to.
      setRoles((prev) =>
        prev!
          .filter((r) => r.id !== role.id)
          .map((r) => (r.id === moveTo ? { ...r, _count: { users: (r._count?.users ?? 0) + inBranch }, totalUsers: (r.totalUsers ?? 0) + people } : r)),
      );
      toast.success(typeof res.data?.message === "string" ? res.data.message : `“${role.name}” deleted`);
      setConfirmId(null);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  }


  const total = modules.reduce((sum, m) => sum + choiceCount(m), 0);
  const countOf = (role: Role) => modules.reduce((sum, m) => sum + choicesOn(role.permissions, m), 0);
  const onlyOwner = roles !== null && roles.every((r) => r.name === OWNER);

  return (
    <>
      <header className={app.pageHead}>
        <div>
          <p className={app.eyebrow}>Team</p>
          <h1 className={app.title}>Roles &amp; permissions</h1>
          <p className={app.sub}>A role is a set of permissions. Every teammate has one, and sees only what it allows.</p>
        </div>
        <Can permission="roles.create">
          <div className={app.actions}>
            <Link href="/settings/roles/new" className={app.btn}>
              New role
            </Link>
          </div>
        </Can>
      </header>

      {roles === null ? (
        <div className={app.tableWrap} aria-busy="true" style={{ padding: "1.25rem" }}>
          <div className={app.skeleton} style={{ width: "40%" }} />
          <div className={app.skeleton} style={{ width: "60%", marginTop: 12 }} />
        </div>
      ) : (
        <div className={app.tableWrap}>
          <table className={`${app.table} ${app.cards}`}>
            <thead>
              <tr>
                <th scope="col">Role</th>
                <th scope="col">Access by module</th>
                <th scope="col">Permissions</th>
                <th scope="col">Users</th>
                <th scope="col">
                  <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
                    Actions
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {roles.map((role) => {
                const isOwner = role.name === OWNER;
                const users = role._count?.users ?? 0;
                const everyone = role.totalUsers ?? users; // across every branch: what a delete has to move
                return (
                  <tr key={role.id}>
                    <td>
                      <div className={styles.roleName}>
                        <strong>{role.name}</strong>
                        {isOwner && <span className={styles.lock}>Built in</span>}
                      </div>
                      {(role.description || isOwner) && (
                        <p className={app.hint}>{isOwner ? "Full access. Can't be changed or deleted." : role.description}</p>
                      )}
                    </td>
                    <td>{modules.length > 0 && <CoverageStrip modules={modules} selected={role.permissions} />}</td>
                    <td data-label="Permissions" className={styles.count}>{isOwner ? "All" : total ? `${countOf(role)} / ${total}` : role.permissions.length}</td>
                    <td data-label="People" className={app.num}>
                      {users > 0 && !isOwner && can(user, "users.view") ? (
                        <Link href={`/settings/users?role=${role.id}`} className={styles.countLink} title={`See the ${users} ${users === 1 ? "person" : "people"} with this role`}>
                          {users}
                        </Link>
                      ) : (
                        users
                      )}
                    </td>
                    <td>
                      {!isOwner && roleLock(user, role) && (can(user, "roles.edit") || can(user, "roles.delete")) && (
                        // Can't edit your own role or one above you: say why instead of showing buttons
                        <div className={styles.rowActions}>
                          <span className={styles.lockNote}>{roleLock(user, role)}</span>
                        </div>
                      )}
                      {!isOwner && !roleLock(user, role) && (
                        <div className={styles.rowActions}>
                          {confirmId === role.id ? (
                            everyone > 0 ? (
                              // People still have this role: pick where they go, then delete.
                              <>
                                <label className={styles.confirmText} htmlFor={`move-${role.id}`}>
                                  Move {everyone} {everyone === 1 ? "person" : "people"}
                                  {everyone > users ? " (all branches)" : ""} to
                                </label>
                                <select
                                  id={`move-${role.id}`}
                                  className={`${app.select} ${styles.moveSelect}`}
                                  value={moveTo}
                                  onChange={(e) => setMoveTo(e.target.value)}
                                >
                                  <option value="">Choose a role</option>
                                  {assignableRoles(user, roles).filter((r) => r.id !== role.id).map((r) => (
                                    <option key={r.id} value={r.id}>
                                      {r.name}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  className={`${app.btnGhost} ${styles.small} ${styles.dangerSolid}`}
                                  onClick={() => remove(role)}
                                  disabled={!moveTo || deleting}
                                >
                                  {deleting ? "Moving…" : "Move & delete"}
                                </button>
                                <button type="button" className={`${app.btnGhost} ${styles.small}`} onClick={() => setConfirmId(null)}>
                                  Keep
                                </button>
                              </>
                            ) : (
                              <>
                                <span className={styles.confirmText}>Delete this role?</span>
                                <button type="button" className={`${app.btnGhost} ${styles.small} ${styles.dangerSolid}`} onClick={() => remove(role)} disabled={deleting}>
                                  {deleting ? "Deleting…" : "Yes, delete"}
                                </button>
                                <button type="button" className={`${app.btnGhost} ${styles.small}`} onClick={() => setConfirmId(null)}>
                                  Keep
                                </button>
                              </>
                            )
                          ) : (
                            <>
                              <Can permission="roles.edit">
                                <Link href={`/settings/roles/${role.id}`} className={`${app.btnGhost} ${styles.small}`}>
                                  Edit
                                </Link>
                              </Can>
                              <Can permission="roles.delete">
                                <button
                                  type="button"
                                  className={`${app.btnGhost} ${styles.small} ${styles.danger}`}
                                  onClick={() => askDelete(role)}
                                  aria-label={`Delete ${role.name}`}
                                >
                                  Delete
                                </button>
                              </Can>
                            </>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {onlyOwner && (
        <div className={`${app.empty} ${styles.hintBlock}`}>
          <p className={app.emptyTitle}>Create your first role</p>
          <p className={app.emptyText}>
            Think about the jobs in your team, like Sales Executive, Telecaller or Manager. Each becomes a role, and you
            invite people into it.
          </p>
          {can(user, "roles.create") && (
            <Link href="/settings/roles/new" className={app.btn}>
              New role
            </Link>
          )}
        </div>
      )}
    </>
  );
}
