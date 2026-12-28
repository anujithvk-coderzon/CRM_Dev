"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { raiseToasts } from "../../../_components/AppToaster";
import { api, errorMessage } from "../../../_lib/api";
import app from "../../_components/app.module.css";
import dialog from "../../settings/users/_components/users.module.css";

type Props = { open: boolean; onClose: () => void; onCreated: (branch: { id: string; name: string }) => void };

// New branch: only its name. People are invited afterwards, into roles the owner has made.
export default function NewBranchDialog({ open, onClose, onCreated }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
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

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) return setError("Give the branch a name");

    setSaving(true);
    try {
      const clean = name.trim();
      const res = await api.post("/branches", { name: clean[0]!.toUpperCase() + clean.slice(1) }); // "kochi" → "Kochi"
      toast.success(res.data.message ?? "Branch created");
      setName("");
      onClose();
      onCreated(res.data.branch);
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
      aria-labelledby="branch-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <form className={dialog.form} onSubmit={handleSubmit} noValidate>
        <div className={dialog.head}>
          <div>
            <p className={dialog.eyebrow}>Branches</p>
            <h2 id="branch-title" className={dialog.title}>
              New branch
            </h2>
            <p className={dialog.headSub}>An office of your company, with its own team and leads.</p>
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
              <label htmlFor="branch-name" className={app.label}>
                Branch name
              </label>
              <input
                ref={nameRef}
                id="branch-name"
                className={`${app.input} ${error ? dialog.invalid : ""}`}
                placeholder="Kochi"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError("");
                }}
                aria-invalid={!!error}
                aria-describedby="branch-name-hint"
                autoComplete="off"
                maxLength={60}
              />
              {error ? (
                <p id="branch-name-hint" className={dialog.error}>
                  {error}
                </p>
              ) : (
                <p id="branch-name-hint" className={app.hint}>
                  Next, you’ll invite its people and choose a role for each.
                </p>
              )}
            </div>
          </div>
        </div>

        <div className={dialog.foot}>
          <button type="button" className={app.btnGhost} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={app.btn} disabled={saving}>
            {saving ? "Creating…" : "Create branch"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
