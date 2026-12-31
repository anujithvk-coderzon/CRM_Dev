"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { api, errorMessage } from "../../../_lib/api";
import { Can, RequirePermission } from "../../_components/Can";
import { can, useUser } from "../../_components/UserContext";
import { PlusIcon } from "../../_components/icons";
import app from "../../_components/app.module.css";
import EditUserDialog from "./_components/EditUserDialog";
import InviteDialog, { type InvitedUser } from "./_components/InviteDialog";
import styles from "./_components/users.module.css";

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

export default function UsersPage() {
  return (
    <RequirePermission permission="users.view">
      {/* Suspense: the view reads ?role= from the URL */}
      <Suspense fallback={null}>
        <UsersView />
      </Suspense>
    </RequirePermission>
  );
}

function UsersView() {
  const me = useUser()!; // RequirePermission renders this only after the user is loaded
  const roleFilter = useSearchParams().get("role"); // set when coming from a role's user count
  const [allUsers, setUsers] = useState<InvitedUser[] | null>(null);
  const users = allUsers && roleFilter ? allUsers.filter((u) => u.role.id === roleFilter) : allUsers;
  const filterName = allUsers?.find((u) => u.role.id === roleFilter)?.role.name;
  // Where a role badge leads: the role's edit page, or the roles list if they can only view roles.
  const roleHref = (id: string) => (can(me, "roles.edit") ? `/settings/roles/${id}` : can(me, "roles.view") ? "/settings/roles" : null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editing, setEditing] = useState<InvitedUser | null>(null);
  const [confirmBlock, setConfirmBlock] = useState<string | null>(null); // row asking "Block … ?"
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null); // row asking "Delete … ?"
  const [busy, setBusy] = useState<string | null>(null);

  const canEdit = can(me, "users.edit");
  const canBlock = can(me, "users.block");
  const canDelete = can(me, "users.delete");
  const hasActions = canEdit || canBlock || canDelete;

  // Replace one person in the list after a change.
  const replace = (user: InvitedUser) => setUsers((prev) => prev?.map((u) => (u.id === user.id ? { ...u, ...user } : u)) ?? prev);

  async function removeUser(u: InvitedUser) {
    setBusy(u.id);
    try {
      const res = await api.delete(`/users/${u.id}`);
      setUsers((prev) => prev?.filter((x) => x.id !== u.id) ?? prev);
      toast.success(typeof res.data?.message === "string" ? res.data.message : "Deleted");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
      setConfirmDelete(null);
    }
  }

  async function setBlocked(u: InvitedUser, block: boolean) {
    setBusy(u.id);
    try {
      const res = await api.put(`/users/${u.id}/${block ? "block" : "unblock"}`);
      replace(res.data?.user ?? { ...u, status: block ? "BLOCKED" : "ACTIVE" });
      toast.success(typeof res.data?.message === "string" ? res.data.message : block ? `${u.name} is blocked` : `${u.name} can sign in again`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
      setConfirmBlock(null);
    }
  }

  useEffect(() => {
    api
      .get("/users")
      .then((res) => setUsers(res.data.users))
      .catch(() => setUsers([]));
  }, []);

  return (
    <>
      <header className={app.pageHead}>
        <div>
          <p className={app.eyebrow}>Team</p>
          <h1 className={app.title}>Users</h1>
          <p className={app.sub}>Everyone who can sign in to this workspace, and the role that decides what they can do.</p>
        </div>
        <Can permission="users.invite">
          <div className={app.actions}>
            <button type="button" className={app.btn} onClick={() => setInviteOpen(true)}>
              <PlusIcon className={app.navIcon} />
              Invite user
            </button>
          </div>
        </Can>
      </header>

      {roleFilter && (
        <div className={styles.filterRow}>
          <span className={styles.filterChip}>
            Role: <strong>{filterName ?? "this role"}</strong>
            <Link href="/settings/users" className={styles.filterClear} aria-label="Show all users">
              ×
            </Link>
          </span>
          <span className={app.muted}>
            {users?.length ?? 0} {users?.length === 1 ? "person" : "people"}
          </span>
        </div>
      )}

      {!roleFilter && users && users.length > 0 && (
        <p className={styles.summary}>
          <span>
            <strong>{users.length}</strong> {users.length === 1 ? "person" : "people"}
          </span>
          <span>{users.filter((u) => u.status === "ACTIVE").length} active</span>
          {users.some((u) => u.status === "INVITED") && <span>{users.filter((u) => u.status === "INVITED").length} invited</span>}
          {users.some((u) => u.status === "BLOCKED") && <span>{users.filter((u) => u.status === "BLOCKED").length} blocked</span>}
        </p>
      )}

      {users === null ? (
        <div className={app.tableWrap} aria-busy="true" style={{ padding: "1.25rem" }}>
          <div className={app.skeleton} style={{ width: "45%" }} />
          <div className={app.skeleton} style={{ width: "65%", marginTop: 12 }} />
        </div>
      ) : (
        <div className={app.tableWrap}>
          <table className={`${app.table} ${styles.people}`}>
            <thead>
              <tr>
                <th scope="col">Person</th>
                <th scope="col">Role and branch</th>
                <th scope="col">Status</th>
                <th scope="col" className={styles.joined}>Joined</th>
                {hasActions && (
                  <th scope="col">
                    <span className={styles.srOnly}>Actions</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>
                    {/* invited people have no name yet, so their email leads */}
                    <span className={styles.person}>
                      <span className={styles.avatar} data-invited={u.status === "INVITED" || undefined} aria-hidden="true">
                        {initials(u.status === "INVITED" ? u.email : u.name)}
                      </span>
                      <span className={styles.who}>
                        <strong>
                          {u.status === "INVITED" ? u.email : u.name}
                          {u.id === me.id && <span className={styles.you}>You</span>}
                        </strong>
                        <span className={styles.email}>{u.status === "INVITED" ? "Invitation pending" : u.email}</span>
                      </span>
                    </span>
                  </td>
                  <td>
                    <span className={styles.roleCell}>
                    {roleHref(u.role.id) && !u.isOwner ? (
                      <Link href={roleHref(u.role.id)!} className={`${app.badge} ${styles.badgeLink}`} title={`Open the ${u.role.name} role`}>
                        {u.role.name}
                      </Link>
                    ) : (
                      <span className={app.badge}>{u.role.name}</span>
                    )}
                      <span className={styles.branch}>{u.isOwner ? "All branches" : u.branch?.name ?? "No branch"}</span>
                    </span>
                  </td>
                  <td>
                    {u.status === "INVITED" ? (
                      <span className={styles.statusInvited}>Invited</span>
                    ) : u.status === "ACTIVE" ? (
                      <span className={styles.statusActive}>Active</span>
                    ) : u.status === "BLOCKED" ? (
                      <span className={styles.statusBlocked}>Blocked</span>
                    ) : (
                      <span className={app.badge}>{u.status.charAt(0) + u.status.slice(1).toLowerCase()}</span>
                    )}
                    {u.accessExpiresAt && <span className={styles.until}>until {shortDate(u.accessExpiresAt)}</span>}
                  </td>
                  <td className={`${app.muted} ${styles.joined}`}>{shortDate(u.createdAt)}</td>
                  {hasActions && (
                    <td className={styles.actionsCell}>
                      {/* No actions on the owner or yourself */}
                      {!u.isOwner && u.id !== me.id && (
                        <div className={styles.rowActions}>
                          {confirmDelete === u.id ? (
                            <>
                              <span className={styles.confirmText}>
                                {u.status === "INVITED" ? "Cancel this invitation?" : `Delete ${u.name}? Their leads become unassigned.`}
                              </span>
                              <button type="button" className={`${app.btnGhost} ${styles.small} ${styles.dangerSolid}`} onClick={() => removeUser(u)} disabled={busy === u.id}>
                                {busy === u.id ? "Deleting…" : u.status === "INVITED" ? "Yes, cancel" : "Yes, delete"}
                              </button>
                              <button type="button" className={`${app.btnGhost} ${styles.small}`} onClick={() => setConfirmDelete(null)}>
                                Keep
                              </button>
                            </>
                          ) : confirmBlock === u.id ? (
                            <>
                              <span className={styles.confirmText}>Block {u.name}?</span>
                              <button type="button" className={`${app.btnGhost} ${styles.small} ${styles.dangerSolid}`} onClick={() => setBlocked(u, true)} disabled={busy === u.id}>
                                {busy === u.id ? "Blocking…" : "Yes, block"}
                              </button>
                              <button type="button" className={`${app.btnGhost} ${styles.small}`} onClick={() => setConfirmBlock(null)}>
                                Keep
                              </button>
                            </>
                          ) : (
                            <>
                              {canEdit && (
                                <button type="button" className={styles.link} onClick={() => setEditing(u)} aria-label={`Edit ${u.email}`}>
                                  Edit
                                </button>
                              )}
                              {canBlock && u.status === "ACTIVE" && (
                                <button type="button" className={`${styles.link} ${styles.linkDanger}`} onClick={() => { setConfirmDelete(null); setConfirmBlock(u.id); }} aria-label={`Block ${u.name}`}>
                                  Block
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  className={`${styles.link} ${styles.linkDanger}`}
                                  onClick={() => {
                                    setConfirmBlock(null);
                                    setConfirmDelete(u.id);
                                  }}
                                  aria-label={u.status === "INVITED" ? `Cancel invitation for ${u.email}` : `Delete ${u.name}`}
                                >
                                  {u.status === "INVITED" ? "Cancel invite" : "Delete"}
                                </button>
                              )}
                              {canBlock && u.status === "BLOCKED" && (
                                <button type="button" className={styles.link} onClick={() => setBlocked(u, false)} disabled={busy === u.id} aria-label={`Unblock ${u.name}`}>
                                  {busy === u.id ? "Unblocking…" : "Unblock"}
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <EditUserDialog user={editing} onClose={() => setEditing(null)} onSaved={replace} />

      <InviteDialog
        open={inviteOpen}
        inviterName={me.name}
        onClose={() => setInviteOpen(false)}
        onInvited={(user) => setUsers((prev) => [...(prev ?? []), user])}
      />
    </>
  );
}
