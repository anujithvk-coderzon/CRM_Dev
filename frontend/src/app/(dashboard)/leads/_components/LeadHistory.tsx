"use client";

import { useEffect, useState } from "react";
import { api, errorMessage } from "../../../_lib/api";
import { useUser } from "../../_components/UserContext";
import styles from "./leads.module.css";

type LeadEvent = {
  id: string;
  type: "CREATED" | "EDITED" | "STATUS_CHANGED" | "ASSIGNED" | "TAGS_CHANGED" | "FOLLOWUP_ADDED" | "FOLLOWUP_DONE" | "NOTE";
  meta: Record<string, any> | null; // eslint-disable-line @typescript-eslint/no-explicit-any
  createdAt: string;
  user: { id: string; name: string } | null;
};

const STATUS: Record<string, string> = { NEW: "New", CONTACTED: "Contacted", QUALIFIED: "Qualified", WON: "Won", LOST: "Lost" };
const KIND: Record<string, string> = { CALL: "call", MEETING: "meeting", TASK: "task" };
const SHOWN = 6; // the rest sit behind "Show all"

function stamp(iso: string) {
  return new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function since(iso: string) {
  const mins = Math.round((Date.now() - +new Date(iso)) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  if (mins < 1440) return `${Math.round(mins / 60)} h ago`;
  if (mins < 7 * 1440) return `${Math.round(mins / 1440)} d ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

// What happened, in one sentence. `who` is already "You", a name, or "Someone".
function sentence(e: LeadEvent, who: string) {
  const m = e.meta ?? {};
  switch (e.type) {
    case "CREATED":
      return e.user ? <><b>{who}</b> added this lead</> : <>Lead received</>;
    case "EDITED":
      return <><b>{who}</b> edited {(m.fields ?? []).join(", ")}</>;
    case "STATUS_CHANGED":
      return (
        <>
          <b>{who}</b> moved it from <span className={styles.histStatus} data-status={m.from}>{STATUS[m.from] ?? m.from}</span> to{" "}
          <span className={styles.histStatus} data-status={m.to}>{STATUS[m.to] ?? m.to}</span>
        </>
      );
    case "ASSIGNED":
      return m.from ? <><b>{who}</b> reassigned it from {m.from} to <b>{m.to}</b></> : <><b>{who}</b> assigned it to <b>{m.to}</b></>;
    case "TAGS_CHANGED": {
      const parts = [];
      if (m.added?.length) parts.push(`added ${m.added.length > 1 ? "tags" : "tag"} ${m.added.join(", ")}`);
      if (m.removed?.length) parts.push(`removed ${m.removed.join(", ")}`);
      return <><b>{who}</b> {parts.join(" and ")}</>;
    }
    case "FOLLOWUP_ADDED":
      return <><b>{who}</b> planned a {KIND[m.type] ?? "follow-up"} for {stamp(m.dueAt)}</>;
    case "FOLLOWUP_DONE":
      return (
        <>
          <b>{who}</b> completed a {KIND[m.type] ?? "follow-up"}
          {m.note && <span className={styles.histNote}>{m.note}</span>}
        </>
      );
    case "NOTE":
      return <><b>{who}</b> wrote <span className={styles.histNote}>{m.body}</span></>;
  }
}

// The lead's history, newest first. Reloads whenever the lead changes, so a status change shows up right away.
export default function LeadHistory({ lead }: { lead: { id: string } }) {
  const me = useUser();
  const [events, setEvents] = useState<LeadEvent[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [all, setAll] = useState(false);

  useEffect(() => {
    let live = true; // ignore a late answer for a lead the user already left
    setFailed(null);
    api
      .get(`/leads/${lead.id}/timeline`)
      .then((res) => live && setEvents(res.data.events ?? []))
      .catch((err) => live && setFailed(errorMessage(err)));
    return () => {
      live = false;
    };
  }, [lead]);

  useEffect(() => {
    setEvents(null);
    setAll(false);
  }, [lead.id]);

  const shown = events ? (all ? events : events.slice(0, SHOWN)) : [];

  return (
    <section className={styles.history} aria-labelledby="lead-history">
      <p id="lead-history" className={styles.pipelineLabel}>
        History
      </p>
      {failed ? (
        <p className={styles.histQuiet}>Couldn&apos;t load the history. {failed}</p>
      ) : events === null ? (
        <p className={styles.histQuiet} aria-busy="true">Loading…</p>
      ) : events.length === 0 ? (
        <p className={styles.histQuiet}>No changes recorded yet. Changes made from now on will show here.</p>
      ) : (
        <>
          <ol className={styles.histList}>
            {shown.map((e) => {
              const who = !e.user ? "Someone" : e.user.id === me?.id ? "You" : e.user.name;
              return (
                <li key={e.id} className={styles.histItem} data-type={e.type}>
                  <span className={styles.histDot} aria-hidden="true" />
                  <p className={styles.histText}>{sentence(e, who)}</p>
                  <time className={styles.histTime} dateTime={e.createdAt} title={stamp(e.createdAt)}>
                    {since(e.createdAt)}
                  </time>
                </li>
              );
            })}
          </ol>
          {events.length > SHOWN && (
            <button type="button" className={styles.histMore} onClick={() => setAll((v) => !v)} aria-expanded={all}>
              {all ? "Show less" : `Show all ${events.length}`}
            </button>
          )}
        </>
      )}
    </section>
  );
}
