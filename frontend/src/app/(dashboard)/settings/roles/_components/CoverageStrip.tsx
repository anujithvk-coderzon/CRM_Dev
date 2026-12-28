import type { PermissionModule } from "./permissions";
import { coverage } from "./permissions";
import styles from "./roles.module.css";

// One small bar per module, filled by how much of that module the role can do.
export default function CoverageStrip({ modules, selected }: { modules: PermissionModule[]; selected: string[] }) {
  const rows = coverage(modules, selected);
  const summary = rows.map((r) => `${r.label} ${r.on} of ${r.total}`).join(", ");

  return (
    <div className={styles.strip} role="img" aria-label={`Access by module: ${summary}`}>
      {rows.map((r) => (
        <span key={r.key} className={styles.cell} title={`${r.label}: ${r.on}/${r.total}`}>
          <span className={styles.cellFill} style={{ "--fill": r.on / r.total } as React.CSSProperties} />
        </span>
      ))}
    </div>
  );
}
