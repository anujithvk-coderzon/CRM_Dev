"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { api, errorMessage } from "../../../_lib/api";
import app from "../../_components/app.module.css";
import { Can, RequirePermission } from "../../_components/Can";
import { can, useUser } from "../../_components/UserContext";
import LeadDrawer, { show, titleCase, type Lead } from "../_components/LeadDrawer";
import type { Tag } from "../_components/LeadTags";
import { when } from "../_components/FollowUp";
import NewLeadDrawer, { type FormField as Field } from "../_components/NewLeadDrawer";
import styles from "../_components/leads.module.css";

type Form = { id: string; name: string; description: string | null; fields: Field[] };
type ImportJob = { id: string; fileName: string; status: "QUEUED" | "RUNNING" | "DONE" | "FAILED"; total: number; imported: number; failed: number; errors: { row: number; reason: string }[] | null };

// What the table is showing; kept in the URL so refresh and Back keep the same view.
type Filters = { q: string; status: string; owner: "" | "mine" | "none"; tagId: string; page: number };
const NO_FILTERS: Filters = { q: "", status: "", owner: "", tagId: "", page: 1 };

function filtersFromUrl(): Filters {
  const url = new URLSearchParams(window.location.search);
  const owner = url.get("owner");
  return {
    q: url.get("q") ?? "",
    status: url.get("status") ?? "",
    owner: owner === "mine" || owner === "none" ? owner : "",
    tagId: url.get("tag") ?? "",
    page: Math.max(1, Number(url.get("page")) || 1),
  };
}

const DAY = 24 * 60 * 60 * 1000;

// "3 min ago", "2 h ago", or a date for older leads.
function received(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  if (mins < 24 * 60) return `${Math.round(mins / 60)} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

// One form's leads as an inbox: search, filter by status, open any lead in a side panel.
export default function FormLeadsPage() {
  return (
    <RequirePermission permission={["leads.view.own", "leads.view.all"]}>
      <FormLeads />
    </RequirePermission>
  );
}

function FormLeads() {
  const { formId } = useParams<{ formId: string }>();
  const [form, setForm] = useState<Form | null>(null);
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [filters, setFilters] = useState<Filters | null>(null); // null until read from the URL
  const [search, setSearch] = useState(""); // the search box; goes into filters.q after a short pause
  const [tags, setTags] = useState<Tag[]>([]);
  const [reload, setReload] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Lead | null>(null);
  const linkedLead = useRef<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null); // null = not uploading
  const [importJob, setImportJob] = useState<ImportJob | null>(null); // ?lead=<id> from the home page, opened once
  const me = useUser();
  // Only people who see everyone's leads need "Mine" / "Unassigned"; the rest only see their own.
  const seesAll = can(me, "leads.view.all");
  // Bulk assign: tick rows, pick a person, one request for all of them.
  const canAssign = can(me, "leads.assign");
  const [selected, setSelected] = useState<string[]>([]);
  const [people, setPeople] = useState<{ id: string; name: string; users: { id: string; name: string }[] }[]>([]);
  const [assignee, setAssignee] = useState("");
  const [assigning, setAssigning] = useState(false);

  useEffect(() => {
    if (canAssign) api.get("/users/assignable").then((res) => setPeople(res.data.roles), () => {});
  }, [canAssign]);

  // A new filter or page starts a fresh selection, so nothing hidden stays ticked.
  useEffect(() => {
    setSelected([]);
    setAssignee("");
  }, [filters]);

  // Esc clears the selection (unless a panel is open; Esc closes that first).
  useEffect(() => {
    if (selected.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) setSelected([]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected.length]);

  const toggle = (id: string) => setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  async function bulkAssign() {
    if (!assignee || selected.length === 0) return;
    setAssigning(true);
    try {
      const res = await api.put("/leads/leads/assign/bulk", { leadIds: selected, assigneeId: assignee });
      toast.success(res.data.message);
      setSelected([]);
      setAssignee("");
      setReload((n) => n + 1);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setAssigning(false);
    }
  }

  useEffect(() => {
    api
      .get(`/forms/${formId}`)
      .then((res) => setForm(res.data.form))
      .catch((err) => toast.error(errorMessage(err)));
    api.get("/tags").then((res) => setTags(res.data.tags ?? []), () => {});
    const start = filtersFromUrl();
    linkedLead.current = new URLSearchParams(window.location.search).get("lead");
    setFilters(start);
    setSearch(start.q);
  }, [formId]);

  // Typing waits 300 ms before searching, so we don't ask the server on every key.
  useEffect(() => {
    const timer = setTimeout(() => setFilters((f) => (f && f.q !== search.trim() ? { ...f, q: search.trim(), page: 1 } : f)), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Load the page of leads for the current filters, and put the filters in the URL.
  useEffect(() => {
    if (!filters) return;
    let live = true;
    const params = {
      ...(filters.q && { q: filters.q }),
      ...(filters.status && { status: filters.status }),
      ...(filters.owner && { owner: filters.owner }),
      ...(filters.tagId && { tagId: filters.tagId }),
      ...(filters.page > 1 && { page: filters.page }),
    };
    const url = new URLSearchParams(Object.entries(params).map(([k, v]) => [k === "tagId" ? "tag" : k, String(v)]));
    window.history.replaceState(null, "", url.size ? `?${url}` : window.location.pathname);
    api
      .get(`/forms/${formId}/leads`, { params })
      .then(async (res) => {
        if (!live) return;
        let page: Lead[] = res.data.leads;
        // A lead linked from the home page may not be on this page: fetch it on its own and show it first.
        const wanted = linkedLead.current;
        linkedLead.current = null;
        if (wanted && !page.some((l) => l.id === wanted)) {
          const one = await api.get(`/forms/${formId}/leads`, { params: { lead: wanted } }).catch(() => null);
          if (one?.data.leads?.[0]) page = [one.data.leads[0], ...page];
        }
        if (!live) return;
        setLeads(page);
        setTotal(res.data.total);
        setPageSize(res.data.pageSize);
        setCounts(res.data.counts ?? {});
        if (wanted && page.some((l) => l.id === wanted)) setOpenId(wanted);
      })
      .catch((err) => {
        if (!live) return;
        toast.error(errorMessage(err));
        setLeads([]);
      });
    return () => {
      live = false;
    };
  }, [formId, filters, reload]);

  // A CSV with just this form's column names, in order: the file an import must match.
  function downloadTemplate() {
    if (!form) return;
    const header = form.fields.map((f) => `"${f.label.replace(/"/g, '""')}"`).join(",");
    const url = URL.createObjectURL(new Blob([header + "\n"], { type: "text/csv" }));
    Object.assign(document.createElement("a"), { href: url, download: `${form.name} - template.csv` }).click();
    URL.revokeObjectURL(url);
  }

  // 1. send the file (live upload %), 2. the server checks the columns and queues it, 3. poll the progress below
  async function importFile(file: File) {
    const body = new FormData();
    body.append("file", file); // axios sets the multipart header itself
    setImportJob(null);
    setUploadPercent(0);
    try {
      const res = await api.post(`/forms/${formId}/imports`, body, {
        onUploadProgress: (e) => e.total && setUploadPercent(Math.round((e.loaded / e.total) * 100)),
      });
      setImportJob(res.data.import);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setUploadPercent(null);
      if (fileInput.current) fileInput.current.value = ""; // so the same file can be picked again
    }
  }

  // Ask the server how far the import is, every second, until it's done.
  useEffect(() => {
    if (!importJob || importJob.status === "DONE" || importJob.status === "FAILED") return;
    const timer = setTimeout(async () => {
      const res = await api.get(`/forms/${formId}/imports/${importJob.id}`).catch(() => null);
      if (!res) return;
      setImportJob(res.data.import);
      if (res.data.import.status === "DONE") setReload((n) => n + 1); // show the new leads
    }, 1000);
    return () => clearTimeout(timer);
  }, [importJob, formId]);


  const change = (next: Partial<Filters>) => setFilters((f) => ({ ...(f ?? NO_FILTERS), page: 1, ...next }));
  const clear = () => {
    setSearch("");
    setFilters(NO_FILTERS);
  };
  const filtered = !!filters && (!!filters.q || !!filters.status || !!filters.owner || !!filters.tagId);
  const allCount = Object.values(counts).reduce((a, b) => a + b, 0); // every status, with the other filters
  const statuses = Object.entries(counts);
  const visible = leads ?? [];
  const page = filters?.page ?? 1;
  const pages = Math.max(1, Math.ceil(total / pageSize));

  const openIndex = visible.findIndex((l) => l.id === openId);
  const move = useCallback(
    (step: -1 | 1) => {
      const next = visible[openIndex + step];
      if (next) setOpenId(next.id);
    },
    [visible, openIndex],
  );

  if (!form) {
    return (
      <div aria-busy="true">
        <div className={app.skeleton} style={{ width: 220, height: 28 }} />
        <div className={app.skeleton} style={{ width: "50%", marginTop: 16 }} />
      </div>
    );
  }

  // The table shows the first few fields; the side panel shows every one.
  // shortcut: fixed at 3, add a "Show in table" toggle per field when forms get long
  const columns = form.fields; // every field is a column; the table scrolls sideways with the name pinned left

  const fresh = (iso: string) => Date.now() - new Date(iso).getTime() < DAY;

  return (
    <>
      <ol className={app.crumbs}>
        <li>
          <Link href="/leads">Lead forms</Link>
        </li>
        <li aria-current="page">{form.name}</li>
      </ol>

      <header className={app.pageHead}>
        <div>
          <h1 className={app.title}>{form.name}</h1>
          <p className={app.sub}>
            {leads === null
              ? "Loading leads…"
              : `${total} ${total === 1 ? "lead" : "leads"}${filtered ? " match your filters" : ""}${form.description ? ` · ${form.description}` : ""}`}
          </p>
        </div>
        <div className={app.actions}>
          <Can permission="forms.edit">
            <Link href={`/leads/${formId}/fields`} className={app.btnGhost} title={`${form.fields.length} fields`}>
              Edit form
            </Link>
          </Can>
          {form.fields.length > 0 && (
            <Can permission="leads.import">
              <button type="button" className={app.btnGhost} onClick={downloadTemplate}>
                Download template
              </button>
              <button type="button" className={app.btnGhost} onClick={() => fileInput.current?.click()} disabled={uploadPercent !== null || importJob?.status === "QUEUED" || importJob?.status === "RUNNING"}>
                Import CSV
              </button>
              <input
                ref={fileInput}
                type="file"
                accept=".csv,text/csv"
                hidden
                onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])}
              />
            </Can>
          )}
          {form.fields.length > 0 && (
            <Can permission="leads.create">
              <button type="button" className={app.btn} onClick={() => setAdding(true)}>
                + New lead
              </button>
            </Can>
          )}
        </div>
      </header>

      {(uploadPercent !== null || importJob) && (
        <section className={styles.importPanel} data-status={uploadPercent !== null ? "UPLOADING" : importJob!.status} aria-live="polite">
          {uploadPercent !== null ? (
            <>
              <p>Uploading… {uploadPercent}%</p>
              <progress value={uploadPercent} max={100} />
            </>
          ) : importJob!.status === "QUEUED" ? (
            <>
              <p>{importJob!.fileName} · waiting to start…</p>
              <progress />
            </>
          ) : importJob!.status === "RUNNING" ? (
            <>
              <p>
                Importing {importJob!.fileName} · {(importJob!.imported + importJob!.failed).toLocaleString()} of {importJob!.total.toLocaleString()} rows
              </p>
              <progress value={importJob!.imported + importJob!.failed} max={importJob!.total || 1} />
            </>
          ) : (
            <>
              <p>
                {importJob!.status === "DONE" ? "✓ " : "The import stopped. "}
                <strong>{importJob!.imported.toLocaleString()}</strong> {importJob!.imported === 1 ? "lead" : "leads"} imported
                {importJob!.failed > 0 && ` · ${importJob!.failed.toLocaleString()} skipped`}
                {" "}from {importJob!.fileName}
              </p>
              {!!importJob!.errors?.length && (
                <details>
                  <summary>Why rows were skipped</summary>
                  <ul>
                    {importJob!.errors.slice(0, 50).map((e) => (
                      <li key={e.row}>
                        Row {e.row}: {e.reason}
                      </li>
                    ))}
                    {importJob!.errors.length > 50 && <li>…and {importJob!.errors.length - 50} more</li>}
                  </ul>
                </details>
              )}
              <button type="button" className={styles.textBtn} onClick={() => setImportJob(null)}>
                Dismiss
              </button>
            </>
          )}
        </section>
      )}

      {form.fields.length === 0 ? (
        <div className={app.empty}>
          <p className={app.emptyTitle}>This form has no fields yet</p>
          <p className={app.emptyText}>Fields become the columns of this table — for example Name, Phone and Course.</p>
          <Can permission="forms.edit">
            <Link href={`/leads/${formId}/fields`} className={app.btn}>
              Add fields
            </Link>
          </Can>
        </div>
      ) : leads === null ? (
        <div className={app.tableWrap} aria-busy="true" style={{ padding: "1.25rem" }}>
          <div className={app.skeleton} style={{ width: "45%" }} />
          <div className={app.skeleton} style={{ width: "70%", marginTop: 12 }} />
        </div>
      ) : (
        <>
          {(total > 0 || filtered) && (
            <div className={styles.toolbar}>
              <label className={styles.search}>
                <span className={styles.srOnly}>Search leads</span>
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                  <path d="m10.5 10.5 3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                <input
                  type="search"
                  className={app.input}
                  placeholder="Search name, phone, email…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>
              <div className={styles.filterRow}>
                {seesAll && (
                  <div className={styles.chips} role="group" aria-label="Filter by who has the lead">
                    {(
                      [
                        ["", "Everyone"],
                        ["mine", "Mine"],
                        ["none", "Unassigned"],
                      ] as const
                    ).map(([o, label]) => (
                      <button key={o} type="button" className={styles.chip} aria-pressed={filters?.owner === o} onClick={() => change({ owner: o })}>
                        {label}
                      </button>
                    ))}
                  </div>
                )}
                {tags.length > 0 && (
                  <label className={styles.tagFilter}>
                    <span className={styles.srOnly}>Filter by tag</span>
                    <select className={app.select} value={filters?.tagId ?? ""} onChange={(e) => change({ tagId: e.target.value })}>
                      <option value="">All tags</option>
                      {tags.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              {selected.length > 0 ? (
                // While rows are ticked, the status chips give way to what you can do with them.
                <div className={styles.bulkBar} role="region" aria-label="Selected leads">
                  <span className={styles.bulkCount} aria-live="polite">
                    <b>{selected.length}</b> selected
                  </span>
                  <label className={styles.bulkPick}>
                    <span className={styles.srOnly}>Assign selected leads to</span>
                    <select className={app.select} value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                      <option value="">Assign to…</option>
                      {people.map((r) => (
                        <optgroup key={r.id} label={r.name}>
                          {r.users.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                  <button type="button" className={app.btn} onClick={bulkAssign} disabled={!assignee || assigning}>
                    {assigning ? "Assigning…" : `Assign ${selected.length}`}
                  </button>
                  <button type="button" className={styles.textBtn} onClick={() => setSelected([])}>
                    Clear
                  </button>
                </div>
              ) : (
                <div className={styles.chips} role="group" aria-label="Filter by status">
                  {[["", allCount] as const, ...statuses].map(([s, n]) => (
                    <button key={s} type="button" className={styles.chip} data-status={s || "ALL"} aria-pressed={(filters?.status ?? "") === s} onClick={() => change({ status: s })}>
                      {s !== "" && <span className={styles.chipDot} aria-hidden="true" />}
                      {s === "" ? "All" : titleCase(s)}
                      <span className={styles.chipCount}>{n}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className={app.tableWrap}>
            <table className={`${app.table} ${styles.leadTable}`}>
              <thead>
                <tr>
                  {columns.map((field, i) => (
                    <th key={field.id} scope="col">
                      {i === 0 && canAssign && visible.length > 0 ? (
                        <span className={styles.checkHead}>
                          <label className={styles.rowCheck}>
                            <input
                              type="checkbox"
                              aria-label="Select all leads on this page"
                              checked={selected.length === visible.length}
                              ref={(el) => {
                                if (el) el.indeterminate = selected.length > 0 && selected.length < visible.length;
                              }}
                              onChange={(e) => setSelected(e.target.checked ? visible.map((l) => l.id) : [])}
                            />
                          </label>
                          {field.label}
                        </span>
                      ) : (
                        field.label
                      )}
                    </th>
                  ))}
                  <th scope="col">Status</th>
                  <th scope="col">Next follow-up</th>
                  <th scope="col">Assigned to</th>
                  <th scope="col">Tag</th>
                  <th scope="col">Received</th>
                  <th scope="col" className={styles.openCol}>
                    <span className={styles.srOnly}>Open</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.length === 0 && !filtered ? (
                  <tr>
                    <td colSpan={columns.length + 6} className={styles.noMatch}>
                      <strong>No leads yet.</strong> They’ll appear here as they arrive, newest first.
                    </td>
                  </tr>
                ) : visible.length === 0 ? (
                  <tr>
                    <td colSpan={columns.length + 6} className={styles.noMatch}>
                      No leads match.{" "}
                      <button
                        type="button"
                        className={styles.textBtn}
                        onClick={clear}
                      >
                        Clear filters
                      </button>
                    </td>
                  </tr>
                ) : (
                  visible.map((lead) => (
                    <tr key={lead.id} className={styles.row} aria-selected={lead.id === openId} data-checked={selected.includes(lead.id) || undefined} onClick={() => setOpenId(lead.id)}>
                      {columns.map((field, i) => (
                        <td key={field.id} className={i > 0 ? styles.fieldCell : undefined} title={i > 0 ? (show(lead.data[field.key]) ?? undefined) : undefined}>
                          {i === 0 ? (
                            // The first cell is a real button, so keyboard users can open the lead too.
                            <span className={styles.firstCell}>
                            {canAssign && (
                              <label className={styles.rowCheck} onClick={(e) => e.stopPropagation()}>
                                <input type="checkbox" aria-label={`Select ${show(lead.data[field.key]) ?? "lead"}`} checked={selected.includes(lead.id)} onChange={() => toggle(lead.id)} />
                              </label>
                            )}
                            <button
                              type="button"
                              className={styles.openBtn}
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenId(lead.id);
                              }}
                            >
                              {fresh(lead.createdAt) ? (
                                <span className={styles.fresh} title="Arrived in the last 24 hours" />
                              ) : (
                                <span className={styles.notFresh} />
                              )}
                              <span className={styles.nameText}>{show(lead.data[field.key]) ?? "—"}</span>
                            </button>
                            </span>
                          ) : (
                            (show(lead.data[field.key]) ?? "—")
                          )}
                        </td>
                      ))}
                      <td>
                        <span className={styles.status} data-status={lead.status}>
                          {titleCase(lead.status)}
                        </span>
                      </td>
                      <td>
                        {(() => {
                          const next = lead.activities?.[0];
                          if (!next) return lead.status === "WON" || lead.status === "LOST" ? <span className={app.muted}>—</span> : <span className={styles.nextNone}>No plan</span>;
                          const overdue = +new Date(next.dueAt) < Date.now();
                          return (
                            <span className={styles.nextCell} data-overdue={overdue || undefined} title={next.note ?? undefined}>
                              {overdue && <span className={styles.srOnly}>Overdue: </span>}
                              {titleCase(next.type)} · {when(next.dueAt)}
                            </span>
                          );
                        })()}
                      </td>
                      <td className={lead.assignedToId ? undefined : app.muted}>
                        {!lead.assignedToId ? "Unassigned" : lead.assignedToId === me?.id ? "You" : (lead.assignedTo?.name ?? "—")}
                      </td>
                      <td>
                        {lead.tags?.length ? (
                          <span className={styles.tagCell} title={lead.tags.map((t) => t.name).join(", ")}>
                            {lead.tags.slice(0, 1).map((t) => (
                              <span key={t.id} className={styles.tag} data-color={t.color}>
                                {t.name}
                              </span>
                            ))}
                            {lead.tags.length > 1 && <span className={styles.tagMore}>+{lead.tags.length - 1}</span>}
                          </span>
                        ) : (
                          <span className={app.muted}>—</span>
                        )}
                      </td>
                      <td className={app.muted} title={new Date(lead.createdAt).toLocaleString()}>
                        {received(lead.createdAt)}
                      </td>
                      <td className={styles.openCol}>
                        <span className={styles.openArrow} aria-hidden="true" title="Open lead">
                          <svg viewBox="0 0 16 16">
                            <path d="m6 3.5 4.5 4.5L6 12.5" />
                          </svg>
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {total > pageSize && (
            <nav className={styles.tablePager} aria-label="Pages">
              <p>
                {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}
              </p>
              <button type="button" className={app.btnGhost} disabled={page <= 1} onClick={() => setFilters((f) => f && { ...f, page: f.page - 1 })}>
                ← Previous
              </button>
              <span aria-current="page">
                Page {page} of {pages}
              </span>
              <button type="button" className={app.btnGhost} disabled={page >= pages} onClick={() => setFilters((f) => f && { ...f, page: f.page + 1 })}>
                Next →
              </button>
            </nav>
          )}
        </>
      )}

      <NewLeadDrawer
        open={adding || !!editing}
        editing={editing}
        formId={formId}
        formName={form.name}
        fields={form.fields}
        onClose={() => {
          setAdding(false);
          setEditing(null);
        }}
        onAdded={(lead) => {
          if (lead && editing) setLeads((prev) => prev?.map((l) => (l.id === lead.id ? { ...l, ...lead } : l)) ?? prev);
          else setReload((n) => n + 1); // a new lead: reload so counts and pages are right
        }}
      />

      <LeadDrawer
        onUpdated={(updated) => setLeads((prev) => prev?.map((l) => (l.id === updated.id ? { ...l, ...updated } : l)) ?? prev)}
        lead={openIndex >= 0 ? visible[openIndex]! : null}
        fields={form.fields}
        index={openIndex}
        total={visible.length}
        onClose={() => setOpenId(null)}
        onMove={move}
        onEdit={setEditing}
        onDeleted={(id) => {
          setOpenId(null);
          setLeads((prev) => prev?.filter((l) => l.id !== id) ?? prev);
          setTotal((n) => n - 1);
        }}
      />
    </>
  );
}
