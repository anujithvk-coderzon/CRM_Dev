"use client";

import { useEffect, useState } from "react";
import { api, errorMessage } from "../../_lib/api";
import app from "../_components/app.module.css";
import ChangePassword from "./ChangePassword";
import styles from "./profile.module.css";

type Permission = { key: string; label: string };
type Module = { key: string; label: string; category: string; permissions: Permission[] };
type Profile = {
  id: string;
  name: string;
  email: string;
  status: string;
  isOwner: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  accessExpiresAt: string | null;
  role: { id: string; name: string; description: string | null; permissions: string[] };
  modules: Module[];
};

const longDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

// Group modules by category, keeping their order.
function byCategory(modules: Module[]) {
  const groups = new Map<string, Module[]>();
  for (const m of modules) groups.set(m.category, [...(groups.get(m.category) ?? []), m]);
  return [...groups.entries()];
}

// Your own account: who you are, your role, and what it lets you do.
export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/auth/profile")
      .then((res) => setProfile(res.data.user))
      .catch((err) => setError(errorMessage(err)));
  }, []);

  if (error) {
    return (
      <div className={app.empty}>
        <p className={app.emptyTitle}>Couldn’t load your profile</p>
        <p className={app.emptyText}>{error}</p>
      </div>
    );
  }

  if (!profile) {
    return (
      <div aria-busy="true">
        <div className={app.skeleton} style={{ width: 240, height: 28 }} />
        <div className={app.skeleton} style={{ width: "60%", marginTop: 16 }} />
      </div>
    );
  }

  const count = profile.modules.reduce((n, m) => n + m.permissions.length, 0);

  return (
    <>
      <header className={app.pageHead}>
        <div>
          <p className={app.eyebrow}>Account</p>
          <h1 className={app.title}>Your profile</h1>
          <p className={app.sub}>Your details, your role, and what it lets you do in this workspace.</p>
        </div>
      </header>

      {/* Who you are */}
      <section className={styles.identity} aria-label="Your details">
        <span className={styles.avatar} aria-hidden="true">
          {initials(profile.name)}
        </span>
        <div className={styles.identityText}>
          <h2 className={styles.name}>{profile.name}</h2>
          <p className={styles.email}>{profile.email}</p>
        </div>
        <dl className={styles.facts}>
          <div>
            <dt>Role</dt>
            <dd>{profile.role.name}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>
              <span className={styles.active}>Active</span>
            </dd>
          </div>
          <div>
            <dt>Member since</dt>
            <dd>{longDate(profile.createdAt)}</dd>
          </div>
          <div>
            <dt>Access</dt>
            <dd>{profile.accessExpiresAt ? `Until ${longDate(profile.accessExpiresAt)}` : "No end date"}</dd>
          </div>
        </dl>
      </section>

      <div className={styles.grid}>
        {/* Your role */}
        <section className={styles.roleCard} aria-labelledby="profile-role">
          <p className={styles.roleEyebrow}>Your role</p>
          <h2 id="profile-role" className={styles.roleName}>
            {profile.role.name}
          </h2>
          <p className={styles.roleDesc}>
            {profile.isOwner
              ? "You own this workspace. You have full access, and this role can’t be changed or removed."
              : profile.role.description || "Your role decides what you can see and do."}
          </p>
          <p className={styles.roleCount}>
            {profile.isOwner ? (
              "Every permission"
            ) : (
              <>
                <strong>{count}</strong> {count === 1 ? "permission" : "permissions"} across {profile.modules.length}{" "}
                {profile.modules.length === 1 ? "area" : "areas"}
              </>
            )}
          </p>
          {!profile.isOwner && <p className={styles.roleNote}>Need something else? Ask the owner or an admin to change your role.</p>}
        </section>

        {/* What you can do */}
        <section className={styles.can} aria-labelledby="profile-can">
          <h2 id="profile-can" className={styles.canTitle}>
            What you can do
          </h2>
          {profile.modules.length === 0 ? (
            <p className={app.muted}>Your role has no permissions yet. Ask the owner to give it access.</p>
          ) : (
            byCategory(profile.modules).map(([category, list]) => (
              <div key={category} className={styles.category}>
                <p className={styles.categoryName}>{category}</p>
                {list.map((m) => (
                  <div key={m.key} className={styles.area}>
                    <p className={styles.areaName}>{m.label}</p>
                    <ul className={styles.chips}>
                      {m.permissions.map((p) => (
                        <li key={p.key}>{p.label}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ))
          )}
        </section>
      </div>

      <ChangePassword />
    </>
  );
}
