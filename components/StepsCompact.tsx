"use client";

import { useI18n } from "@/components/I18n";

/**
 * The Connect, Fund, Release steps as one quiet line, with the full text of each step in a closed accordion.
 * `now` is the current step (1 to 4; 4 means every step is done).
 */
export function StepsCompact({ steps, now, aria }: { steps: [string, string][]; now: number; aria: string }) {
  const { t } = useI18n();
  return (
    <details className="sp-compact">
      <summary aria-label={`${aria}: ${t.desk.stepsMore}`}>
        <ol className="sp-line" aria-label={aria}>
          {steps.map(([title], index) => {
            const number = index + 1;
            const state = now > number ? "done" : now === number ? "on" : "todo";
            return (
              <li key={title} className={state} aria-current={state === "on" ? "step" : undefined}>
                <span className="n">{state === "done" ? "✓" : number}</span>
                {title}
                {state !== "todo" ? <span className="sr-only"> ({state === "done" ? t.desk.stepDone : t.desk.stepCurrent})</span> : null}
              </li>
            );
          })}
        </ol>
      </summary>
      <ol className="sp-steps">
        {steps.map(([title, sub], index) => {
          const number = index + 1;
          const state = now > number ? "done" : now === number ? "on" : "todo";
          return (
            <li key={title} className={state}>
              <span className="n">{number}</span>
              <div>
                <b>{title}</b>
                <span>{sub}</span>
              </div>
            </li>
          );
        })}
      </ol>
    </details>
  );
}
