"use client";

import axios from "axios";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { api, errorMessage } from "../../../../_lib/api";
import { roleLock, useUser } from "../../../_components/UserContext";
import app from "../../../_components/app.module.css";
import {
  applyLevel,
  byCategory,
  choiceCount,
  choicesOn,
  describe,
  fullAccess,
  groupByTier,
  hasScope,
  levelOf,
  levelsFor,
  OWNER,
  pairRows,
  rangeOf,
  readOnly,
  scopeOf,
  setRange,
  toggleKey,
  type Level,
  type PermissionModule,
  type Range,
} from "./permissions";
import styles from "./roles.module.css";

type Errors = { name?: string; permissions?: string };

const LEVEL_TEXT: Record<Level, string> = { none: "No access", view: "View", edit: "Edit", full: "Full" };
const RANGE_TEXT: Record<Range, string> = { none: "None", own: "Own", all: "Branch" };
const RANGE_HINT: Record<Range, string> = { none: "Not allowed", own: "Only records assigned to them", all: "Every record in their branch" };

// No roleId = create a new role. With roleId = edit that role.
export default function RoleEditor({ roleId }: { roleId?: string }) {
  const router = useRouter();
  const uid = useId(); // unique ids: Next can keep another editor mounted (hidden) at the same time
  const [modules, setModules] = useState<PermissionModule[] | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [isOwnerRole, setIsOwnerRole] = useState(false);
  const me = useUser();
  const [lock, setLock] = useState<string | null>(null); // why this role can't be edited by you
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [active, setActive] = useState(""); // the area open on the right

  useEffect(() => {
    api
      .get("/roles/permissions")
      .then((res) => setModules(res.data.modules))
      .catch((err) => setLoadError(errorMessage(err)));
    if (!roleId) return;
    // Load the role being edited from the roles list (GET /roles), then tick its permissions.
    api
      .get("/roles")
      .then((res) => {
        const role = (res.data.roles as { id: string; name: string; description: string | null; permissions: string[] }[]).find(
          (r) => r.id === roleId,
        );
        if (!role) throw new Error("Role not found");
        setIsOwnerRole(role.name === OWNER);
        setLock(role.name === OWNER ? null : roleLock(me, role));
        setName(role.name);
        setDescription(role.description ?? "");
        setSelected(role.permissions);
      })
      .catch((err) => {
        toast.error(err instanceof Error && err.message === "Role not found" ? "Role not found" : errorMessage(err));
        router.push("/settings/roles");
      });
  }, [roleId, router, me]);

  function change(next: string[]) {
    setSelected(next);
    setErrors((prev) => ({ ...prev, permissions: undefined }));
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    const found: Errors = {};
    if (name.trim().length < 2) found.name = "Role name must be at least 2 characters";
    else if (!/^[A-Za-z0-9 ]+$/.test(name.trim())) found.name = "Role name can only contain letters, numbers and spaces";
    if (selected.length === 0) found.permissions = "Pick at least one permission";
    setErrors(found);
    if (Object.keys(found).length) {
      toast.error(found.name ?? found.permissions!);
      if (found.name) document.getElementById(`${uid}-name`)?.focus();
      return;
    }

    setSaving(true);
    try {
      const body = { name: name.trim(), description: description.trim() || undefined, permissions: selected };
      const res = roleId ? await api.put(`/roles/${roleId}`, body) : await api.post("/roles", body);
      // Show what the backend says happened (e.g. "Role created"), not a message made up here.
      const message = res.data?.message;
      toast.success(typeof message === "string" && message ? message : roleId ? "Saved" : "Sent to the server");
      // Next keeps this page's state for when you come back, so leave it clean.
      setSaving(false);
      if (!roleId) {
        setName("");
        setDescription("");
        setSelected([]);
      }
      router.push("/settings/roles");
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const data = err.response?.data;
        const fromServer: Errors = {};
        for (const e of data?.errors ?? []) if (e.field === "name") fromServer.name = e.message;
        if (err.response?.status === 409) fromServer.name = data?.message;
        setErrors(fromServer);
      }
      toast.error(errorMessage(err));
      setSaving(false);
    }
  }

  if (isOwnerRole) {
    return (
      <div className={app.empty}>
        <p className={app.emptyTitle}>The Owner role can’t be changed</p>
        <p className={app.emptyText}>It always has full access, so the workspace can never be locked out.</p>
        <Link href="/settings/roles" className={app.btnGhost}>
          Back to roles
        </Link>
      </div>
    );
  }

  if (lock) {
    return (
      <div className={app.empty}>
        <p className={app.emptyTitle}>You can’t edit this role</p>
        <p className={app.emptyText}>
          {lock === "Your role"
            ? "This is your own role. Changes to it have to come from someone above you, like the owner."
            : "It has permissions you don’t have, so only someone with those permissions (like the owner) can change it."}
        </p>
        <Link href="/settings/roles" className={app.btnGhost}>
          Back to roles
        </Link>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className={app.empty}>
        <p className={app.emptyTitle}>Couldn’t load the permissions</p>
        <p className={app.emptyText}>{loadError}</p>
        <Link href="/settings/roles" className={app.btnGhost}>
          Back to roles
        </Link>
      </div>
    );
  }

  if (!modules) {
    return (
      <div aria-busy="true">
        <div className={app.skeleton} style={{ width: "50%", height: 28 }} />
        <div className={app.skeleton} style={{ width: "80%", marginTop: 16 }} />
      </div>
    );
  }

  const areas = modules.filter((m) => levelOf(selected, m) !== "none").length;
  const current = modules.find((m) => m.key === active) ?? modules[0]!;
  const index = modules.indexOf(current);
  const nextArea = modules[index + 1];
  const prevArea = modules[index - 1];

  const submitText = saving ? "Saving…" : roleId ? "Save changes" : "Create role";
  const canSave = selected.length > 0;

  return (
    <form className={styles.roleForm} onSubmit={save} noValidate>
      {/* Top: who the role is + save */}
      <div className={styles.formTop}>
        <div className={styles.detailFields}>
          <div className={styles.group}>
            <label htmlFor={`${uid}-name`} className={app.label}>
              Role name
            </label>
            <input
              id={`${uid}-name`}
              className={`${app.input} ${errors.name ? styles.invalid : ""}`}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="Sales Executive"
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? `${uid}-name-error` : undefined}
              autoFocus={!roleId}
            />
            {errors.name && (
              <p id={`${uid}-name-error`} className={styles.error}>
                {errors.name}
              </p>
            )}
          </div>
          <div className={styles.group}>
            <label htmlFor={`${uid}-desc`} className={app.label}>
              Description <span className={app.muted}>(optional)</span>
            </label>
            <input
              id={`${uid}-desc`}
              className={app.input}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What this role is for"
              maxLength={200}
            />
          </div>
        </div>
        <div className={styles.formActions}>
          <Link href="/settings/roles" className={app.btnGhost}>
            Cancel
          </Link>
          {/* Save appears once the role can do at least one thing */}
          {canSave ? (
            <button type="submit" className={`${app.btn} ${styles.appear}`} disabled={saving}>
              {submitText}
            </button>
          ) : (
            <p className={styles.saveHint}>Select permissions to {roleId ? "save" : "create"} the role</p>
          )}
        </div>
      </div>

      {/* Permissions line + quick start */}
      <div className={styles.formBar}>
        <div>
          <h2 className={styles.barTitle}>Permissions</h2>
          <p className={styles.barSub}>Pick an area, then choose what people in this role can do there.</p>
          {errors.permissions && <p className={styles.error}>{errors.permissions}</p>}
        </div>
        <div className={styles.presets} aria-label="Quick start">
          <button type="button" className={styles.chip} onClick={() => change(readOnly(modules))}>
            View everything
          </button>
          <button type="button" className={styles.chip} onClick={() => change(fullAccess(modules))}>
            Full access
          </button>
          <button type="button" className={styles.chip} onClick={() => change([])} disabled={selected.length === 0}>
            Clear
          </button>
        </div>
      </div>

      {/* Area list (also the live preview) + the open area */}
      <div className={styles.workspace}>
        <nav className={styles.rail} aria-label="Areas">
          <div className={styles.railHead}>
            <p className={styles.railTitle}>{name.trim() || "This role"} can…</p>
            <p className={styles.railMeta} aria-live="polite">
              {areas} of {modules.length} areas
            </p>
          </div>
          {byCategory(modules).map(([category, list]) => (
            <div key={category} className={styles.railGroup}>
              <p className={styles.railCategory}>{category}</p>
              {list.map((m) => {
                const level = levelOf(selected, m);
                return (
                  <button
                    key={m.key}
                    type="button"
                    className={styles.railItem}
                    data-level={level}
                    aria-current={m.key === current.key ? "true" : undefined}
                    onClick={() => setActive(m.key)}
                  >
                    <span className={styles.railTop}>
                      <span className={styles.railName}>{m.label}</span>
                      <span className={styles.railCount}>
                        {choicesOn(selected, m)}/{choiceCount(m)}
                      </span>
                    </span>
                    <span className={styles.railDesc}>{describe(selected, m)}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <AreaPanel
          key={current.key}
          uid={uid}
          module={current}
          selected={selected}
          onChange={change}
          prev={prevArea}
          next={nextArea}
          onGo={setActive}
          submitText={submitText}
          saving={saving}
          canSave={canSave}
        />
      </div>
    </form>
  );
}

type PanelProps = {
  uid: string;
  module: PermissionModule;
  selected: string[];
  onChange: (next: string[]) => void;
  prev?: PermissionModule;
  next?: PermissionModule;
  onGo: (key: string) => void;
  submitText: string;
  saving: boolean;
  canSave: boolean;
};

// The open area: level shortcut, None/Own/All rows together, then on/off permissions.
function AreaPanel({ uid, module, selected, onChange, prev, next, onGo, submitText, saving, canSave }: PanelProps) {
  const level = levelOf(selected, module);
  const scope = scopeOf(selected, module);
  const id = `${uid}-${module.key}`;

  // Starting from nothing, records default to their own (the safer choice). Otherwise keep the current choice.
  const startScope = !hasScope(module) ? "all" : level === "none" ? "own" : scope;
  const pickLevel = (lvl: Level) => onChange(applyLevel(selected, module, lvl, startScope));

  return (
    <section className={styles.panel} aria-labelledby={`${id}-title`} data-level={level}>
      <header className={styles.panelHead}>
        <div>
          <h3 id={`${id}-title`} className={styles.panelTitle}>
            {module.label}
          </h3>
          <p className={styles.panelDesc}>{describe(selected, module)}</p>
        </div>
        <div className={styles.levels} role="group" aria-label={`Set ${module.label} access level`}>
          {levelsFor(module).map((l) => (
            <button key={l} type="button" className={styles.levelBtn} aria-pressed={level === l} onClick={() => pickLevel(l)}>
              {LEVEL_TEXT[l]}
            </button>
          ))}
        </div>
      </header>

      <div className={styles.tiers}>
        {/* 1. Whose records: View / Edit / Delete, each None · Own · All */}
        {pairRows(module).length > 0 && (
          <div className={styles.pairs}>
            <p className={styles.tierTitle}>
              Records <span className={styles.tierHint}>Own = assigned to them · Branch = everyone’s in their branch</span>
            </p>
            {pairRows(module).map((row) => (
              <div key={row.ownKey} className={styles.pairRow} role="radiogroup" aria-label={row.label}>
                <span className={styles.permLabel} data-on={rangeOf(selected, row) !== "none"}>
                  {row.label}
                </span>
                <span className={styles.range}>
                  {(["none", "own", "all"] as Range[]).map((r) => (
                    <label key={r} title={RANGE_HINT[r]}>
                      <input
                        type="radio"
                        name={`${id}-${row.action}`}
                        checked={rangeOf(selected, row) === r}
                        onChange={() => onChange(setRange(selected, module, row, r))}
                      />
                      <span data-range={r}>{RANGE_TEXT[r]}</span>
                    </label>
                  ))}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* 2. Everything else: on/off, in See / Add & change / Manage */}
        {groupByTier(module).map((g) => (
          <div key={g.tier} className={styles.tier}>
            <p className={styles.tierTitle}>{g.title}</p>
            <div className={styles.checks}>
            {g.permissions.map((p) => (
              <label key={p.key} className={styles.perm}>
                <input type="checkbox" checked={selected.includes(p.key)} onChange={() => onChange(toggleKey(selected, module, p.key))} />
                <span className={styles.box} aria-hidden="true">
                  <svg viewBox="0 0 12 12">
                    <path d="m2.5 6.2 2.3 2.3 4.7-4.9" />
                  </svg>
                </span>
                <span className={styles.permLabel}>{p.label}</span>
              </label>
            ))}
            </div>
          </div>
        ))}
      </div>

      <footer className={styles.panelFoot}>
        {prev ? (
          <button type="button" className={styles.navBtn} onClick={() => onGo(prev.key)}>
            ← {prev.label}
          </button>
        ) : (
          <span />
        )}
        {next ? (
          <button type="button" className={`${styles.navBtn} ${styles.navNext}`} onClick={() => onGo(next.key)}>
            Next: {next.label} →
          </button>
        ) : (
          canSave ? (
            <button type="submit" className={`${app.btn} ${styles.appear}`} disabled={saving}>
              {submitText}
            </button>
          ) : (
            <p className={styles.saveHint}>Select permissions to continue</p>
          )
        )}
      </footer>
    </section>
  );
}
