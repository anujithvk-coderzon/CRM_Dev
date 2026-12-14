"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { raiseToasts } from "../../../_components/AppToaster";
import { api, errorMessage } from "../../../_lib/api";
import app from "../../_components/app.module.css";
import type { Lead } from "./LeadDrawer";
import styles from "./leads.module.css";

export type FormField = { id: string; label: string; key: string; type: string; required: boolean; options: string[]; placeholder: string | null };

type Props = {
  open: boolean;
  formId: string;
  formName: string;
  fields: FormField[];
  onClose: () => void;
  onAdded: (lead: Lead | null) => void; // null when the server didn't send the lead back
  editing?: Lead | null; // given = edit this lead's details instead of adding one
};

const INPUT_TYPE: Record<string, string> = { EMAIL: "email", PHONE: "tel", NUMBER: "number", DATE: "date" };

// Add a lead by hand (phone call, walk-in, WhatsApp), or fix one's details: the form's own fields as inputs.
export default function NewLeadDrawer({ open, formId, formName, fields, onClose, onAdded, editing }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [missing, setMissing] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setValues(editing ? Object.fromEntries(Object.entries(editing.data).map(([k, v]) => [k, typeof v === "boolean" ? v : String(v ?? "")])) : {});
      setMissing([]);
      dialog.showModal();
      raiseToasts();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (key: string, value: string | boolean) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setMissing((prev) => prev.filter((k) => k !== key));
  };

  async function save(e: FormEvent) {
    e.preventDefault();
    const empty = fields.filter((f) => f.required && f.type !== "CHECKBOX" && !String(values[f.key] ?? "").trim()).map((f) => f.key);
    setMissing(empty);
    if (empty.length) {
      document.getElementById(`lead-${empty[0]}`)?.focus();
      return;
    }
    // Send only filled values, trimmed.
    const data: Record<string, string | boolean> = {};
    for (const f of fields) {
      const v = values[f.key];
      if (typeof v === "boolean") data[f.key] = v;
      else if (v && v.trim()) data[f.key] = v.trim();
    }

    setSaving(true);
    try {
      if (editing) {
        const res = await api.put(`/leads/${editing.id}`, { data });
        toast.success("Lead updated");
        onAdded(res.data?.lead ?? { ...editing, data });
        onClose();
        return;
      }
      const res = await api.post(`/forms/${formId}/leads`, { data });
      // Say what the server confirmed: "Lead added" only if it sent the saved lead back.
      toast.success(typeof res.data?.message === "string" ? res.data.message : res.data?.lead ? "Lead added" : "Sent to the server");
      onAdded(res.data?.lead ?? null);
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={ref}
      className={styles.drawer}
      aria-labelledby="new-lead-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <form className={styles.drawerInner} onSubmit={save} noValidate>
        <div className={styles.drawerHead}>
          <div>
            <p className={styles.drawerEyebrow}>{formName}</p>
            <h2 id="new-lead-title" className={styles.drawerTitle}>
              {editing ? "Edit lead" : "New lead"}
            </h2>
            <p className={styles.drawerMeta}>{editing ? "Fix or fill in this lead's details." : "For leads that came in by phone, walk-in or message."}</p>
          </div>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M2 2l10 10M12 2 2 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className={styles.newLeadFields}>
          {fields.map((f, i) => {
            const id = `lead-${f.key}`;
            const isMissing = missing.includes(f.key);
            const common = {
              id,
              autoFocus: i === 0,
              "aria-invalid": isMissing || undefined,
              "aria-describedby": isMissing ? `${id}-error` : undefined,
            };
            return (
              <div key={f.id} className={styles.builderGroup}>
                {f.type !== "CHECKBOX" && (
                  <label htmlFor={id} className={app.label}>
                    {f.label}
                    {f.required && <span className={styles.reqStar}> *</span>}
                  </label>
                )}
                {f.type === "TEXTAREA" ? (
                  <textarea
                    {...common}
                    className={`${app.textarea} ${isMissing ? styles.invalid : ""}`}
                    placeholder={f.placeholder ?? undefined}
                    value={String(values[f.key] ?? "")}
                    onChange={(e) => set(f.key, e.target.value)}
                  />
                ) : f.type === "SELECT" ? (
                  <select
                    {...common}
                    className={`${app.select} ${isMissing ? styles.invalid : ""}`}
                    value={String(values[f.key] ?? "")}
                    onChange={(e) => set(f.key, e.target.value)}
                  >
                    <option value="">{f.placeholder ?? "Choose…"}</option>
                    {f.options.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                ) : f.type === "CHECKBOX" ? (
                  <label className={app.check}>
                    <input id={id} type="checkbox" checked={values[f.key] === true} onChange={(e) => set(f.key, e.target.checked)} />
                    {f.label}
                  </label>
                ) : (
                  <input
                    {...common}
                    type={INPUT_TYPE[f.type] ?? "text"}
                    className={`${app.input} ${isMissing ? styles.invalid : ""}`}
                    placeholder={f.placeholder ?? undefined}
                    value={String(values[f.key] ?? "")}
                    onChange={(e) => set(f.key, e.target.value)}
                  />
                )}
                {isMissing && (
                  <p id={`${id}-error`} className={styles.fieldError}>
                    {f.label} is required
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className={styles.drawerFoot}>
          <button type="button" className={styles.navBtn} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={app.btn} disabled={saving}>
            {saving ? "Saving…" : editing ? "Save changes" : "Add lead"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
