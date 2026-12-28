"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { api, errorMessage } from "../../../_lib/api";
import app from "../../_components/app.module.css";
import type { Lead } from "./LeadDrawer";
import styles from "./leads.module.css";

// The lead's next open follow-up (the backend sends only the earliest one).
export type Activity = { id: string; type: "CALL" | "MEETING" | "TASK"; note: string | null; dueAt: string };

const TYPES = [
  ["CALL", "Call"],
  ["MEETING", "Meeting"],
  ["TASK", "Task"],
] as const;

// "Today, 11:00" / "Tomorrow, 11:00" / "Thu 12 Dec, 11:00", in the user's own time zone.
export function when(iso: string) {
  const d = new Date(iso);
  const time = d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  const day = new Date(d).setHours(0, 0, 0, 0);
  const today = new Date().setHours(0, 0, 0, 0);
  const diff = Math.round((day - today) / 86400000);
  if (diff === 0) return `Today, ${time}`;
  if (diff === 1) return `Tomorrow, ${time}`;
  if (diff === -1) return `Yesterday, ${time}`;
  return `${d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}, ${time}`;
}

// A Date as the value a datetime-local input expects (local time, no seconds).
export const toInput = (d: Date) => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

// One-tap times; "10:00 on day N" for the later ones.
export function quickPicks() {
  const inTwoHours = new Date(Date.now() + 2 * 3600000);
  inTwoHours.setMinutes(inTwoHours.getMinutes() < 30 ? 30 : 60, 0, 0);
  const at10 = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setHours(10, 0, 0, 0);
    return d;
  };
  return [
    ["In 2 hours", inTwoHours],
    ["Tomorrow 10:00", at10(1)],
    ["In 3 days", at10(3)],
    ["Next week", at10(7)],
  ] as const;
}

type Props = {
  lead: Lead;
  canEdit: boolean;
  onUpdated: (lead: Lead) => void;
};

export default function FollowUp({ lead, canEdit, onUpdated }: Props) {
  const next = lead.activities?.[0] ?? null;
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null); // set = the form edits this follow-up
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmDone, setConfirmDone] = useState(false);
  const [type, setType] = useState<Activity["type"]>("CALL");
  const [due, setDue] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const noteId = useId();
  const dueId = useId();

  // Another lead: start over.
  useEffect(() => {
    setAdding(false);
    setConfirmDelete(false);
    setConfirmDone(false);
  }, [lead.id]);

  function open() {
    setEditingId(null);
    setType("CALL");
    setDue(toInput(quickPicks()[1][1])); // tomorrow 10:00: the most common answer to "call me later"
    setNote("");
    setAdding(true);
  }

  function edit() {
    if (!next) return;
    setEditingId(next.id);
    setType(next.type);
    // An overdue one is being rescheduled, so offer tomorrow 10:00 instead of the past time.
    setDue(toInput(new Date(next.dueAt).getTime() > Date.now() ? new Date(next.dueAt) : quickPicks()[1][1]));
    setNote(next.note ?? "");
    setConfirmDelete(false);
    setAdding(true);
  }

  async function remove() {
    if (!next) return;
    setSaving(true);
    try {
      const res = await api.delete(`/activities/${next.id}`);
      const after: Activity | null = res.data.next;
      onUpdated({ ...lead, activities: after ? [after] : [] });
      toast.success("Follow-up deleted");
      setConfirmDelete(false);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!due) return toast.error("Pick a date and time");
    setSaving(true);
    try {
      if (editingId) {
        const res = await api.put(`/activities/${editingId}`, { type, note, dueAt: new Date(due).toISOString() });
        const after: Activity | null = res.data.next;
        onUpdated({ ...lead, activities: after ? [after] : [] });
        toast.success(`Follow-up updated · ${when(new Date(due).toISOString())}`);
        setAdding(false);
        return;
      }
      const res = await api.post(`/leads/${lead.id}/activities`, {
        type,
        note,
        dueAt: new Date(due).toISOString(), // the server stores UTC
      });
      const created: Activity = res.data.activity;
      // Keep showing whichever open follow-up comes first.
      const first = next && new Date(next.dueAt) <= new Date(created.dueAt) ? next : created;
      onUpdated({ ...lead, activities: [first] });
      toast.success(`Follow-up set · ${when(created.dueAt)}`);
      setAdding(false);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function done() {
    if (!next) return;
    setSaving(true);
    try {
      const res = await api.put(`/activities/${next.id}/done`);
      const after: Activity | null = res.data.next;
      onUpdated({ ...lead, activities: after ? [after] : [] });
      toast.success(after ? `Completed · next follow-up: ${when(after.dueAt)}` : "Completed · no follow-up left");
      setConfirmDone(false);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const overdue = !!next && new Date(next.dueAt).getTime() < Date.now();
  const typeLabel = next ? TYPES.find(([t]) => t === next.type)?.[1] : "";

  return (
    <section className={styles.followUp} data-state={overdue ? "overdue" : next ? "set" : "none"} aria-labelledby={`${noteId}-label`}>
      <p id={`${noteId}-label`} className={styles.pipelineLabel}>
        Next follow-up
      </p>

      {!adding && (
        <div className={styles.fuRow}>
          {next ? (
            <div className={styles.fuInfo}>
              <p className={styles.fuWhen}>
                {overdue && <span className={styles.fuOverdue}>Overdue · </span>}
                {typeLabel} · {when(next.dueAt)}
              </p>
              {next.note && <p className={styles.fuNote}>{next.note}</p>}
            </div>
          ) : (
            <p className={styles.fuEmpty}>No follow-up yet{canEdit ? ". Set one after you talk to them." : ""}</p>
          )}
          {canEdit && !confirmDelete && !confirmDone && (
            <div className={styles.fuActions}>
              {next && (
                <>
                  <button type="button" className={styles.fuDone} onClick={() => setConfirmDone(true)} disabled={saving}>
                    ✓ Mark as done
                  </button>
                  <button type="button" className={styles.fuIcon} onClick={edit} disabled={saving} aria-label="Edit follow-up" title="Edit">
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M10.5 2.5l3 3L6 13H3v-3l7.5-7.5Z" />
                    </svg>
                  </button>
                  <button type="button" className={styles.fuIcon} data-danger onClick={() => setConfirmDelete(true)} disabled={saving} aria-label="Delete follow-up" title="Delete">
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5" />
                    </svg>
                  </button>
                </>
              )}
              <button type="button" className={styles.propAction} onClick={open} disabled={saving}>
                {next ? "+ Add" : "+ Schedule"}
              </button>
            </div>
          )}
          {confirmDone && (
            <div className={styles.fuActions} role="group" aria-label="Mark this follow-up as done?">
              <span className={styles.fuConfirm}>Mark as done?</span>
              <button type="button" className={styles.navBtn} onClick={() => setConfirmDone(false)} disabled={saving}>
                Cancel
              </button>
              <button type="button" className={styles.fuDoneYes} onClick={done} disabled={saving} autoFocus>
                {saving ? "Saving…" : "Yes, done"}
              </button>
            </div>
          )}
          {confirmDelete && (
            <div className={styles.fuActions} role="alert">
              <span className={styles.fuConfirm}>Delete this follow-up?</span>
              <button type="button" className={styles.navBtn} onClick={() => setConfirmDelete(false)} disabled={saving}>
                Keep
              </button>
              <button type="button" className={styles.dangerBtn} onClick={remove} disabled={saving}>
                {saving ? "Deleting…" : "Delete"}
              </button>
            </div>
          )}
        </div>
      )}

      {adding && (
        <form className={styles.picker} onSubmit={save}>
          <div className={styles.fuTypes} role="radiogroup" aria-label="Type">
            {TYPES.map(([t, label]) => (
              <button key={t} type="button" role="radio" aria-checked={type === t} className={styles.fuType} onClick={() => setType(t)}>
                {label}
              </button>
            ))}
          </div>

          <div className={styles.fuQuick} role="group" aria-label="Quick times">
            {quickPicks().map(([label, d]) => (
              <button key={label} type="button" className={styles.chip} aria-pressed={due === toInput(d)} onClick={() => setDue(toInput(d))}>
                {label}
              </button>
            ))}
          </div>

          <label htmlFor={dueId} className={app.label}>
            When
          </label>
          <input id={dueId} type="datetime-local" className={app.input} value={due} min={toInput(new Date())} onChange={(e) => setDue(e.target.value)} required />

          <label htmlFor={noteId} className={app.label}>
            Note <span className={styles.fuOptional}>(optional)</span>
          </label>
          <input id={noteId} className={app.input} value={note} maxLength={500} placeholder="e.g. Ask about fees" onChange={(e) => setNote(e.target.value)} />

          <div className={styles.pickActions}>
            <button type="button" className={styles.navBtn} onClick={() => setAdding(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className={app.btn} disabled={saving}>
              {saving ? "Saving…" : editingId ? "Save changes" : "Save follow-up"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
