import { useState } from "react";
import { localDate } from "../api";
import InfoHint from "./InfoHint";

export default function DateModeFields() {
  const [mode, setMode] = useState<"poll" | "fixed">("poll");

  return (
    <>
      <fieldset>
        <legend>
          How should you choose the date?{" "}
          <InfoHint>
            Choose “Find a day that works” so everyone can vote for future
            dates, or choose “The date is already set” to enter one confirmed
            date.
          </InfoHint>
        </legend>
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
          </span>
        </label>
      </fieldset>
      <div className={mode === "poll" ? "" : "hidden"}>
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
