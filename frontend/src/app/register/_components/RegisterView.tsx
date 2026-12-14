"use client";

import axios from "axios";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import AuthShell, { AuthPending } from "../../_components/auth/AuthShell";
import { SOURCES } from "../../_components/auth/SourceField";
import styles from "../../_components/auth/auth.module.css";
import { api, errorMessage } from "../../_lib/api";
import { useOwnerGate } from "../../_lib/useOwnerGate";

type Field = "name" | "email" | "password" | "confirm_password";
type Errors = Partial<Record<Field, string>>;

// Same rules as the backend (auth.validation.ts), so users see problems before submitting.
const PASSWORD_RULES = [
  { test: (v: string) => v.length >= 8, label: "8+ characters" },
  { test: (v: string) => /[A-Z]/.test(v), label: "Uppercase letter" },
  { test: (v: string) => /[a-z]/.test(v), label: "Small letter" },
  { test: (v: string) => /[0-9]/.test(v), label: "Number" },
  { test: (v: string) => /[^A-Za-z0-9]/.test(v), label: "Special character" },
];

function validate(values: Record<Field, string>): Errors {
  const errors: Errors = {};
  const name = values.name.trim();
  if (name.length < 2) errors.name = "Name must be at least 2 characters";
  else if (!/^[A-Za-z .]+$/.test(name)) errors.name = "Name can only contain letters, spaces and dots";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) errors.email = "Enter a valid email";

  const failed = PASSWORD_RULES.find((r) => !r.test(values.password));
  if (failed) errors.password = `Password needs: ${failed.label.toLowerCase()}`;

  if (!values.confirm_password) errors.confirm_password = "Confirm your password";
  else if (values.confirm_password !== values.password) errors.confirm_password = "Passwords do not match";

  return errors;
}

export default function RegisterView() {
  const router = useRouter();
  const ready = useOwnerGate("register");
  const uid = useId();
  const [values, setValues] = useState<Record<Field, string>>({
    name: "",
    email: "",
    password: "",
    confirm_password: "",
  });
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [serverErrors, setServerErrors] = useState<Errors>({});
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState<"idle" | "submitting" | "done">("idle");

  const clientErrors = validate(values);
  const validCount = (["name", "email", "password", "confirm_password"] as Field[]).filter(
    (f) => !clientErrors[f],
  ).length;
  // Each correct field lights one source; when all 4 are correct, all 5 light up.
  const connected = status === "done" || validCount === 4 ? SOURCES.length : validCount;

  const errorFor = (f: Field) => serverErrors[f] ?? (touched[f] ? clientErrors[f] : undefined);

  function update(f: Field, v: string) {
    setValues((prev) => ({ ...prev, [f]: v }));
    if (serverErrors[f]) setServerErrors((prev) => ({ ...prev, [f]: undefined }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched({ name: true, email: true, password: true, confirm_password: true });
    if (Object.keys(clientErrors).length > 0) {
      const first = (Object.keys(clientErrors) as Field[])[0];
      document.getElementById(`${uid}-${first}`)?.focus();
      return;
    }

    setStatus("submitting");
    try {
      await api.post("/auth/register", values);
      setStatus("done");
      toast.success("Workspace created. Sign in to continue.");
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setTimeout(() => router.push("/login"), reduce ? 300 : 1400);
    } catch (err) {
      setStatus("idle");
      const res = axios.isAxiosError(err) ? err.response : undefined;

      // 400: show each field's message under its input
      if (res?.status === 400 && res.data.errors) {
        const next: Errors = {};
        for (const item of res.data.errors as { field: Field; message: string }[]) {
          next[item.field] ??= item.message;
        }
        setServerErrors(next);
        toast.error("Please fix the highlighted fields.");
        return;
      }

      toast.error(errorMessage(err));
      // 409: owner already exists → go to sign in
      if (res?.status === 409) setTimeout(() => router.push("/login"), 1800);
    }
  }

  if (!ready) return <AuthPending />;

  const fieldProps = (f: Field) => {
    const err = errorFor(f);
    return {
      id: `${uid}-${f}`,
      name: f,
      value: values[f],
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => update(f, e.target.value),
      onBlur: () => setTouched((prev) => ({ ...prev, [f]: true })),
      "aria-invalid": err ? true : undefined,
      "aria-describedby": err ? `${uid}-${f}-error` : undefined,
      className: styles.input,
      disabled: status !== "idle",
    };
  };

  const fieldError = (f: Field) => {
    const err = errorFor(f);
    return err ? (
      <p id={`${uid}-${f}-error`} className={styles.fieldError}>
        {err}
      </p>
    ) : null;
  };

  return (
    <AuthShell
      eyebrow="First-time setup"
      headline={
        <>
          Every lead, <em>one place.</em>
        </>
      }
      lede="WhatsApp chats, Gmail enquiries, website forms, ad campaigns and API calls — all arriving in this workspace, sorted into your own forms."
      connected={connected}
    >
      {/* screen readers still hear progress */}
      <p className={styles.srOnly} aria-live="polite">
        {connected} of {SOURCES.length} sources connected
      </p>

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <header className={styles.formHead}>
          <p className={styles.eyebrowDark}>Owner account</p>
          <h2 className={styles.title}>Set up your workspace</h2>
          <p className={styles.sub}>The first account owns this CRM and invites the team. Registration closes after this.</p>
        </header>

        <div className={styles.group}>
          <label htmlFor={`${uid}-name`} className={styles.label}>
            Full name
          </label>
          <input {...fieldProps("name")} type="text" autoComplete="name" />
          {fieldError("name")}
        </div>

        <div className={styles.group}>
          <label htmlFor={`${uid}-email`} className={styles.label}>
            Email
          </label>
          <input {...fieldProps("email")} type="email" autoComplete="email" inputMode="email" spellCheck={false} />
          {fieldError("email")}
        </div>

        <div className={styles.group}>
          <div className={styles.labelRow}>
            <label htmlFor={`${uid}-password`} className={styles.label}>
              Password
            </label>
            <button
              type="button"
              className={styles.reveal}
              onClick={() => setShowPassword((v) => !v)}
              aria-pressed={showPassword}
              aria-controls={`${uid}-password ${uid}-confirm_password`}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
          <input {...fieldProps("password")} type={showPassword ? "text" : "password"} autoComplete="new-password" />
          <ul className={styles.rules} aria-label="Password requirements">
            {PASSWORD_RULES.map((r) => {
              const ok = r.test(values.password);
              return (
                <li key={r.label} className={ok ? styles.ruleOk : undefined}>
                  <span className={styles.srOnly}>{ok ? "Met: " : "Not met: "}</span>
                  {r.label}
                </li>
              );
            })}
          </ul>
          {serverErrors.password && fieldError("password")}
        </div>

        <div className={styles.group}>
          <label htmlFor={`${uid}-confirm_password`} className={styles.label}>
            Confirm password
          </label>
          <input
            {...fieldProps("confirm_password")}
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
          />
          {fieldError("confirm_password")}
        </div>

        <button type="submit" className={styles.submit} disabled={status !== "idle"} aria-busy={status === "submitting"}>
          <span>{status === "submitting" ? "Setting up…" : status === "done" ? "Workspace ready" : "Create workspace"}</span>
          <span className={styles.submitArrow} aria-hidden="true">
            →
          </span>
        </button>
      </form>
    </AuthShell>
  );
}
