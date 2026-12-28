"use client";

import Link from "next/link";
import { RequirePermission } from "../../../_components/Can";
import app from "../../../_components/app.module.css";
import RoleEditor from "../_components/RoleEditor";

export default function NewRolePage() {
  return (
    <RequirePermission permission="roles.create">
      <ol className={app.crumbs}>
        <li>
          <Link href="/settings/roles">Roles &amp; permissions</Link>
        </li>
        <li aria-current="page">New role</li>
      </ol>
      <header className={app.pageHead}>
        <div>
          <h1 className={app.title}>New role</h1>
          <p className={app.sub}>Give the role a name, then choose what people in it can do.</p>
        </div>
      </header>
      <RoleEditor />
    </RequirePermission>
  );
}
