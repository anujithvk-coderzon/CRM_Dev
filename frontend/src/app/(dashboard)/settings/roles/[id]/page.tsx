"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { RequirePermission } from "../../../_components/Can";
import app from "../../../_components/app.module.css";
import RoleEditor from "../_components/RoleEditor";

export default function EditRolePage() {
  const { id } = useParams<{ id: string }>();
  return (
    <RequirePermission permission="roles.edit">
      <ol className={app.crumbs}>
        <li>
          <Link href="/settings/roles">Roles &amp; permissions</Link>
        </li>
        <li aria-current="page">Edit role</li>
      </ol>
      <header className={app.pageHead}>
        <div>
          <h1 className={app.title}>Edit role</h1>
          <p className={app.sub}>Changes apply right away to everyone with this role.</p>
        </div>
      </header>
      <RoleEditor roleId={id} />
    </RequirePermission>
  );
}
