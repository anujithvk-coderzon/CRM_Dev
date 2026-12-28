"use client";

import axios from "axios";
import { useEffect, useRef, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { raiseToasts } from "../../../../_components/AppToaster";
import { api, errorMessage } from "../../../../_lib/api";
import { assignableRoles, useUser } from "../../../_components/UserContext";
import app from "../../../_components/app.module.css";
import type { InvitedUser } from "./InviteDialog";
import styles from "./users.module.css";

type Role = { id: string; name: string; description: string | null; permissions: string[] };
type Errors = { name?: string; roleId?: string; accessExpiresAt?: string };

type Props = {
  user: InvitedUser | null; // the person being edited; null = closed
  onClose: () => void;
  onSaved: (user: InvitedUser) => void;
};

const toDateInput = (iso?: string | null) => (iso ? iso.slice(0, 10) : "");
const today = () => new Date().toISOString().slice(0, 10);

// Edit one person: name, role, and an optional date their access ends.
export default function EditUserDialog({ user, onClose, onSaved }: Props) {
  const me = useUser();
  const ref = useRef<HTMLDialogElement>(null);
  const [roles, setRoles] = useState<Role[] | null>(null);
  const [lockedRole, setLockedRole] = useState<string | null>(null); // their current role, if it's above yours
  const [name, setName] = useState("");
  const [roleId, setRoleId] = useState("");
  const [expires, setExpires] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const invited = user?.status === "INVITED";

  // Fill the form with the person's current details each time it opens.
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (user) {
      setName(user.name);
      setRoleId(user.role.id);
      setExpires(toDateInput(user.accessExpiresAt));
      setErrors({});
      if (!dialog.open) {
        dialog.showModal();
        raiseToasts();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [user, me]);

  // Load the roles every time the dialog opens, so new roles show up.
  useEffect(() => {
    if (!user) return;
    setRoles(null);
    api
      .get("/roles")
      .then((res) => {
        const all: Role[] = res.data.roles;
        const allowed = assignableRoles(me, all);
        // Keep their current role in the list (marked) even if it's above yours, so the form shows the truth.
        const current = all.find((r) => r.id === user.role.id);
        setRoles(current && !allowed.some((r) => r.id === current.id) ? [current, ...allowed] : allowed);
        setLockedRole(current && !allowed.some((r) => r.id === current.id) ? current.id : null);
      })
      .catch((err) => {
        setRoles([]);
        toast.error(errorMessage(err));
      });
  }, [user]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    const found: Errors = {};
    if (!invited) {
      if (name.trim().length < 2) found.name = "Name must be at least 2 characters";
      else if (!/^[A-Za-z .]+$/.test(name.trim())) found.name = "Name can only contain letters, spaces and dots";
    }
    if (!roleId) found.roleId = "Pick a role";
    if (expires && expires < today()) found.accessExpiresAt = "Pick today or a later date";
    setErrors(found);
    if (Object.keys(found).length) return;

    setSaving(true);
    try {
      const body = {
        name: invited ? undefined : name.trim(),
        roleId,
        accessExpiresAt: expires ? new Date(`${expires}T23:59:59`).toISOString() : null, // end of that day; null = no end date
      };
      const res = await api.put(`/users/${user.id}`, body);
      const role = roles?.find((r) => r.id === roleId);
      onSaved(res.data?.user ?? { ...user, name: body.name ?? user.name, role: role ? { id: role.id, name: role.name } : user.role, accessExpiresAt: body.accessExpiresAt });
      toast.success(typeof res.data?.message === "string" ? res.data.message : "Saved");
      onClose();
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.data?.errors) {
        const next: Errors = {};
        for (const item of err.response.data.errors as { field: keyof Errors; message: string }[]) next[item.field] ??= item.message;
        setErrors(next);
      }
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={ref}
      className={`${styles.dialog} ${styles.dialogNarrow}`}
      aria-labelledby="edit-user-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <form className={styles.form} onSubmit={save} noValidate>
        <div className={styles.head}>
          <div>
            <p className={styles.eyebrow}>Team</p>
            <h2 id="edit-user-title" className={styles.title}>
              Edit {invited ? "invitation" : user?.name}
            </h2>
            <p className={styles.headSub}>{user?.email}</p>
          </div>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M2 2l10 10M12 2 2 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className={`${styles.body} ${styles.bodySingle}`}>
          <div className={styles.fields}>
            <div className={styles.group}>
              <label htmlFor="edit-name" className={app.label}>
                Name
              </label>
              <input
                id="edit-name"
                className={`${app.input} ${errors.name ? styles.invalid : ""}`}
                value={invited ? "" : name}
                placeholder={invited ? "They’ll choose it when they accept" : undefined}
                onChange={(e) => {
                  setName(e.target.value);
                  setErrors((prev) => ({ ...prev, name: undefined }));
                }}
                disabled={invited}
                aria-invalid={!!errors.name}
                aria-describedby={errors.name ? "edit-name-error" : undefined}
              />
              {errors.name && (
                <p id="edit-name-error" className={styles.error}>
                  {errors.name}
                </p>
              )}
            </div>

            <div className={styles.group}>
              <label htmlFor="edit-role" className={app.label}>
                Role
              </label>
              <select
                id="edit-role"
                className={`${app.select} ${errors.roleId ? styles.invalid : ""}`}
                value={roleId}
                onChange={(e) => {
                  setRoleId(e.target.value);
                  setErrors((prev) => ({ ...prev, roleId: undefined }));
                }}
                disabled={!roles}
              >
                {roles === null && <option value={roleId}>Loading roles…</option>}
                {roles?.map((r) => (
                  <option key={r.id} value={r.id} disabled={r.id === lockedRole}>
                    {r.id === lockedRole ? `${r.name} (current, above your permissions)` : r.name}
                  </option>
                ))}
              </select>
              {errors.roleId ? (
                <p className={styles.error}>{errors.roleId}</p>
              ) : (
                <p className={app.hint}>{roles?.find((r) => r.id === roleId)?.description || "The role decides what they can see and do."}</p>
              )}
            </div>

            <div className={styles.group}>
              <div className={styles.labelRow}>
                <label htmlFor="edit-expires" className={app.label}>
                  Access until <span className={app.muted}>(optional)</span>
                </label>
                {expires && (
                  <button type="button" className={styles.textBtn} onClick={() => setExpires("")}>
                    No end date
                  </button>
                )}
              </div>
              <input
                id="edit-expires"
                type="date"
                min={today()}
                className={`${app.input} ${errors.accessExpiresAt ? styles.invalid : ""}`}
                value={expires}
                onChange={(e) => {
                  setExpires(e.target.value);
                  setErrors((prev) => ({ ...prev, accessExpiresAt: undefined }));
                }}
                aria-describedby="edit-expires-hint"
              />
              <p id="edit-expires-hint" className={errors.accessExpiresAt ? styles.error : app.hint}>
                {errors.accessExpiresAt ?? (expires ? "They can’t sign in after this day." : "Leave empty for no end date — useful for interns or contractors.")}
              </p>
            </div>
          </div>
        </div>

        <div className={styles.foot}>
          <button type="button" className={app.btnGhost} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={app.btn} disabled={saving || roles === null}>
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
