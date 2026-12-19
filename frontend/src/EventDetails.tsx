import { useEffect, useState } from "react";
import useEventActions from "./hooks/useEventActions";
import EventDialogs from "./components/EventDialogs";
import EventSections from "./components/EventSections";
import EventHero from "./components/EventHero";
import SelectControl from "./components/SelectControl";
import { downloadEventPdf } from "./downloadEventPdf";
import type { Contribution, Plan, PlanCost, PlanNeed, User } from "./planTypes";
import PlanMembers from "./components/PlanMembers";

type Dialog =
  | "event"
  | "event-delete"
  | "need-add"
  | "need-edit"
  | "need-delete"
  | "cost-add"
  | "cost-edit"
  | "cost-delete"
  | "payment"
  | "contribution-add"
  | "proof"
  | null;

const eventDate = (date?: string) =>
  date
    ? new Intl.DateTimeFormat("en-PH", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${date}T00:00:00Z`))
    : "Date to be confirmed";
const php = (amount: number) =>
  new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    maximumFractionDigits: 2,
  }).format(amount);

export default function EventDetails({
  plan,
  user,
  onPlanChange,
  onBack,
  onDelete,
  notify,
  onLeave,
}: {
  plan: Plan;
  user: User;
  onPlanChange: (plan: Plan) => void;
  onBack: () => void;
  onDelete: () => void;
  notify: (message: string) => void;
  onLeave: () => void;
}) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const [need, setNeed] = useState<PlanNeed | null>(null);
  const [cost, setCost] = useState<PlanCost | null>(null);
  const [contribution, setContribution] = useState<Contribution | null>(null);
  const [contributionStatus, setContributionStatus] = useState<
    "unmarked" | "marked_paid"
  >("unmarked");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [removeProof, setRemoveProof] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");
  const [proofView, setProofView] = useState<{
    dataUrl: string;
    name?: string;
  } | null>(null);
  const [eventTime, setEventTime] = useState(plan.eventTime ?? "");
  const [eventLocation, setEventLocation] = useState(plan.eventLocation ?? "");
  const [busy, setBusy] = useState(false);

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  const totalCost = plan.costs.reduce((sum, item) => sum + item.amount, 0);
  const memberCount = plan.contributions.length;
  const totalContributions = plan.contributions.reduce(
    (sum, item) => sum + item.amount,
    0,
  );
  const paidCount = plan.contributions.filter(
    (item) => item.status === "marked_paid",
  ).length;
  const paidAmount = plan.contributions.reduce(
    (sum, item) => sum + (item.status === "marked_paid" ? item.amount : 0),
    0,
  );
  const progress = totalCost
    ? Math.min(100, Math.round((paidAmount / totalCost) * 100))
    : 0;
  const selectedOption = plan.options.find(
    (item) => item.id === plan.finalOptionId,
  );

  const actions = useEventActions({
    plan,
    user,
    notify,
    onPlanChange,
    onDelete,
    dialog,
    setDialog,
    need,
    setNeed,
    cost,
    setCost,
    setContribution,
    contributionStatus,
    setContributionStatus,
    proofFile,
    setProofFile,
    removeProof,
    setRemoveProof,
    setPreviewUrl,
    setProofView,
    eventTime,
    setBusy,
  });

  const mayManage = (creatorId: string) =>
    creatorId === user.id || plan.ownerId === user.id;
  const eventDateText = eventDate(plan.finalDate);

  return (
    <section className="event-page">
      <div className="event-toolbar">
        <button className="back" onClick={onBack}>
          ← My plans
        </button>
        <span className="eyebrow">
          CONFIRMED PLAN · {eventDateText.toUpperCase()}
        </span>
        <button
          className="button outline"
          onClick={() => {
            try {
              downloadEventPdf(plan);
              notify("Event details downloaded to your device.");
            } catch {
              notify(
                "Could not create the event details PDF. Please try again.",
              );
            }
          }}
        >
          Download event details
        </button>
      </div>
      <EventHero
        plan={plan}
        selectedOption={selectedOption}
        eventDateText={eventDateText}
        isOwner={plan.ownerId === user.id}
        onEdit={() => {
          setEventTime(plan.eventTime ?? "");
          setEventLocation(plan.eventLocation ?? "");
          setDialog("event");
        }}
        onDelete={() => setDialog("event-delete")}
      />

      <PlanMembers
        plan={plan}
        user={user}
        onPlanChange={onPlanChange}
        onLeave={onLeave}
        notify={notify}
      />

      <EventSections
        plan={plan}
        userId={user.id}
        busy={busy}
        php={php}
        totalCost={totalCost}
        memberCount={memberCount}
        totalContributions={totalContributions}
        paidCount={paidCount}
        progress={progress}
        mayManage={mayManage}
        openNeed={actions.openNeed}
        openCost={actions.openCost}
        openPayment={actions.openPayment}
        openAddContribution={actions.openAddContribution}
        viewProof={actions.viewProof}
      />
      <EventDialogs
        dialog={dialog}
        setDialog={setDialog}
        busy={busy}
        plan={plan}
        userId={user.id}
        eventLocation={eventLocation}
        eventTime={eventTime}
        setEventTime={setEventTime}
        need={need}
        cost={cost}
        contribution={contribution}
        contributionStatus={contributionStatus}
        setContributionStatus={setContributionStatus}
        previewUrl={previewUrl}
        removeProof={removeProof}
        setRemoveProof={setRemoveProof}
        proofView={proofView}
        TimePicker={TimePicker}
        saveEvent={actions.saveEvent}
        deleteEvent={actions.deleteEvent}
        saveNeed={actions.saveNeed}
        deleteNeed={actions.deleteNeed}
        saveCost={actions.saveCost}
        deleteCost={actions.deleteCost}
        saveContribution={actions.saveContribution}
        chooseProof={actions.chooseProof}
      />
    </section>
  );
}

function TimePicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const match = value.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  const [hour, setHour] = useState(match?.[1] ?? "08");
  const [minute, setMinute] = useState(match?.[2] ?? "00");
  const [period, setPeriod] = useState(match?.[3]?.toUpperCase() ?? "AM");
  return (
    <div className="time-picker">
      <span>
        Meet-up time <small>Optional</small>
      </span>
      <div className="time-input-row">
        <label>
          Hour
          <SelectControl
            value={hour}
            onChange={(value) => {
              setHour(value);
              onChange(`${value}:${minute} ${period}`);
            }}
            options={Array.from({ length: 12 }, (_, index) =>
              String(index + 1).padStart(2, "0"),
            ).map((item) => ({ value: item, label: item }))}
          />
        </label>
        <span className="time-separator" aria-hidden="true">
          :
        </span>
        <label>
          Minute
          <SelectControl
            value={minute}
            onChange={(value) => {
              setMinute(value);
              onChange(`${hour}:${value} ${period}`);
            }}
            options={["00", "15", "30", "45"].map((item) => ({
              value: item,
              label: item,
            }))}
          />
        </label>
        <div className="period-field">
          <span>Period</span>
          <div className="period-switch" role="group" aria-label="AM or PM">
            <button
              type="button"
              className={period === "AM" ? "active" : ""}
              onClick={() => {
                setPeriod("AM");
                onChange(`${hour}:${minute} AM`);
              }}
            >
              AM
            </button>
            <button
              type="button"
              className={period === "PM" ? "active" : ""}
              onClick={() => {
                setPeriod("PM");
                onChange(`${hour}:${minute} PM`);
              }}
            >
              PM
            </button>
          </div>
        </div>
      </div>
      {value && (
        <button
          type="button"
          className="clear-time"
          onClick={() => onChange("")}
        >
          Clear time
        </button>
      )}
    </div>
  );
}
