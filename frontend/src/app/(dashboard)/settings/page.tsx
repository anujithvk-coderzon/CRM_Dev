"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import app from "../_components/app.module.css";
import { useUser } from "../_components/UserContext";
import { settingsLinks } from "./links";

// /settings opens the first settings page you're allowed to use.
export default function SettingsHome() {
  const user = useUser();
  const router = useRouter();
  const first = settingsLinks(user)[0]?.href;

  useEffect(() => {
    if (first) router.replace(first);
  }, [first, router]);

  if (!user || first) return null;
  return (
    <div className={app.empty}>
      <p className={app.emptyTitle}>No settings for you</p>
      <p className={app.emptyText}>Your role doesn’t include any settings. Ask the owner if you need access.</p>
    </div>
  );
}
