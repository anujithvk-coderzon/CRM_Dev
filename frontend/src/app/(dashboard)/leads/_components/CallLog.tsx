"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { api, errorMessage } from "../../../_lib/api";
import app from "../../_components/app.module.css";
import { quickPicks, toInput, when, type Activity } from "./FollowUp";
import type { Lead } from "./LeadDrawer";
import styles from "./leads.module.css";

const STATUSES = ["NEW", "CONTACTED", "QUALIFIED", "WON", "LOST"] as const;
const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

type Props = {
  lead: Lead;
  name: string; // who was called
  startedAt: number; // when Call was pressed
  onSaved: (lead: Lead) => void;
  onDismiss: () => void; // nothing to update
};

// Shown after Call is pressed: the lead's new status and when to call again, in one save.
// It only uses the endpoints the panel already has (status, follow-up); nothing new is stored about the call itself.
export default function CallLog({ lead, name, startedAt, onSaved, onDismiss }: Props) {
  const [status, setStatus] = useState(lead.status);
  const [due, setDue] = useState(""); // "" = no next call
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const box = useRef<HTMLElement>(null);
  const noteId = useId();
  const dueId = useId();

  // Coming back from the dialer (or another tab): bring the question into view.
  useEffect(() => {
    const show = () => document.visibilityState === "visible" && box.current?.scrollIntoView({ block: "nearest" });
    show();
    document.addEventListener("visibilitychange", show);
    return () => document.removeEventListener("visibilitychange", show);
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (status === lead.status && !due) return onDismiss(); // nothing chosen
    setSaving(true);
    let updated = lead;
    try {
      if (status !== lead.status) {
        const res = await api.put(`/leads/${lead.id}/status`, { status });
        updated = { ...updated, ...(res.data?.lead ?? {}), status };
      }
      if (due) {
        const res = await api.post(`/leads/${lead.id}/activities`, { type: "CALL", note, dueAt: new Date(due).toISOString() });
        const added: Activity = res.data.activity;
        // the panel shows the earliest open follow-up: keep the one already there if it comes first
        const first = lead.activities?.[0];
        updated = { ...updated, activities: [first && new Date(first.dueAt) <= new Date(added.dueAt) ? first : added] };
      }
      toast.success(due ? `Saved · next call: ${when(new Date(due).toISOString())}` : `Status: ${label(status)}`);
      onSaved(updated);
    } catch (err) {
      toast.error(errorMessage(err));
      if (updated !== lead) onSaved(updated); // the status did save; only the follow-up failed
    } finally {
      setSaving(false);
    }
  }

  return (
    <section ref={box} className={styles.callLog} aria-labelledby={`${noteId}-title`}>
      <div>
        <h3 id={`${noteId}-title`} className={styles.callTitle}>
          How did the call with {name} go?
        </h3>
        <p className={styles.callSub}>Started {new Date(startedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</p>
      </div>

      <form className={styles.callForm} onSubmit={save}>
        <p className={styles.pipelineLabel}>Lead status</p>
        <div className={styles.fuQuick} role="group" aria-label="Lead status">
          {STATUSES.map((s) => (
            <button key={s} type="button" className={styles.chip} data-status={s} aria-pressed={status === s} onClick={() => setStatus(s)}>
              {label(s)}
              {s === lead.status && status !== s ? " (now)" : ""}
            </button>
          ))}
        </div>

        <label htmlFor={dueId} className={app.label}>
          Call again <span className={styles.fuOptional}>(optional)</span>
        </label>
        <div className={styles.fuQuick} role="group" aria-label="When to call again">
          {quickPicks().map(([text, d]) => (
            <button key={text} type="button" className={styles.chip} aria-pressed={due === toInput(d)} onClick={() => setDue(due === toInput(d) ? "" : toInput(d))}>
              {text}
            </button>
          ))}
        </div>
        <input id={dueId} type="datetime-local" className={app.input} value={due} min={toInput(new Date())} onChange={(e) => setDue(e.target.value)} />

        {due && (
          <>
            <label htmlFor={noteId} className={app.label}>
              Note for the next call <span className={styles.fuOptional}>(optional)</span>
            </label>
            <input id={noteId} className={app.input} value={note} maxLength={500} placeholder="e.g. Ask about fees" onChange={(e) => setNote(e.target.value)} />
          </>
        )}

        <div className={styles.pickActions}>
          <button type="button" className={styles.navBtn} onClick={onDismiss} disabled={saving}>
            Nothing to update
          </button>
          <button type="submit" className={app.btn} disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </section>
  );
}
