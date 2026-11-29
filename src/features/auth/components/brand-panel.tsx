import Image from "next/image";

const COPY = {
  login: {
    eyebrow: "LA PLANTA COMÚN",
    tagline: ["Un espacio común.", "Trabajo que deja", "huella."],
    description:
      "Coordina espacios, recursos y encuentros de la comunidad universitaria.",
    footer: "TERCER PISO ADMINISTRATIVO · UNIVERSIDAD DISTRITAL",
  },
  change: {
    eyebrow: "SEGURIDAD DE LA CUENTA",
    tagline: ["Una contraseña nueva,", "el mismo espacio común."],
    description:
      "Tu contraseña actual es temporal. Crea una definitiva para proteger tu acceso y continuar en el tercer piso.",
    footer: "TERCER PISO ADMINISTRATIVO · UNIVERSIDAD DISTRITAL",
  },
} as const;

export function BrandPanel({
  variant,
  className = "",
}: Readonly<{ variant: "login" | "change"; className?: string }>) {
  const copy = COPY[variant];

  return (
    <aside
      aria-label="Contexto del tercer piso"
      className={`relative isolate flex min-h-[380px] flex-col justify-between gap-12 overflow-hidden bg-cud-auth-panel px-6 py-7 text-cud-hero-text sm:min-h-[440px] sm:px-10 sm:py-10 xl:min-h-[calc(100dvh-1rem)] xl:px-12 xl:py-12 2xl:px-16 2xl:py-14 ${className}`.trim()}
    >
      <div className="relative z-10">
        <Image
          src="/brand/logo-inverso.svg"
          alt="Coworking-UD — Sistema de espacios y recursos compartidos"
          width={520}
          height={116}
          className="h-auto w-[min(100%,230px)]"
          priority
        />
      </div>
      <div
        aria-hidden="true"
        className="cud-auth-grid pointer-events-none absolute bottom-[6%] right-[8%] hidden h-[min(26vw,200px)] w-[min(38%,280px)] xl:block"
      />
      <div className="relative z-10 max-w-[540px] py-2 xl:my-auto xl:py-10">
        <p className="font-mono text-xs font-medium uppercase tracking-[0.16em] text-cud-hero-muted">
          {copy.eyebrow}
        </p>
        <h2 className="mt-5 text-pretty text-4xl font-semibold leading-[1.08] tracking-tight text-cud-hero-text sm:text-5xl xl:max-w-[480px] xl:text-[2.75rem]">
          {copy.tagline.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </h2>
        <p className="mt-5 max-w-[440px] text-base leading-7 text-cud-hero-muted sm:text-lg">
          {copy.description}
        </p>
      </div>
      <p className="relative z-10 font-mono text-[11px] leading-5 tracking-[0.08em] text-cud-hero-text">
        {copy.footer}
      </p>
    </aside>
  );
}
