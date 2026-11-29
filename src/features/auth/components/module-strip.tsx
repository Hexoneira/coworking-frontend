export function ModuleStrip() {
  return (
    <div aria-hidden="true" className="flex items-center gap-4 px-6 py-4 md:hidden">
      <span className="h-0 flex-1 border-t-2 border-dashed border-cud-border-strong/50" />
      <svg viewBox="0 0 104 104" className="h-11 w-11">
        <g fill="var(--cud-brand)">
          <rect x="10" y="10" width="29" height="18" rx="1.5" />
          <rect x="65" y="10" width="29" height="18" rx="1.5" />
          <rect x="10" y="43" width="18" height="18" rx="1.5" />
          <rect x="76" y="43" width="18" height="18" rx="1.5" />
          <rect x="10" y="76" width="29" height="18" rx="1.5" />
          <rect x="65" y="76" width="29" height="18" rx="1.5" />
        </g>
        <rect x="43" y="39" width="18" height="26" rx="1.5" fill="var(--cud-accent)" />
        <path
          d="M39 19H43 M61 19H65 M28 52H43 M61 52H76 M39 85H43 M61 85H65"
          stroke="var(--cud-bg)"
          strokeWidth="2"
          strokeLinecap="square"
          fill="none"
        />
      </svg>
      <span className="h-0 flex-1 border-t-2 border-dashed border-cud-border-strong/50" />
    </div>
  );
}
