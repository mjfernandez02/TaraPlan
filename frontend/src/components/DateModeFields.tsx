import { useState } from "react";
import { localDate } from "../api";

export default function DateModeFields() {
  const [mode, setMode] = useState<"poll" | "fixed">("poll");

  return (
    <>
      <fieldset>
        <legend>How should you choose the date?</legend>
        <label className="choice">
          <input
            type="radio"
            name="dateMode"
            value="poll"
            checked={mode === "poll"}
            onChange={() => setMode("poll")}
          />
          <span>
            <strong>Find a day that works</strong>
            <small>Everyone can pick all dates they’re free.</small>
          </span>
        </label>
        <label className="choice">
          <input
            type="radio"
            name="dateMode"
            value="fixed"
            checked={mode === "fixed"}
            onChange={() => setMode("fixed")}
          />
          <span>
            <strong>The date is already set</strong>
            <small>Add one confirmed date for everyone.</small>
          </span>
        </label>
      </fieldset>
      <div className={mode === "poll" ? "" : "hidden"}>
        <label>
          Possible dates <span className="optional">Add one or more</span>
          <div className="date-inputs">
            <input
              type="date"
              name="dates"
              min={localDate()}
              required={mode === "poll"}
            />
            <input type="date" name="dates" min={localDate()} />
            <input type="date" name="dates" min={localDate()} />
          </div>
          <small className="field-help">
            Your group can choose every date that works for them.
          </small>
        </label>
        <label>
          Voting deadline <span className="optional">Optional</span>
          <input type="date" name="votingDeadline" min={localDate()} />
        </label>
      </div>
      <div className={mode === "fixed" ? "" : "hidden"}>
        <label>
          Confirmed event date
          <input
            type="date"
            name="fixedDate"
            min={localDate()}
            required={mode === "fixed"}
          />
        </label>
      </div>
    </>
  );
}
