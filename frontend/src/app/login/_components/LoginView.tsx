"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import AuthShell, { AuthPending } from "../../_components/auth/AuthShell";
import { SOURCES } from "../../_components/auth/SourceField";
import styles from "../../_components/auth/auth.module.css";
import { api, errorMessage, saveSession } from "../../_lib/api";
import { useOwnerGate } from "../../_lib/useOwnerGate";

type Field = "email" | "password";
type Errors = Partial<Record<Field, string>>;
type LoginResponse = { user: { id: string; name: string; email: string }; accessToken: string };

function validate(values: Record<Field, string>): Errors {
  const errors: Errors = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) errors.email = "Enter a valid email";
  if (!values.password) errors.password = "Enter your password";
  return errors;
}

export default function LoginView() {
  const router = useRouter();
  const ready = useOwnerGate("login");
  const uid = useId();
  const [values, setValues] = useState<Record<Field, string>>({ email: "", password: "" });
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Sent here because the account was blocked or access ended: say why.
  useEffect(() => {
    const notice = sessionStorage.getItem("authNotice");
    if (notice) {
      sessionStorage.removeItem("authNotice");
      toast.error(notice, { duration: 8000 });
    }
  }, []);

  const errors = validate(values);
  const errorFor = (f: Field) => (touched[f] ? errors[f] : undefined);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched({ email: true, password: true });
    if (Object.keys(errors).length > 0) {
      const first = (Object.keys(errors) as Field[])[0];
      document.getElementById(`${uid}-${first}`)?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await api.post<LoginResponse>("/auth/login", {
        email: values.email.trim().toLowerCase(),
        password: values.password,
      });
      saveSession(data.accessToken);
      toast.success(`Welcome back, ${data.user.name.split(" ")[0]}.`);
      router.push("/home");
    } catch (err) {
      setSubmitting(false);
      toast.error(errorMessage(err));
    }
  }

  if (!ready) return <AuthPending />;

  const fieldProps = (f: Field) => {
    const err = errorFor(f);
    return {
      id: `${uid}-${f}`,
      name: f,
      value: values[f],
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => setValues((prev) => ({ ...prev, [f]: e.target.value })),
      onBlur: () => setTouched((prev) => ({ ...prev, [f]: true })),
      "aria-invalid": err ? true : undefined,
      "aria-describedby": err ? `${uid}-${f}-error` : undefined,
      className: styles.input,
      disabled: submitting,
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
      eyebrow="Workspace"
      headline={
        <>
          Every lead, <em>one place.</em>
        </>
      }
      lede="Sign in to see every lead from WhatsApp, Gmail, your website, ads and the API — sorted into your own forms."
      connected={SOURCES.length}
    >
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <header className={styles.formHead}>
          <p className={styles.eyebrowDark}>Sign in</p>
          <h2 className={styles.title}>Welcome back</h2>
          <p className={styles.sub}>Use the email your workspace owner invited.</p>
        </header>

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
            <span className={styles.labelActions}>
              <Link href="/forgot-password" className={styles.textLink}>
                Forgot password?
              </Link>
              <button
                type="button"
                className={styles.reveal}
                onClick={() => setShowPassword((v) => !v)}
                aria-pressed={showPassword}
                aria-controls={`${uid}-password`}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </span>
          </div>
          <input {...fieldProps("password")} type={showPassword ? "text" : "password"} autoComplete="current-password" />
          {fieldError("password")}
        </div>

        <button type="submit" className={styles.submit} disabled={submitting} aria-busy={submitting}>
          <span>{submitting ? "Signing in…" : "Sign in"}</span>
          <span className={styles.submitArrow} aria-hidden="true">
            →
          </span>
        </button>
      </form>
    </AuthShell>
  );
}
