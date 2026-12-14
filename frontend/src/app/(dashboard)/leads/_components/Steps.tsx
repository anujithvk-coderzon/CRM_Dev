import styles from "./leads.module.css";

// "1 Name → 2 Fields": where you are in creating a form.
export default function Steps({ current }: { current: 1 | 2 }) {
  const steps = ["Name the form", "Add its fields"];
  return (
    <ol className={styles.steps} aria-label="Create a form">
      {steps.map((label, i) => {
        const n = i + 1;
        const state = n < current ? "done" : n === current ? "current" : "next";
        return (
          <li key={label} className={styles.step} data-state={state} aria-current={state === "current" ? "step" : undefined}>
            {i > 0 && <span className={styles.stepLine} aria-hidden="true" />}
            <span className={styles.stepNum} aria-hidden="true">
              {state === "done" ? "✓" : n}
            </span>
            {label}
          </li>
        );
      })}
    </ol>
  );
}
