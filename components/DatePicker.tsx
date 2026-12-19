"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useI18n } from "@/components/I18n";

const pad = (n: number) => String(n).padStart(2, "0");
const keyOf = (year: number, month: number, day: number) => `${year}-${pad(month + 1)}-${pad(day)}`;

/** `YYYY-MM-DDTHH:mm` (what datetime-local used) split into its parts. Anything else is treated as empty. */
function split(value: string): { date: string; hour: string; minute: string } | null {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(value);
  return match ? { date: match[1]!, hour: match[2]!, minute: match[3]! } : null;
}

/**
 * A calm date and time picker in the Waytern palette. The value is `YYYY-MM-DDTHH:mm` in the viewer's own time zone,
 * the same shape the native datetime-local input produced, so every deadline check keeps working.
 */
export function DatePicker({
  value,
  onChange,
  fieldName,
  name,
  invalid = false,
  required = false,
  labelledBy,
}: {
  value: string;
  onChange: (next: string) => void;
  fieldName?: string;
  name?: string;
  invalid?: boolean;
  required?: boolean;
  labelledBy?: string;
}) {
  const { t, locale } = useI18n();
  const p = t.create.datePicker;
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const parts = split(value);
  const today = useMemo(() => {
    const now = new Date();
    return keyOf(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);
  const seed = parts ? new Date(`${parts.date}T00:00`) : new Date();
  const [view, setView] = useState({ year: seed.getFullYear(), month: seed.getMonth() });

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent) {
        if (event.key === "Escape") setOpen(false);
        return;
      }
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const monthLabel = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(new Date(view.year, view.month, 1));
  const weekdays = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(locale, { weekday: "short" });
    // 2024-01-01 is a Monday; weeks start on Monday.
    return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(2024, 0, 1 + i)));
  }, [locale]);
  const first = new Date(view.year, view.month, 1);
  const offset = (first.getDay() + 6) % 7;
  const days = new Date(view.year, view.month + 1, 0).getDate();
  const cells: Array<number | null> = [...Array.from({ length: offset }, () => null), ...Array.from({ length: days }, (_, i) => i + 1)];

  const hour = parts?.hour ?? "23";
  const minute = parts?.minute ?? "59";
  const display = parts
    ? new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short" }).format(new Date(`${parts.date}T${parts.hour}:${parts.minute}`))
    : "";

  const pick = (day: number) => {
    onChange(`${keyOf(view.year, view.month, day)}T${hour}:${minute}`);
  };
  const setTime = (nextHour: string, nextMinute: string) => {
    const date = parts?.date ?? today;
    onChange(`${date}T${nextHour}:${nextMinute}`);
  };
  const shift = (delta: number) => {
    const next = new Date(view.year, view.month + delta, 1);
    setView({ year: next.getFullYear(), month: next.getMonth() });
  };
  const minutes = Array.from({ length: 12 }, (_, i) => pad(i * 5));
  if (!minutes.includes(minute)) minutes.push(minute);
  minutes.sort();

  return (
    <div className="dp" ref={root} data-field={fieldName}>
      <input type="hidden" name={name} value={value} required={required} readOnly />
      <button
        type="button"
        className="dp-field"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={`${id}-pop`}
        aria-labelledby={labelledBy}
        data-invalid={invalid || undefined}
        onClick={() => {
          if (!open) setView({ year: seed.getFullYear(), month: seed.getMonth() });
          setOpen(!open);
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="3" />
          <path d="M8 3v4M16 3v4M3 10h18" />
        </svg>
        <span className={display ? "" : "dp-empty"}>{display || p.placeholder}</span>
      </button>
      {open ? (
        <div className="dp-pop" id={`${id}-pop`} role="dialog" aria-label={p.label}>
          <div className="dp-head">
            <button type="button" className="dp-nav" aria-label={p.prev} onClick={() => shift(-1)}>‹</button>
            <b aria-live="polite">{monthLabel}</b>
            <button type="button" className="dp-nav" aria-label={p.next} onClick={() => shift(1)}>›</button>
          </div>
          <div className="dp-grid" role="grid">
            {weekdays.map((day) => (
              <span key={day} className="dp-wd" aria-hidden="true">{day}</span>
            ))}
            {cells.map((day, index) => {
              if (day === null) return <span key={`e${index}`} />;
              const key = keyOf(view.year, view.month, day);
              const past = key < today;
              return (
                <button
                  key={key}
                  type="button"
                  className={`dp-day${key === parts?.date ? " on" : ""}${key === today ? " today" : ""}`}
                  disabled={past}
                  aria-pressed={key === parts?.date}
                  onClick={() => pick(day)}
                >
                  {day}
                </button>
              );
            })}
          </div>
          <div className="dp-time">
            <span>{p.time}</span>
            <select aria-label={p.hour} value={hour} onChange={(event) => setTime(event.target.value, minute)}>
              {Array.from({ length: 24 }, (_, i) => pad(i)).map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
            <b aria-hidden="true">:</b>
            <select aria-label={p.minute} value={minute} onChange={(event) => setTime(hour, event.target.value)}>
              {minutes.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </div>
          <div className="dp-foot">
            <button type="button" className="dp-link" onClick={() => { onChange(""); setOpen(false); }}>{p.clear}</button>
            <button type="button" className="dp-link" onClick={() => { setView({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) - 1 }); }}>{p.today}</button>
            <button type="button" className="btn primary sm" onClick={() => setOpen(false)}>{p.done}</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
