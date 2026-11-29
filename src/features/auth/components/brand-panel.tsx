import { PlantaComun } from "./planta-comun";

const COPY = {
  login: {
    eyebrow: "LA PLANTA COMÚN · TERCER PISO ADMINISTRATIVO",
    tagline: ["Un espacio común.", "Trabajo que deja huella."],
    description:
      "Seis oficinas, una sala de juntas y un coworking central. Un solo lugar para coordinar espacios y recursos compartidos.",
  },
  change: {
    eyebrow: "SEGURIDAD DE LA CUENTA · COWORKING-UD",
    tagline: ["Una contraseña nueva,", "el mismo espacio común."],
    description:
      "Tu contraseña actual es temporal. Crea una definitiva para proteger tu acceso y continuar en el tercer piso.",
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
      className={`relative flex flex-col gap-6 overflow-hidden border-t border-cud-border pt-7 sm:pt-9 xl:justify-center xl:border-0 xl:pt-0 ${className}`.trim()}
    >
      <div className="max-w-md">
        <p className="font-mono text-xs font-medium uppercase tracking-[0.12em] text-cud-text-muted">
          {copy.eyebrow}
        </p>
        <h2 className="mt-4 font-serif text-3xl leading-tight text-pretty text-cud-text sm:text-4xl lg:text-[2.75rem] lg:leading-[1.15]">
          {copy.tagline.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </h2>
        <p className="mt-4 max-w-sm text-base leading-6 text-cud-text-muted">
          {copy.description}
        </p>
      </div>
      <PlantaComun
        withAccessLine
        className="pointer-events-none h-auto w-full max-w-[360px] self-end lg:max-w-[420px]"
      />
    </aside>
  );
}
