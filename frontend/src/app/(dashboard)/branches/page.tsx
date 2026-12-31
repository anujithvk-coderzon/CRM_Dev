"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import toast from "react-hot-toast";
import { api, errorMessage } from "../../_lib/api";
import { useBranch } from "../_components/BranchContext";
import { PlusIcon } from "../_components/icons";
import { can, useUser } from "../_components/UserContext";
import app from "../_components/app.module.css";
import InviteDialog from "../settings/users/_components/InviteDialog";
import NewBranchDialog from "./_components/NewBranchDialog";
import styles from "./_components/branches.module.css";

// [["Branch manager", 1], ["Sales executive", 3]]: the branch's people, counted by role.
function peopleByRole(users: { role: { name: string } }[]) {
  const counts = new Map<string, number>();
  for (const u of users) counts.set(u.role.name, (counts.get(u.role.name) ?? 0) + 1);
  return [...counts];
}

const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
const since = (iso?: string) => (iso ? `Since ${new Date(iso).toLocaleDateString(undefined, { month: "short", year: "numeric" })}` : "");
const plural = (n: number, one: string, many: string) => `${n === 1 ? one : many}`;

// The company's front door for the owner: every branch as a card. Open one to work inside it.
export default function BranchesPage() {
  const me = useUser();
  const router = useRouter();
  const { branches, setBranch, reloadBranches } = useBranch();
  const [creating, setCreating] = useState(false);
  const [inviteTo, setInviteTo] = useState<{ id: string; name: string } | null>(null); // the branch people are being invited to
  const [confirmId, setConfirmId] = useState<string | null>(null); // card waiting for "Yes, delete"
  const [moveTo, setMoveTo] = useState(""); // where its people and leads go
  const [deleting, setDeleting] = useState(false);

  if (!me) return null; // still loading /auth/me
  if (!can(me, "branches.management")) {
    return (
      <div className={app.empty}>
        <p className={app.emptyTitle}>No access</p>
        <p className={app.emptyText}>Your role can’t see other branches. Ask the owner if you need it.</p>
      </div>
    );
  }

  const canInvite = can(me, "users.invite");
  const asking = branches.find((b) => b.id === confirmId); // the branch waiting for "Yes, delete"
  const inUse = asking ? asking._count.users + asking._count.leads : 0;

  async function remove() {
    if (!asking) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/branches/${asking.id}`, { data: inUse > 0 ? { moveToBranchId: moveTo } : {} });
      toast.success(typeof res.data?.message === "string" ? res.data.message : `${asking.name} deleted`);
      setConfirmId(null);
      reloadBranches();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  function enter(id: string) {
    setBranch(id); // from here on, every page shows this branch
    router.push("/home");
  }

  return (
    <>
      <header className={app.pageHead}>
        <div>
          <p className={app.eyebrow}>Company</p>
          <h1 className={app.title}>Branches</h1>
          <p className={app.sub}>Open a branch to work with its leads and people.</p>
        </div>
        {me.isOwner && (
          <div className={app.actions}>
            <button type="button" className={app.btn} onClick={() => setCreating(true)}>
              <PlusIcon className={styles.btnIcon} />
              New branch
            </button>
          </div>
        )}
      </header>

      {branches.length > 0 && (
        <p className={styles.summary}>
          <span>
            <strong>{branches.length}</strong> {plural(branches.length, "branch", "branches")}
          </span>
          <span>
            {branches.reduce((n, b) => n + b._count.users, 0)} people
          </span>
          <span>
            {branches.reduce((n, b) => n + b._count.leads, 0)} leads
          </span>
        </p>
      )}

      {branches.length === 0 ? (
        <div className={app.empty}>
          <p className={app.emptyTitle}>No branches yet</p>
          <p className={app.emptyText}>
            {me.isOwner ? "Create your first branch, then invite its people." : "The owner hasn’t created any branches yet."}
          </p>
        </div>
      ) : (
        <ul className={styles.grid}>
          {branches.map((b) => (
            <li key={b.id} className={styles.card}>
              <div className={styles.head}>
                <span className={styles.mark} aria-hidden="true">
                  {initials(b.name)}
                </span>
                <div>
                  <h2 className={styles.name}>
                    {/* the whole card opens the branch; this button is its accessible name */}
                    <button type="button" className={styles.enter} onClick={() => enter(b.id)}>
                      {b.name}
                    </button>
                  </h2>
                  <p className={styles.since}>{since(b.createdAt)}</p>
                </div>
              </div>

              <dl className={styles.counts}>
                <div>
                  <dt>People</dt>
                  <dd>{b._count.users}</dd>
                </div>
                <div>
                  <dt>Leads</dt>
                  <dd>{b._count.leads}</dd>
                </div>
              </dl>
              {b.users?.length ? (
                <ul className={styles.roles}>
                  {peopleByRole(b.users).map(([role, n]) => (
                    <li key={role}>
                      {role} <b>{n}</b>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.nobody}>No one invited yet</p>
              )}

              {confirmId === b.id ? (
                // People and leads are never deleted with their branch: they move first.
                <div className={styles.confirm}>
                  {inUse === 0 ? (
                    <p className={styles.confirmText}>Delete {b.name}?</p>
                  ) : branches.length === 1 ? (
                    <p className={styles.confirmText}>This branch has people or leads. Create another branch to move them to first.</p>
                  ) : (
                    <>
                      <label className={styles.confirmText} htmlFor={`move-${b.id}`}>
                        Move its {b._count.users} people and {b._count.leads} leads to
                      </label>
                      <select id={`move-${b.id}`} className={app.input} value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
                        <option value="">Choose a branch</option>
                        {branches
                          .filter((x) => x.id !== b.id)
                          .map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.name}
                            </option>
                          ))}
                      </select>
                    </>
                  )}
                  <div className={styles.confirmActions}>
                    {(inUse === 0 || branches.length > 1) && (
                      <button type="button" className={styles.danger} onClick={remove} disabled={deleting || (inUse > 0 && !moveTo)}>
                        {deleting ? "Deleting…" : inUse > 0 ? "Move & delete" : "Yes, delete"}
                      </button>
                    )}
                    <button type="button" className={styles.cancel} onClick={() => setConfirmId(null)}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className={styles.foot}>
                  <span className={styles.footActions}>
                    {canInvite && (
                      <button type="button" className={styles.invite} onClick={() => setInviteTo(b)} aria-label={`Invite people to ${b.name}`}>
                        Invite people
                      </button>
                    )}
                    {me.isOwner && (
                      <button
                        type="button"
                        className={styles.delete}
                        onClick={() => {
                          setConfirmId(b.id);
                          setMoveTo("");
                        }}
                        aria-label={`Delete ${b.name}`}
                      >
                        Delete
                      </button>
                    )}
                  </span>
                  <span className={styles.open} aria-hidden="true">
                    Open →
                  </span>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <NewBranchDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(branch) => {
          reloadBranches();
          if (canInvite) setInviteTo(branch); // straight on to the next step: its people
        }}
      />
      <InviteDialog open={!!inviteTo} inviterName={me.name} branch={inviteTo} onClose={() => setInviteTo(null)} onInvited={reloadBranches} />
    </>
  );
}
