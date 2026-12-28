"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { raiseToasts } from "../../../../_components/AppToaster";
import { api, errorMessage } from "../../../../_lib/api";
import { assignableRoles, can, useUser } from "../../../_components/UserContext";
import app from "../../../_components/app.module.css";
import styles from "./users.module.css";

export type InvitedUser = {
  id: string;
  name: string;
  email: string;
  status: string;
  isOwner: boolean;
  createdAt: string;
  accessExpiresAt?: string | null;
  role: { id: string; name: string };
  branch?: { id: string; name: string } | null;
};
type Role = { id: string; name: string; description: string | null; permissions: string[] };
type Errors = { email?: string; roleId?: string };

type Props = {
  open: boolean;
  inviterName: string;
  branch?: { id: string; name: string } | null; // set when inviting from a branch card: the person joins that branch
  onClose: () => void;
  onInvited: (user: InvitedUser) => void;
};

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

// Invite a teammate: email + role on the left, the exact email they'll get on the right.
export default function InviteDialog({ open, inviterName, branch, onClose, onInvited }: Props) {
  const me = useUser();
  const ref = useRef<HTMLDialogElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const [roles, setRoles] = useState<Role[] | null>(null); // only the roles this user may give
  const [totalRoles, setTotalRoles] = useState(0); // all roles except Owner, to explain an empty list
  const [email, setEmail] = useState("");
  const [roleId, setRoleId] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [sending, setSending] = useState(false);

  // Open/close the native dialog (it handles focus and the Escape key for us).
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      raiseToasts(); // keep toasts above the dialog and its dimmed backdrop
      emailRef.current?.focus(); // start typing the email right away
    }
    if (!open && dialog.open) dialog.close();
  }, [open, me]);

  // Load the roles every time the dialog opens, so new roles (or a fixed permission) show up.
  useEffect(() => {
    if (!open) return;
    setRoles(null);
    api
      .get("/roles")
      .then((res) => {
        const all: Role[] = res.data.roles;
        setTotalRoles(all.filter((r) => r.name !== "Owner").length);
        setRoles(assignableRoles(me, all));
      })
      .catch((err) => {
        setRoles([]);
        toast.error(errorMessage(err));
      });
  }, [open]);

  function reset() {
    setEmail("");
    setRoleId("");
    setErrors({});
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const found: Errors = {};
    if (!isEmail(email)) found.email = "Enter a valid email";
    if (!roleId) found.roleId = "Pick a role";
    setErrors(found);
    if (Object.keys(found).length) return;

    setSending(true);
    try {
      const res = await api.post("/users/invite", { email: email.trim().toLowerCase(), roleId, ...(branch && { branchId: branch.id }) });
      toast.success(res.data.message);
      onInvited(res.data.user);
      reset();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSending(false);
    }
  }

  const role = roles?.find((r) => r.id === roleId);
  const noRoles = roles !== null && roles.length === 0;

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby="invite-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()} // click on the dark backdrop
    >
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <div className={styles.head}>
          <div>
            <p className={styles.eyebrow}>{branch ? "Branch" : "Team"}</p>
            <h2 id="invite-title" className={styles.title}>
              {branch ? `Invite people to ${branch.name}` : "Invite a teammate"}
            </h2>
          </div>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M2 2l10 10M12 2 2 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className={styles.body}>
          {/* Left: what the owner fills in */}
          <div className={styles.fields}>
            <div className={styles.group}>
              <label htmlFor="invite-email" className={app.label}>
                Email
              </label>
              <input
                ref={emailRef}
                id="invite-email"
                type="email"
                className={`${app.input} ${errors.email ? styles.invalid : ""}`}
                placeholder="name@company.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setErrors((prev) => ({ ...prev, email: undefined })); // hide the error once they fix it
                }}
                aria-invalid={!!errors.email}
                aria-describedby={errors.email ? "invite-email-error" : undefined}
                autoComplete="off"
              />
              {errors.email && (
                <p id="invite-email-error" className={styles.error}>
                  {errors.email}
                </p>
              )}
            </div>

            <div className={styles.group}>
              <label htmlFor="invite-role" className={app.label}>
                Role
              </label>
              <select
                id="invite-role"
                className={`${app.select} ${errors.roleId ? styles.invalid : ""}`}
                value={roleId}
                onChange={(e) => {
                  setRoleId(e.target.value);
                  setErrors((prev) => ({ ...prev, roleId: undefined }));
                }}
                disabled={!roles || noRoles}
                aria-invalid={!!errors.roleId}
                aria-describedby="invite-role-hint"
              >
                <option value="">{roles === null ? "Loading roles…" : "Choose a role"}</option>
                {roles?.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              {errors.roleId ? (
                <p id="invite-role-hint" className={styles.error}>
                  {errors.roleId}
                </p>
              ) : (
                <p id="invite-role-hint" className={app.hint}>
                  {role?.description || "The role decides what they can see and do."}
                </p>
              )}
            </div>

            {noRoles && (
              <div className={styles.notice}>
                {totalRoles === 0 ? (
                  <>
                    <strong>No roles yet</strong>
                    Every teammate joins with a role. Create a role first, then come back to invite people into it.
                  </>
                ) : (
                  <>
                    <strong>No roles you can give</strong>
                    You can only invite people into a role that has the same or fewer permissions than yours. Ask the owner to
                    invite them, or to create a suitable role.
                  </>
                )}
                {totalRoles === 0 && can(me, "roles.create") && (
                  <Link href="/settings/roles/new" className={styles.noticeLink} onClick={onClose}>
                    Create a role →
                  </Link>
                )}
              </div>
            )}
          </div>

          {/* Right: the email they will receive, filled in live */}
          <section className={styles.preview} aria-label="Email preview">
            <p className={styles.previewLabel}>Email preview</p>
            <dl className={styles.envelope}>
              <dt>To</dt>
              <dd>{email.trim() ? email.trim() : <span className={styles.blank}>name@company.com</span>}</dd>
              <dt>Subject</dt>
              <dd>{inviterName} invited you to join the CRM</dd>
            </dl>
            <div className={styles.letter}>
              <p>Hi,</p>
              <p>
                <strong>{inviterName}</strong> has invited you to join the team on the CRM as{" "}
                {role ? (
                  <mark key={role.id} className={styles.fill}>
                    {role.name}
                  </mark>
                ) : (
                  <span className={styles.blank}>a role you choose</span>
                )}
                .
              </p>
              <p>Accept the invitation to set your name and password.</p>
              <span className={styles.fakeBtn} aria-hidden="true">
                Accept invitation
              </span>
              <p className={styles.small}>
                This link works once and expires in 48 hours. If you weren’t expecting this invitation, you can ignore this
                email.
              </p>
            </div>
          </section>
        </div>

        <div className={styles.foot}>
          <button type="button" className={app.btnGhost} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={app.btn} disabled={sending || noRoles || roles === null}>
            {sending ? "Sending…" : "Send invitation"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
