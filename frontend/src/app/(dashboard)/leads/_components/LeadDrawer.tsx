"use client";

import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { raiseToasts } from "../../../_components/AppToaster";
import { api, errorMessage } from "../../../_lib/api";
import { can, useUser } from "../../_components/UserContext";
import app from "../../_components/app.module.css";
import CallLog from "./CallLog";
import FollowUp, { type Activity } from "./FollowUp";
import LeadTags, { type Tag } from "./LeadTags";
import LeadHistory from "./LeadHistory";
import styles from "./leads.module.css";

export type Field = { id: string; label: string; key: string; type: string };
export type Lead = {
  id: string;
  data: Record<string, unknown>;
  status: string;
  createdAt: string;
  assignedToId?: string | null;
  assignedTo?: { id: string; name: string } | null;
  tags?: Tag[];
  activities?: Activity[]; // only the next open follow-up
};

// How far along the pipeline each status is (Won / Lost count as past every stage).
// shortcut: mirrors the backend's LeadStatus enum; serve it from the backend when statuses become editable in Settings
const STAGE_RANK: Record<string, number> = {
  NEW: 0,
  CONTACTED: 1,
  QUALIFIED: 2,
  WON: 3,
  LOST: 3,
};

// "Just now", "12 min ago", "3 h ago", "2 days ago", then a date.
function ago(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  if (mins < 24 * 60) return `${Math.round(mins / 60)} h ago`;
  if (mins < 7 * 24 * 60) {
    const days = Math.round(mins / 1440);
    return `${days} ${days === 1 ? "day" : "days"} ago`;
  }
  return new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

type Props = {
  onUpdated: (lead: Lead) => void;
  onEdit: (lead: Lead) => void; // open the details editor
  onDeleted: (id: string) => void;
  lead: Lead | null; // null = closed
  fields: Field[];
  index: number; // position in the current (filtered) list
  total: number;
  onClose: () => void;
  onMove: (step: -1 | 1) => void;
};

// GET /forms/assignable: roles with the active people who can view and edit leads (owner left out).
type Person = { id: string; name: string; email: string };
type AssignRole = { id: string; name: string; users: Person[] };

export const titleCase = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

// Show a stored value: Yes/No for checkboxes, a dash for empty.
export function show(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

// One lead, every field, in a side panel. Previous/Next move through the list without closing.
export default function LeadDrawer({
  onUpdated,
  onEdit,
  onDeleted,
  lead,
  fields,
  index,
  total,
  onClose,
  onMove,
}: Props) {
  const me = useUser();
  const [saving, setSaving] = useState(false);
  // Edit all leads, or only your own (the backend checks the same rule).
  const mine = !!lead && lead.assignedToId === me?.id;
  const canEdit =
    !!lead &&
    (can(me, "leads.edit.all") || (can(me, "leads.edit.own") && mine));
  const canDelete =
    !!lead &&
    (can(me, "leads.delete.all") || (can(me, "leads.delete.own") && mine));
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Pressing Call starts a "how did it go?" question for this lead. It stays until answered,
  // also after a reload: on a phone the browser may drop the page while the dialer is open.
  const [callAt, setCallAt] = useState<number | null>(null);
  const callKey = `call:${lead?.id}`;
  useEffect(() => {
    setCallAt(lead ? Number(sessionStorage.getItem(`call:${lead.id}`)) || null : null);
  }, [lead?.id]);
  function startCall() {
    if (!canEdit) return; // someone who can't change the lead can't log a call on it
    sessionStorage.setItem(callKey, String(Date.now()));
    setCallAt(Date.now());
  }
  function endCall() {
    sessionStorage.removeItem(callKey);
    setCallAt(null);
  }

  async function deleteLead() {
    if (!lead) return;
    setSaving(true);
    try {
      await api.delete(`/leads/${lead.id}`);
      toast.success("Lead deleted");
      onDeleted(lead.id);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(status: string) {
    if (!lead || status === lead.status) return;
    setSaving(true);
    try {
      const res = await api.put(`/leads/${lead.id}/status`, {
        status,
      });
      onUpdated(res.data?.lead ?? { ...lead, status });
      toast.success(`Status: ${titleCase(status)}`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }
  const ref = useRef<HTMLDialogElement>(null);

  // Assigning: pick one person, Continue, confirm.
  const canAssign = can(me, "leads.assign");
  const [roles, setRoles] = useState<AssignRole[] | null>(null);
  const [step, setStep] = useState<"closed" | "pick" | "confirm">("closed");
  const [choice, setChoice] = useState<string | null>(null);
  const people = roles?.flatMap((r) => r.users) ?? [];
  const nameOf = (id?: string | null) =>
    id === me?.id ? "You" : people.find((p) => p.id === id)?.name;
  const chosen = people.find((p) => p.id === choice);

  // The list is needed to show the current assignee's name, so load it when the panel opens.
  const isOpen = !!lead;
  useEffect(() => {
    if (!isOpen || !canAssign) return;
    api.get("/users/assignable").then(
      (res) => setRoles(res.data.roles),
      (err) => toast.error(errorMessage(err)),
    );
  }, [isOpen, canAssign]);

  // Moving to another lead starts the picker over.
  useEffect(() => {
    setStep("closed");
    setChoice(null);
    setConfirmDelete(false);
  }, [lead?.id]);

  async function assign() {
    if (!lead || !choice) return;
    setSaving(true);
    try {
      await api.put(`/leads/${lead.id}/assign`, {
        assigneeId: choice,
      });
      onUpdated({
        ...lead,
        assignedToId: choice,
        assignedTo: chosen ? { id: chosen.id, name: chosen.name } : null,
      });
      toast.success(`Assigned to ${chosen?.name ?? "them"}`);
      setStep("closed");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (lead && !dialog.open) {
      dialog.showModal();
      raiseToasts();
    }
    if (!lead && dialog.open) dialog.close();
  }, [lead]);

  // Arrow keys move between leads while the panel is open (not while typing in a field).
  useEffect(() => {
    if (!lead) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return;
      if (e.key === "ArrowDown" || e.key === "j") onMove(1);
      if (e.key === "ArrowUp" || e.key === "k") onMove(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lead, onMove]);

  // The lead's name (title): the first filled text field, else the first filled field.
  const titleField = lead
    ? fields.find((f) => f.type === "TEXT" && show(lead.data[f.key])) ?? fields.find((f) => show(lead.data[f.key]))
    : undefined;
  const title = lead && titleField ? show(lead.data[titleField.key])! : "Lead";
  const initials = title
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

  // Contact actions come from the first phone and email fields that have a value.
  const phoneField = lead
    ? fields.find((f) => f.type === "PHONE" && show(lead.data[f.key]))
    : undefined;
  const emailField = lead
    ? fields.find((f) => f.type === "EMAIL" && show(lead.data[f.key]))
    : undefined;
  const phone = lead && phoneField ? show(lead.data[phoneField.key]) : null;
  const email = lead && emailField ? show(lead.data[emailField.key]) : null;
  // Name, phone and email are already in the header, so Details lists only the rest.
  const otherFields = fields.filter(
    (f) => f !== titleField && f !== phoneField && f !== emailField,
  );
  // shortcut: a 10-digit / leading-0 number is assumed Indian (+91) for WhatsApp; store numbers with a country code to avoid guessing
  const waDigits = phone ? phone.replace(/\D/g, "").replace(/^0+/, "") : "";
  const waNumber = waDigits.length === 10 ? `91${waDigits}` : waDigits;

  // Phones and tablets have a dialer and the WhatsApp app; computers usually don't.
  const onPhone = () => window.matchMedia("(pointer: coarse)").matches;
  // The clipboard only exists on https or localhost; elsewhere, show the value so it can still be used.
  const copy = (text: string, message: string) => {
    if (!navigator.clipboard) return void toast(text, { duration: 8000 });
    navigator.clipboard.writeText(text).then(
      () => toast.success(message),
      () => toast(text, { duration: 8000 }),
    );
  };

  return (
    <dialog
      ref={ref}
      className={styles.drawer}
      aria-labelledby="lead-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      {lead && (
        <div className={styles.drawerInner}>
          <div className={styles.drawerHead}>
            <div className={styles.leadId}>
              <span className={styles.leadAvatar} aria-hidden="true">
                {initials || "?"}
              </span>
              <div>
                <h2 id="lead-title" className={styles.drawerTitle}>
                  {title}
                </h2>
                {(phone || email) && (
                  <p className={styles.headContact}>
                    {phone && <span>{phone}</span>}
                    {email && <span>{email}</span>}
                  </p>
                )}
                <p
                  className={styles.drawerMeta}
                  title={new Date(lead.createdAt).toLocaleString(undefined, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                >
                  Received {ago(lead.createdAt)}
                </p>
              </div>
            </div>
            <div className={styles.headActions}>
              {canEdit && (
                <button
                  type="button"
                  className={styles.editBtn}
                  onClick={() => onEdit(lead)}
                  title="Edit details"
                >
                  <svg viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M10.5 2.5l3 3L6 13H3v-3l7.5-7.5Z" />
                  </svg>
                  <span className={styles.editLabel}>Edit details</span>
                </button>
              )}
              <button
                type="button"
                className={styles.close}
                onClick={onClose}
                aria-label="Close"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 14 14"
                  aria-hidden="true"
                >
                  <path
                    d="M2 2l10 10M12 2 2 12"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>
          </div>

          {/* Everything between the fixed header and footer scrolls together */}
          <div className={styles.drawerBody}>
            {callAt && canEdit && (
              <CallLog
                key={lead.id}
                lead={lead}
                name={title}
                startedAt={callAt}
                onDismiss={endCall}
                onSaved={(updated) => {
                  endCall();
                  onUpdated(updated);
                }}
              />
            )}
            {(phone || email) && (
              <div className={styles.contact}>
                {phone && (
                  <a
                    className={styles.contactBtn}
                    href={`tel:${phone.replace(/\s+/g, "")}`}
                    onClick={(e) => {
                      startCall();
                      if (onPhone()) return; // the dialer opens
                      e.preventDefault();
                      copy(phone, `Number copied: ${phone}`);
                    }}
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M3.5 2h2l1 3-1.5 1a8 8 0 0 0 4 4l1-1.5 3 1v2A1.5 1.5 0 0 1 11.5 13 9.5 9.5 0 0 1 2 3.5 1.5 1.5 0 0 1 3.5 2Z" />
                    </svg>
                    Call
                  </a>
                )}
                {phone && waNumber && (
                  <a
                    className={styles.contactBtn}
                    href={`https://wa.me/${waNumber}`}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => {
                      if (onPhone()) return; // wa.me opens the WhatsApp app
                      e.preventDefault();
                      window.open(
                        `https://web.whatsapp.com/send?phone=${waNumber}`,
                        "_blank",
                        "noopener",
                      );
                    }}
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M8 2a6 6 0 0 0-5.2 9l-.8 3 3.1-.8A6 6 0 1 0 8 2Z" />
                    </svg>
                    WhatsApp
                  </a>
                )}
                {email && (
                  <a
                    className={styles.contactBtn}
                    href={`mailto:${email}`}
                    onClick={() =>
                      copy(email, `Opening your mail app · ${email} copied`)
                    }
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <rect x="2" y="3.5" width="12" height="9" rx="1.5" />
                      <path d="m2.5 4.5 5.5 4 5.5-4" />
                    </svg>
                    Email
                  </a>
                )}
              </div>
            )}

            {/* Status as a pipeline: earlier stages light up; Won / Lost is the outcome */}
            <div
              className={styles.pipeline}
              data-status={lead.status}
              role="group"
              aria-label="Status"
            >
              <p className={styles.pipelineLabel}>
                Status
                {!canEdit && (
                  <span className={styles.readOnly}> · view only</span>
                )}
              </p>
              <div className={styles.stages}>
                {(["NEW", "CONTACTED", "QUALIFIED"] as const).map((st, i) => {
                  const current = lead.status === st;
                  const passed =
                    STAGE_RANK[lead.status] !== undefined &&
                    STAGE_RANK[lead.status]! > i;
                  return (
                    <button
                      key={st}
                      type="button"
                      className={styles.stage}
                      data-state={
                        current ? "current" : passed ? "passed" : "next"
                      }
                      aria-pressed={current}
                      disabled={!canEdit || saving}
                      onClick={() => changeStatus(st)}
                    >
                      {titleCase(st)}
                    </button>
                  );
                })}
              </div>
              <div className={styles.outcomes}>
                {(["WON", "LOST"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={styles.outcome}
                    data-outcome={st}
                    aria-pressed={lead.status === st}
                    disabled={!canEdit || saving}
                    onClick={() => changeStatus(st)}
                  >
                    {st === "WON" ? "✓ Won" : "✕ Lost"}
                  </button>
                ))}
              </div>
            </div>

          <FollowUp lead={lead} canEdit={canEdit} onUpdated={onUpdated} />

            {/* Who is working this lead. Only people with leads.assign can change it. */}
            <div className={styles.assign}>
              <div className={styles.prop}>
                <span className={styles.propLabel}>Assigned to</span>
                <div className={styles.propValue}>
                  <span className={styles.assignee}>
                    <span
                      className={styles.ownerDot}
                      data-empty={!lead.assignedToId || undefined}
                      aria-hidden="true"
                    >
                      {lead.assignedToId
                        ? (
                            nameOf(lead.assignedToId) ??
                            lead.assignedTo?.name ??
                            "?"
                          )
                            .charAt(0)
                            .toUpperCase()
                        : ""}
                    </span>
                    {!lead.assignedToId ? (
                      <span className={styles.empty}>Nobody yet</span>
                    ) : (
                      (nameOf(lead.assignedToId) ??
                      lead.assignedTo?.name ??
                      "A teammate")
                    )}
                  </span>
                  {canAssign && step === "closed" && (
                    <button
                      type="button"
                      className={styles.propAction}
                      disabled={!roles}
                      onClick={() => {
                        setChoice(null);
                        setStep("pick");
                      }}
                    >
                      {lead.assignedToId ? "Reassign" : "Assign"}
                    </button>
                  )}
                </div>
              </div>

              {step === "pick" && roles && (
                <fieldset className={styles.picker}>
                  <legend className={styles.srOnly}>Pick one person</legend>
                  {roles.length === 0 && (
                    <p className={styles.empty}>
                      No one can take leads yet. Their role needs to view and
                      edit leads.
                    </p>
                  )}
                  {roles.map((role) => (
                    <div key={role.id} className={styles.pickGroup}>
                      <p className={styles.pickRole}>
                        {role.name} <span>{role.users.length}</span>
                      </p>
                      {role.users.map((p) => {
                        const current = p.id === lead.assignedToId;
                        return (
                          <label
                            key={p.id}
                            className={styles.pickPerson}
                            data-current={current || undefined}
                          >
                            <input
                              type="radio"
                              name={`assign-${lead.id}`}
                              value={p.id}
                              checked={choice === p.id}
                              disabled={current}
                              onChange={() => setChoice(p.id)}
                            />
                            <span className={styles.pickName}>
                              {p.name}
                              {p.id === me?.id && " (You)"}
                              <small>
                                {current ? "Has this lead" : p.email}
                              </small>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  ))}
                  <div className={styles.pickActions}>
                    <button
                      type="button"
                      className={styles.navBtn}
                      onClick={() => setStep("closed")}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className={app.btn}
                      disabled={!choice}
                      onClick={() => setStep("confirm")}
                    >
                      Continue
                    </button>
                  </div>
                </fieldset>
              )}

              {step === "confirm" && chosen && (
                <div className={styles.picker} role="alert">
                  <p className={styles.confirmText}>
                    Assign this lead to <strong>{chosen.name}</strong>?
                    {lead.assignedToId && (
                      <small>
                        {nameOf(lead.assignedToId) ??
                          lead.assignedTo?.name ??
                          "The current person"}{" "}
                        may no longer see it if their role only shows their own
                        leads.
                      </small>
                    )}
                  </p>
                  <div className={styles.pickActions}>
                    <button
                      type="button"
                      className={styles.navBtn}
                      onClick={() => setStep("pick")}
                      disabled={saving}
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      className={app.btn}
                      onClick={assign}
                      disabled={saving}
                    >
                      {saving ? "Assigning…" : "Assign"}
                    </button>
                  </div>
                </div>
              )}

              {(canEdit || (lead.tags?.length ?? 0) > 0) && (
                <div className={styles.prop}>
                  <span className={styles.propLabel}>Tags</span>
                  <div className={styles.propValue}>
                    <LeadTags
                      lead={lead}
                      canEdit={canEdit}
                      onUpdated={onUpdated}
                    />
                  </div>
                </div>
              )}
            </div>

            {otherFields.length > 0 && (
              <>
                <div className={styles.detailsHead}>
                  <p className={styles.pipelineLabel}>More details</p>
                  {canEdit && (
                    <button type="button" className={styles.sectionEdit} onClick={() => onEdit(lead)} aria-label="Edit details">
                      <svg viewBox="0 0 16 16" aria-hidden="true">
                        <path d="M10.5 2.5l3 3L6 13H3v-3l7.5-7.5Z" />
                      </svg>
                      Edit
                    </button>
                  )}
                </div>
                <dl className={styles.details}>
                  {otherFields.map((f) => {
                    const value = show(lead.data[f.key]);
                    return (
                      <div key={f.id} className={styles.detail}>
                        <dt>{f.label}</dt>
                        <dd className={styles.value}>
                          {value === null ? (
                            <span className={styles.empty}>Not given</span>
                          ) : f.type === "EMAIL" ? (
                            <a href={`mailto:${value}`}>{value}</a>
                          ) : f.type === "PHONE" ? (
                            <a href={`tel:${value.replace(/\s+/g, "")}`} onClick={startCall}>
                              {value}
                            </a>
                          ) : (
                            value
                          )}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </>
            )}

            <LeadHistory lead={lead} />
          </div>

          <div className={styles.drawerFoot}>
            {confirmDelete ? (
              <div className={styles.confirmBar} role="alert">
                <p className={styles.confirmText}>
                  Delete this lead for everyone?
                  <small>It can&apos;t be undone.</small>
                </p>
                <button
                  type="button"
                  className={styles.navBtn}
                  onClick={() => setConfirmDelete(false)}
                  disabled={saving}
                >
                  Keep
                </button>
                <button
                  type="button"
                  className={styles.dangerBtn}
                  onClick={deleteLead}
                  disabled={saving}
                >
                  {saving ? "Deleting…" : "Delete"}
                </button>
              </div>
            ) : (
              <>
                {canDelete ? (
                  <button
                    type="button"
                    className={styles.dangerText}
                    onClick={() => setConfirmDelete(true)}
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5" />
                    </svg>
                    Delete
                  </button>
                ) : (
                  <span />
                )}
                <div className={styles.pager}>
                  <button
                    type="button"
                    className={styles.pageBtn}
                    onClick={() => onMove(-1)}
                    disabled={index <= 0}
                    aria-label="Previous lead"
                    title="Previous (↑)"
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="m4 10 4-4 4 4" />
                    </svg>
                  </button>
                  <span className={styles.position} aria-live="polite">
                    {index + 1} / {total}
                  </span>
                  <button
                    type="button"
                    className={styles.pageBtn}
                    onClick={() => onMove(1)}
                    disabled={index >= total - 1}
                    aria-label="Next lead"
                    title="Next (↓)"
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="m4 6 4 4 4-4" />
                    </svg>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
