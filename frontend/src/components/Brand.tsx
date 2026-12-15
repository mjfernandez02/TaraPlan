export default function Brand({ onClick }: { onClick: () => void }) {
  return (
    <button className="brand" onClick={onClick}>
      <span className="brand-mark">
        <svg viewBox="0 0 40 40" aria-hidden="true">
          <path d="M10 25 20 15l10 10" />
          <circle cx="10" cy="25" r="3" />
          <circle cx="20" cy="15" r="3" />
          <circle cx="30" cy="25" r="4" />
        </svg>
      </span>
      <span>TaraPlano</span>
    </button>
  );
}
