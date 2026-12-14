import { useMemo, useState } from "react";

type Props = {
  selected: string[];
  onChange: (dates: string[]) => void;
  minDate?: string;
  counts?: Record<string, number>;
  disabled?: boolean;
};

const toKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export default function DateCalendar({
  selected,
  onChange,
  minDate,
  counts = {},
  disabled = false,
}: Props) {
  const today = new Date();
  const [month, setMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  );
  const days = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7;
    const start = new Date(first);
    start.setDate(first.getDate() - offset);
    return Array.from({ length: 42 }, (_, index) => {
      const day = new Date(start);
      day.setDate(start.getDate() + index);
      return day;
    });
  }, [month]);

  function toggle(key: string) {
    onChange(
      selected.includes(key)
        ? selected.filter((date) => date !== key)
        : [...selected, key].sort(),
    );
  }

  return (
    <div className="date-calendar">
      <div className="calendar-heading">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() =>
            setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))
          }
        >
          ‹
        </button>
        <strong>
          {new Intl.DateTimeFormat("en", {
            month: "long",
            year: "numeric",
          }).format(month)}
        </strong>
        <button
          type="button"
          aria-label="Next month"
          onClick={() =>
            setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))
          }
        >
          ›
        </button>
      </div>
      <div className="calendar-grid" role="group" aria-label="Choose dates">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
          <span className="calendar-weekday" key={day}>
            {day}
          </span>
        ))}
        {days.map((day) => {
          const key = toKey(day);
          const inMonth = day.getMonth() === month.getMonth();
          const unavailable =
            minDate && key < minDate && !selected.includes(key);
          const count = counts[key];
          return (
            <button
              type="button"
              key={key}
              className={`calendar-day ${inMonth ? "" : "outside-month"} ${selected.includes(key) ? "selected" : ""}`}
              disabled={disabled || Boolean(unavailable)}
              aria-pressed={selected.includes(key)}
              aria-label={`${new Intl.DateTimeFormat("en", { dateStyle: "full" }).format(day)}${count === undefined ? "" : `, ${count} free`}`}
              onClick={() => toggle(key)}
            >
              <span>{day.getDate()}</span>
              {count !== undefined && <small>{count}</small>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
