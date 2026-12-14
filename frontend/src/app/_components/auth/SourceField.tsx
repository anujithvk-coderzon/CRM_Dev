import styles from "./auth.module.css";

// The five places leads come from. Each correct field connects one more.
export const SOURCES = ["WhatsApp", "Gmail", "Website", "Ad campaigns", "Public API"] as const;

const ROW_Y = [70, 165, 260, 355, 450];
const HUB = { x: 560, y: 260 };

function pathFor(y: number) {
  return `M150 ${y} C 360 ${y}, 380 ${HUB.y}, ${HUB.x} ${HUB.y}`;
}

/**
 * Signature moment: lines from every lead source converge into one hub.
 * `connected` (0–5) = how many sources are lit.
 * Decorative only (aria-hidden); the same state is announced as text by the parent.
 */
export default function SourceField({ connected }: { connected: number }) {
  const complete = connected >= SOURCES.length;

  return (
    <svg className={styles.field} viewBox="0 0 600 520" aria-hidden="true" focusable="false">
      {SOURCES.map((name, i) => {
        const y = ROW_Y[i] ?? 0;
        const lit = i < connected;
        return (
          <g key={name} className={lit ? styles.lit : undefined}>
            <path className={styles.track} d={pathFor(y)} />
            <path className={styles.wire} d={pathFor(y)} pathLength={1} />
            <path className={styles.packet} d={pathFor(y)} pathLength={1} style={{ animationDelay: `${i * 0.35}s` }} />
            <circle className={styles.port} cx={150} cy={y} r={4} />
            <text className={styles.sourceLabel} x={130} y={y} textAnchor="end" dominantBaseline="middle">
              {name}
            </text>
          </g>
        );
      })}
      <g className={complete ? styles.hubOn : undefined}>
        <circle className={styles.hubRing} cx={HUB.x} cy={HUB.y} r={18} />
        <circle className={styles.hub} cx={HUB.x} cy={HUB.y} r={7} />
      </g>
    </svg>
  );
}
