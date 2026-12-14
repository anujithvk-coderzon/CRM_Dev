"use client";

import { can, useUser } from "./UserContext";
import styles from "./app.module.css";

// Show children only if the user has the permission.
// <Can permission="users.invite"><button>Invite user</button></Can>
export function Can({ permission, children }: { permission: string; children: React.ReactNode }) {
  const user = useUser();
  return can(user, permission) ? <>{children}</> : null;
}

// Wrap a whole page. Someone who types the URL without permission sees a message, not a blank page.
export function RequirePermission({ permission, children }: { permission: string | string[]; children: React.ReactNode }) {
  const user = useUser();
  if (!user) return null; // still loading /auth/me
  const keys = Array.isArray(permission) ? permission : [permission];
  if (!keys.some((key) => can(user, key))) {
    return (
      <div className={styles.empty}>
        <p className={styles.emptyTitle}>No access</p>
        <p className={styles.emptyText}>You don’t have permission to view this page. Ask the owner if you need it.</p>
      </div>
    );
  }
  return <>{children}</>;
}
