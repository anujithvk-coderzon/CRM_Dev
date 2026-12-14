"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { api, errorMessage } from "../../../../_lib/api";
import { RequirePermission } from "../../../_components/Can";
import app from "../../../_components/app.module.css";
import Steps from "../../_components/Steps";
import styles from "../../_components/leads.module.css";

// Each field type: its label, a small glyph for the icon tile, and a one-line hint.
const TYPES = [
  { type: "TEXT", label: "Text", glyph: "Aa", hint: "A short answer" },
  { type: "EMAIL", label: "Email", glyph: "@", hint: "Checked to be an email" },
  { type: "PHONE", label: "Phone", glyph: "☏", hint: "A phone number" },
  { type: "NUMBER", label: "Number", glyph: "12", hint: "Digits only" },
  { type: "TEXTAREA", label: "Long text", glyph: "¶", hint: "A longer message" },
  { type: "SELECT", label: "Choice", glyph: "▾", hint: "Pick one from a list" },
  { type: "DATE", label: "Date", glyph: "31", hint: "A calendar date" },
  { type: "CHECKBOX", label: "Yes / No", glyph: "✓", hint: "A tick box" },
];
const typeInfo = (t: string) => TYPES.find((x) => x.type === t) ?? TYPES[0]!;

// One-click fields most forms need. A chip hides once a field with that key exists.
const SUGGESTED = [
  { label: "Full name", key: "full_name", type: "TEXT", required: true },
  { label: "Phone", key: "phone", type: "PHONE", required: true },
  { label: "Email", key: "email", type: "EMAIL", required: false },
  { label: "City", key: "city", type: "TEXT", required: false },
  { label: "Message", key: "message", type: "TEXTAREA", required: false },
];

// "Phone number" → "phone_number": the name other systems send this value under.
const toKey = (label: string) =>
  label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

type Field = { id: string; label: string; key: string; type: string; required: boolean; options: string[]; placeholder: string | null };
type Form = { id: string; name: string; description: string | null; fields: Field[] };

// Fields setup for one form: the fields it has, and a builder to add more with a live preview.
export default function FormFieldsPage() {
  return (
    <RequirePermission permission="forms.edit">
      <FormFields />
    </RequirePermission>
  );
}

function FormFields() {
  const { formId } = useParams<{ formId: string }>();
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);

  const [label, setLabel] = useState("");
  const [key, setKey] = useState("");
  const [keyEdited, setKeyEdited] = useState(false); // stop following the label once typed by hand
  const [type, setType] = useState("TEXT");
  const [required, setRequired] = useState(false);
  const [options, setOptions] = useState(""); // "Python, Java, AI"
  const [placeholder, setPlaceholder] = useState("");
  const [moreOpen, setMoreOpen] = useState(false); // Hint + Key: most people never need them
  const [quickAdding, setQuickAdding] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null); // field asking "Remove?"
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    api
      .get(`/forms/${formId}`)
      .then((res) => setForm(res.data.form))
      .catch((err) => toast.error(errorMessage(err)));
  }, [formId]);

  const optionList = options.split(",").map((o) => o.trim()).filter(Boolean);
  const finalKey = keyEdited ? key : toKey(label);
  const keyTaken = !!form?.fields.some((f) => f.key === finalKey);

  async function addField(e: FormEvent) {
    e.preventDefault();
    if (!label.trim() || !finalKey) return;
    if (keyTaken) {
      toast.error(`This form already has a field with the key “${finalKey}”`);
      return;
    }
    if (type === "SELECT" && optionList.length === 0) {
      toast.error("Add at least one choice");
      return;
    }
    setSaving(true);
    try {
      const res = await api.post(`/forms/${formId}/fields`, {
        label: label.trim(),
        key: finalKey,
        type,
        required,
        options: type === "SELECT" ? optionList : [],
        placeholder: placeholder.trim() || undefined,
      });
      setForm({ ...form!, fields: [...form!.fields, res.data.field] });
      toast.success(`Field “${label.trim()}” added.`);
      setLabel("");
      setKey("");
      setKeyEdited(false);
      setType("TEXT");
      setRequired(false);
      setOptions("");
      setPlaceholder("");
      document.getElementById("f-label")?.focus();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function removeField(f: Field) {
    setRemoving(true);
    try {
      const res = await api.delete(`/forms/${formId}/fields/${f.id}`);
      setForm((prev) => (prev ? { ...prev, fields: prev.fields.filter((x) => x.id !== f.id) } : prev));
      toast.success(typeof res.data?.message === "string" ? res.data.message : `Field “${f.label}” removed`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setRemoving(false);
      setConfirmRemove(null);
    }
  }

  async function quickAdd(f: (typeof SUGGESTED)[number]) {
    setQuickAdding(f.key);
    try {
      const res = await api.post(`/forms/${formId}/fields`, { ...f, options: [] });
      setForm((prev) => (prev ? { ...prev, fields: [...prev.fields, res.data.field] } : prev));
      toast.success(`Field “${f.label}” added.`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setQuickAdding(null);
    }
  }

  if (!form) {
    return (
      <div aria-busy="true">
        <div className={app.skeleton} style={{ width: 220, height: 28 }} />
        <div className={app.skeleton} style={{ width: "50%", marginTop: 16 }} />
      </div>
    );
  }

  // A field as someone filling in the form would see it.
  const renderInput = (t: string, ph: string | undefined, opts: string[]) => {
    switch (t) {
      case "TEXTAREA":
        return <textarea className={app.textarea} placeholder={ph} tabIndex={-1} readOnly />;
      case "SELECT":
        return (
          <select className={app.select} defaultValue="" aria-label="Preview of the choices">
            <option value="">{ph ?? "Choose…"}</option>
            {opts.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        );
      case "CHECKBOX":
        return (
          <label className={app.check}>
            <input type="checkbox" tabIndex={-1} readOnly /> {ph ?? "Yes"}
          </label>
        );
      default:
        return (
          <input
            className={app.input}
            type={{ EMAIL: "email", PHONE: "tel", NUMBER: "number", DATE: "date" }[t] ?? "text"}
            placeholder={ph}
            tabIndex={-1}
            readOnly
          />
        );
    }
  };
  const suggestions = SUGGESTED.filter((f) => !form.fields.some((x) => x.key === f.key));
  const drafting = label.trim().length > 0;

  return (
    <>
      <ol className={app.crumbs}>
        <li>
          <Link href="/leads">Lead forms</Link>
        </li>
        <li>
          <Link href={`/leads/${formId}`}>{form.name}</Link>
        </li>
        <li aria-current="page">Fields</li>
      </ol>

      {form.fields.length === 0 && <Steps current={2} />}
      <header className={app.pageHead}>
        <div>
          <h1 className={app.title}>Fields</h1>
          <p className={app.sub}>The details kept for every lead in “{form.name}”. Each field becomes a column.</p>
        </div>
        <div className={app.actions}>
          <Link href={`/leads/${formId}`} className={app.btnGhost}>
            View leads
          </Link>
        </div>
      </header>

      <div className={styles.fieldsLayout}>
        {/* Left: the form itself, as people will fill it in */}
        <section className={styles.formSheet} aria-label="Form preview">
          <div className={styles.sheetHead}>
            <p className={styles.previewLabel}>Live form</p>
            <h2 className={styles.sheetTitle}>{form.name}</h2>
            {form.description && <p className={styles.sheetDesc}>{form.description}</p>}
          </div>

          {suggestions.length > 0 && (
            <div className={styles.quick}>
              <p className={styles.quickLabel}>Quick add</p>
              <div className={styles.quickChips}>
                {suggestions.map((f) => (
                  <button key={f.key} type="button" className={styles.quickChip} onClick={() => quickAdd(f)} disabled={quickAdding !== null}>
                    <span aria-hidden="true">{typeInfo(f.type).glyph}</span>
                    {quickAdding === f.key ? "Adding…" : f.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <ol className={styles.sheetFields}>
            {form.fields.map((f, i) => (
              <li key={f.id} className={styles.sheetField}>
                <div className={styles.sheetFieldHead}>
                  <span className={styles.label}>
                    {f.label}
                    {f.required && <span className={styles.reqStar}> *</span>}
                  </span>
                  <span className={styles.sheetMeta}>
                    {String(i + 1).padStart(2, "0")} · {typeInfo(f.type).label} · <span className={app.mono}>{f.key}</span>
                    <button
                      type="button"
                      className={styles.removeBtn}
                      onClick={() => setConfirmRemove(f.id)}
                      aria-label={`Remove field ${f.label}`}
                      title="Remove field"
                    >
                      ×
                    </button>
                  </span>
                </div>
                {renderInput(f.type, f.placeholder ?? undefined, f.options)}
                {confirmRemove === f.id && (
                  <div className={styles.removeConfirm} role="alert">
                    <span>
                      Remove “{f.label}”? It stops being a column; values already saved on leads are kept.
                    </span>
                    <span className={styles.removeActions}>
                      <button type="button" className={`${app.btnGhost} ${styles.small} ${styles.dangerSolid}`} onClick={() => removeField(f)} disabled={removing}>
                        {removing ? "Removing…" : "Remove"}
                      </button>
                      <button type="button" className={`${app.btnGhost} ${styles.small}`} onClick={() => setConfirmRemove(null)} autoFocus>
                        Keep
                      </button>
                    </span>
                  </div>
                )}
              </li>
            ))}

            {/* The field being added, shown in place before it's saved */}
            {drafting ? (
              <li className={`${styles.sheetField} ${styles.draft}`} aria-live="polite">
                <div className={styles.sheetFieldHead}>
                  <span className={styles.label}>
                    {label.trim()}
                    {required && <span className={styles.reqStar}> *</span>}
                  </span>
                  <span className={styles.draftTag}>New field</span>
                </div>
                {renderInput(type, placeholder.trim() || undefined, optionList)}
              </li>
            ) : form.fields.length === 0 ? (
              <li className={styles.sheetEmpty}>
                No fields yet. Use <strong>Quick add</strong> above, or build one on the right — it appears here as you type.
              </li>
            ) : null}
          </ol>
        </section>

        {/* Right: add a field */}
        <form onSubmit={addField} className={styles.addPanel} noValidate>
          <h2 className={styles.addTitle}>Add a field</h2>

          <div className={styles.builderGroup}>
            <label htmlFor="f-label" className={app.label}>
              Label
            </label>
            <input id="f-label" className={app.input} placeholder="e.g. Preferred batch" value={label} onChange={(e) => setLabel(e.target.value)} required />
          </div>

          <fieldset className={styles.typeSet}>
            <legend className={app.label}>Type</legend>
            <div className={styles.typeGrid}>
              {TYPES.map((t) => (
                <label key={t.type} className={styles.typeTile} title={t.hint}>
                  <input type="radio" name="field-type" value={t.type} checked={type === t.type} onChange={() => setType(t.type)} />
                  <span className={styles.typeGlyph} aria-hidden="true">
                    {t.glyph}
                  </span>
                  <span className={styles.typeName}>{t.label}</span>
                </label>
              ))}
            </div>
            <p className={app.hint}>{typeInfo(type).hint}.</p>
          </fieldset>

          {type === "SELECT" && (
            <div className={styles.builderGroup}>
              <label htmlFor="f-options" className={app.label}>
                Choices
              </label>
              <input id="f-options" className={app.input} placeholder="Python, Data Science, UI Design" value={options} onChange={(e) => setOptions(e.target.value)} />
              <p className={app.hint}>Separate with commas.</p>
            </div>
          )}

          <label className={app.check}>
            <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} />
            Required
          </label>

          <button type="button" className={styles.moreBtn} aria-expanded={moreOpen} aria-controls="f-more" onClick={() => setMoreOpen(!moreOpen)}>
            {moreOpen ? "Fewer options" : "More options"}
            <span aria-hidden="true">{moreOpen ? "−" : "+"}</span>
          </button>

          {(moreOpen || keyTaken) && (
            <div id="f-more" className={styles.more}>
              <div className={styles.builderGroup}>
                <label htmlFor="f-ph" className={app.label}>
                  Hint <span className={app.muted}>(optional)</span>
                </label>
                <input id="f-ph" className={app.input} placeholder="Shown inside the empty box" value={placeholder} onChange={(e) => setPlaceholder(e.target.value)} />
              </div>
              <div className={styles.builderGroup}>
                <label htmlFor="f-key" className={app.label}>
                  Key
                </label>
                <input
                  id="f-key"
                  className={`${app.input} ${app.mono} ${keyTaken ? styles.invalid : ""}`}
                  placeholder="filled_from_label"
                  value={finalKey}
                  onChange={(e) => {
                    setKey(toKey(e.target.value) || e.target.value.toLowerCase());
                    setKeyEdited(true);
                  }}
                  aria-describedby="f-key-hint"
                />
                <p id="f-key-hint" className={keyTaken ? styles.fieldError : app.hint}>
                  {keyTaken ? "Another field already uses this key." : "Filled from the label. Other systems send this value under this name."}
                </p>
              </div>
            </div>
          )}

          <button type="submit" className={app.btn} disabled={saving || !label.trim() || !finalKey || keyTaken}>
            {saving ? "Adding…" : drafting ? `Add “${label.trim()}”` : "Add field"}
          </button>
        </form>
      </div>
    </>
  );
}
