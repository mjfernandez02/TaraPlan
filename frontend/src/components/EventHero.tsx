import type { Plan, PlanOption } from "../planTypes";
type Props = { plan: Plan; selectedOption?: PlanOption; eventDateText: string; isOwner: boolean; onEdit: () => void; onDelete: () => void };
export default function EventHero({ plan, selectedOption, eventDateText, isOwner, onEdit, onDelete }: Props) {
  return (
      <header className="event-hero">
        <div>
          <span className="eyebrow">THE DAY IS SET</span>
          <h1>{plan.title}</h1>
          {selectedOption && <h2>{selectedOption.title}</h2>}
          <div className="event-facts">
            <span>▣ {eventDateText}</span>
            {plan.eventTime && <span>◷ {plan.eventTime}</span>}
            {plan.eventLocation && <span>⌖ {plan.eventLocation}</span>}
          </div>
          {selectedOption?.description && <p>{selectedOption.description}</p>}
        </div>
        {isOwner && (
          <div className="event-owner-actions">
            <button
              className="button primary"
              onClick={onEdit}
            >
              Edit event details
            </button>
            <button
              className="event-delete-button"
              onClick={onDelete}
            >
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
