"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import toast from "react-hot-toast";
import { api, errorMessage } from "../../../_lib/api";
import type { Lead } from "./LeadDrawer";
import styles from "./leads.module.css";

export type Tag = { id: string; name: string; color: string };

type Props = {
  lead: Lead;
  canEdit: boolean;
  onUpdated: (lead: Lead) => void;
};

// A lead's tags as chips. People who can edit the lead add (or create) and remove them.
export default function LeadTags({ lead, canEdit, onUpdated }: Props) {
  const [all, setAll] = useState<Tag[] | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const tags = lead.tags ?? [];

  // Load the shared tag list the first time the picker opens.
  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    if (all) return;
    api.get("/tags").then(
      (res) => setAll(res.data.tags),
      (err) => toast.error(errorMessage(err)),
    );
  }, [open, all]);

  // Another lead: close the picker.
  useEffect(() => {
    setOpen(false);
    setQuery("");
  }, [lead.id]);

  async function save(next: Tag[]) {
    setBusy(true);
    const before = lead;
    onUpdated({ ...lead, tags: next }); // show it now; undo if the server refuses
    try {
      await api.put(`/leads/${lead.id}/tags`, { tagIds: next.map((t) => t.id) });
      // A removed tag may have been deleted (no lead uses it now): reload the list next time.
      if (next.length < tags.length) setAll(null);
    } catch (err) {
      onUpdated(before);
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const has = (id: string) => tags.some((t) => t.id === id);
  const toggle = (tag: Tag) => save(has(tag.id) ? tags.filter((t) => t.id !== tag.id) : [...tags, tag]);

  async function create() {
    const name = query.trim();
    if (!name) return;
    setBusy(true);
    try {
      const res = await api.post("/tags", { name });
      const tag: Tag = res.data.tag;
      setAll((prev) => [...(prev ?? []), tag].sort((a, b) => a.name.localeCompare(b.name)));
      setQuery("");
      await save([...tags, tag]);
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  }

  const q = query.trim().toLowerCase();
  const matches = (all ?? []).filter((t) => t.name.toLowerCase().includes(q));
  const exact = matches.some((t) => t.name.toLowerCase() === q);

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      e.preventDefault(); // close the picker, not the whole panel
      e.stopPropagation();
      setOpen(false);
      setQuery("");
    }
    if (e.key === "Enter") {
      e.preventDefault();
      // Enter: pick the tag with exactly this name, or create it.
      const same = matches.find((t) => t.name.toLowerCase() === q);
      if (same) toggle(same);
      else if (q) create();
    }
  }

  if (!canEdit && tags.length === 0) return null;

  return (
    <div className={styles.tags}>
      <ul className={styles.tagList} aria-label="Tags">
        {tags.map((t) => (
          <li key={t.id} className={styles.tag} data-color={t.color}>
            {t.name}
            {canEdit && (
              <button type="button" className={styles.tagRemove} onClick={() => toggle(t)} disabled={busy} aria-label={`Remove tag ${t.name}`}>
                ×
              </button>
            )}
          </li>
        ))}
        {canEdit && !open && (
          <li>
            <button type="button" className={styles.tagAdd} onClick={() => setOpen(true)}>
              + Tag
            </button>
          </li>
        )}
      </ul>

      {open && (
        <div className={styles.tagPicker}>
          <input
            ref={inputRef}
            className={styles.tagSearch}
            placeholder="Find or create a tag"
            value={query}
            maxLength={30}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKey}
            aria-label="Find or create a tag"
            aria-controls={listId}
          />
          <ul id={listId} className={styles.tagOptions}>
            {all === null && <li className={styles.tagHint}>Loading tags…</li>}
            {matches.map((t) => (
              <li key={t.id}>
                <button type="button" className={styles.tagOption} aria-pressed={has(t.id)} onClick={() => toggle(t)} disabled={busy}>
                  <span className={styles.tagDot} data-color={t.color} aria-hidden="true" />
                  {t.name}
                  {has(t.id) && <span className={styles.tagCheck}>✓</span>}
                </button>
              </li>
            ))}
            {all !== null && q && !exact && (
              <li>
                <button type="button" className={styles.tagOption} onClick={create} disabled={busy}>
                  <span className={styles.tagPlus} aria-hidden="true">+</span>
                  Create “{query.trim()}”
                </button>
              </li>
            )}
            {all !== null && !q && all.length === 0 && <li className={styles.tagHint}>No tags yet. Type a name to create the first one.</li>}
          </ul>
          <button
            type="button"
            className={styles.tagDone}
            onClick={() => {
              setOpen(false);
              setQuery("");
            }}
          >
            Done
          </button>
        </div>
      )}
    </div>
  );
}
