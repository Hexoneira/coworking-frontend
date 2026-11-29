function SymbolGroup() {
  return (
    <g>
      <g fill="currentColor" opacity="0.16">
        <rect x="10" y="10" width="29" height="18" rx="1.5" />
        <rect x="65" y="10" width="29" height="18" rx="1.5" />
        <rect x="10" y="43" width="18" height="18" rx="1.5" />
        <rect x="76" y="43" width="18" height="18" rx="1.5" />
        <rect x="10" y="76" width="29" height="18" rx="1.5" />
        <rect x="65" y="76" width="29" height="18" rx="1.5" />
      </g>
      <rect x="43" y="39" width="18" height="26" rx="1.5" fill="var(--cud-hero-accent)" />
      <path
        d="M39 19H43 M61 19H65 M28 52H43 M61 52H76 M39 85H43 M61 85H65"
        stroke="var(--cud-hero-bg)"
        strokeWidth="2"
        strokeLinecap="square"
        fill="none"
      />
    </g>
  );
}

export function PlantaComun({
  className = "",
  withAccessLine = false,
}: Readonly<{
  className?: string;
  withAccessLine?: boolean;
}>) {
  if (withAccessLine) {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 360 330"
        width="360"
        height="330"
        className={className}
      >
        <g transform="translate(0 20) scale(2.5)">
          <SymbolGroup />
        </g>
        <line
          data-access-origin
          x1="152.5"
          y1="150"
          x2="360"
          y2="150"
          stroke="var(--cud-hero-accent)"
          strokeWidth="2"
          strokeDasharray="7 7"
        />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 104 104" className={className}>
      <SymbolGroup />
    </svg>
  );
}
