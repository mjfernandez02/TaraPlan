import type { Plan, PlanOption } from "../planTypes";

type Props = {
  plan: Plan;
  selectedOption?: PlanOption;
  eventDateText: string;
  isOwner: boolean;
  onEdit: () => void;
  onDelete: () => void;
};

export default function EventHero({
  plan,
  selectedOption,
  eventDateText,
  isOwner,
  onEdit,
  onDelete,
}: Props) {
  return (
    <header
      className={`event-hero ${isOwner ? "event-owner" : "event-viewer"}`}
    >
      <div className="event-hero-copy">
        <span className="eyebrow">THE DAY IS SET</span>
        <h1>{plan.title}</h1>
        {selectedOption && (
          <div className="event-idea">
            <span className="event-detail-label">PLAN IDEA</span>
            <h2>{selectedOption.title}</h2>
          </div>
        )}
        {selectedOption?.description && (
          <p className="event-hero-description">{selectedOption.description}</p>
        )}
      </div>

      <div
        className={`event-meta-grid ${!plan.eventTime && !plan.eventLocation ? "event-meta-single" : ""}`}
        aria-label="Event details"
      >
        <div className="event-meta-item">
          <span className="event-detail-label">DATE</span>
          <strong>{eventDateText}</strong>
        </div>
        {plan.eventTime && (
          <div className="event-meta-item">
            <span className="event-detail-label">TIME</span>
            <strong>{plan.eventTime}</strong>
          </div>
        )}
        {plan.eventLocation && (
          <div className="event-meta-item event-meta-location">
            <span className="event-detail-label">LOCATION</span>
            <strong>{plan.eventLocation}</strong>
          </div>
        )}
      </div>

      {isOwner && (
        <div className="event-owner-actions">
          <button className="button primary" onClick={onEdit}>
            Edit event details
          </button>
          <button className="event-delete-button" onClick={onDelete}>
            <MenuTrashIcon />
            Delete event
          </button>
        </div>
      )}
    </header>
  );
}

function MenuTrashIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3" />
    </svg>
  );
}
