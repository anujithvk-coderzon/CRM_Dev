"use client";

import axios from "axios";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import AuthShell from "../../_components/auth/AuthShell";
import { SOURCES } from "../../_components/auth/SourceField";
import styles from "../../_components/auth/auth.module.css";
import { api, errorMessage } from "../../_lib/api";

type Field = "name" | "password" | "confirm_password";
type Errors = Partial<Record<Field, string>>;

// Same rules as the backend, so problems show before submitting.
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

  const failed = PASSWORD_RULES.find((r) => !r.test(values.password));
  if (failed) errors.password = `Password needs: ${failed.label.toLowerCase()}`;

  if (!values.confirm_password) errors.confirm_password = "Confirm your password";
  else if (values.confirm_password !== values.password) errors.confirm_password = "Passwords do not match";
  return errors;
}

const STORY = {
  eyebrow: "You’re invited",
  headline: (
    <>
      Your team is <em>waiting.</em>
    </>
  ),
  lede: "Every lead your team works on — from WhatsApp, Gmail, the website and ads — lands here. Set your name and password to join them.",
};

export default function AcceptInviteView() {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const uid = useId();
  const [values, setValues] = useState<Record<Field, string>>({ name: "", password: "", confirm_password: "" });
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [serverErrors, setServerErrors] = useState<Errors>({});
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState<"idle" | "submitting" | "done">("idle");
  const [linkError, setLinkError] = useState(token ? "" : "This invitation link is incomplete.");

  const clientErrors = validate(values);
  const validCount = (["name", "password", "confirm_password"] as Field[]).filter((f) => !clientErrors[f]).length;
  // Each correct field lights sources; all three correct (or done) lights all five.
  const connected = status === "done" || validCount === 3 ? SOURCES.length : validCount;
  const errorFor = (f: Field) => serverErrors[f] ?? (touched[f] ? clientErrors[f] : undefined);

  function update(f: Field, v: string) {
    setValues((prev) => ({ ...prev, [f]: v }));
    if (serverErrors[f]) setServerErrors((prev) => ({ ...prev, [f]: undefined }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched({ name: true, password: true, confirm_password: true });
    if (Object.keys(clientErrors).length > 0) {
      const first = (Object.keys(clientErrors) as Field[])[0];
      document.getElementById(`${uid}-${first}`)?.focus();
      return;
    }

    setStatus("submitting");
    try {
      const res = await api.post("/users/accept-invite", { token, name: values.name.trim(), password: values.password, confirm_password: values.confirm_password });
      setStatus("done");
      toast.success(res.data?.message || "Account ready. Sign in to continue.");
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setTimeout(() => router.push("/login"), reduce ? 300 : 1400);
    } catch (err) {
      setStatus("idle");
      const res = axios.isAxiosError(err) ? err.response : undefined;

      // 400 with field errors: show each under its input
      if (res?.status === 400 && res.data?.errors) {
        const next: Errors = {};
        for (const item of res.data.errors as { field: string; message: string }[]) {
          if (item.field === "token") setLinkError(item.message);
          else next[item.field as Field] ??= item.message;
        }
        setServerErrors(next);
        return;
      }
      // 400 without field errors: the link itself is bad (expired, used, fake)
      if (res?.status === 400) {
        setLinkError(res.data?.message ?? "This invitation link is invalid or has expired.");
        return;
      }
      toast.error(errorMessage(err));
    }
  }

  // The link can't be used: explain and give a way forward instead of a dead form.
  if (linkError) {
    return (
      <AuthShell {...STORY} connected={0}>
        <div className={styles.form}>
          <header className={styles.formHead}>
            <p className={styles.eyebrowDark}>Invitation</p>
            <h2 className={styles.title}>This link can’t be used</h2>
            <p className={styles.sub} role="alert">
              {linkError} Invitation links work once and expire after 48 hours. Ask the person who invited you to send a new one.
            </p>
          </header>
          <Link href="/login" className={styles.submit}>
            <span>Go to sign in</span>
            <span className={styles.submitArrow} aria-hidden="true">
              →
            </span>
          </Link>
        </div>
      </AuthShell>
    );
  }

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
    <AuthShell {...STORY} connected={connected}>
      <p className={styles.srOnly} aria-live="polite">
        {connected} of {SOURCES.length} sources connected
      </p>

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <header className={styles.formHead}>
          <p className={styles.eyebrowDark}>Join your team</p>
          <h2 className={styles.title}>Set up your account</h2>
          <p className={styles.sub}>Choose the name your team will see and a password for signing in.</p>
        </header>

        <div className={styles.group}>
          <label htmlFor={`${uid}-name`} className={styles.label}>
            Full name
          </label>
          <input {...fieldProps("name")} type="text" autoComplete="name" autoFocus />
          {fieldError("name")}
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
          <input {...fieldProps("confirm_password")} type={showPassword ? "text" : "password"} autoComplete="new-password" />
          {fieldError("confirm_password")}
        </div>

        <button type="submit" className={styles.submit} disabled={status !== "idle"} aria-busy={status === "submitting"}>
          <span>{status === "submitting" ? "Setting up…" : status === "done" ? "You’re in" : "Join the team"}</span>
          <span className={styles.submitArrow} aria-hidden="true">
            →
          </span>
        </button>
      </form>
    </AuthShell>
  );
}
