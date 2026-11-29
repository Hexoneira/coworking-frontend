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

export function BrandPanel({ variant }: Readonly<{ variant: "login" | "change" }>) {
  const copy = COPY[variant];

  return (
    <div className="relative overflow-hidden bg-cud-hero-bg px-6 pb-32 pt-10 text-cud-hero-text sm:px-10 md:col-span-6 md:pb-10 lg:col-span-5">
      <div className="relative">
        <p className="font-mono text-xs uppercase tracking-[0.16em] text-cud-hero-muted">
          {copy.eyebrow}
        </p>
        <p className="mt-6 max-w-md font-serif text-2xl leading-snug text-pretty sm:text-3xl lg:text-4xl xl:max-w-lg xl:text-[2.75rem] xl:leading-[1.15]">
          {copy.tagline.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </p>
        <p className="mt-4 max-w-sm text-sm leading-relaxed text-cud-hero-muted">
          {copy.description}
        </p>
      </div>
      <PlantaComun
        withAccessLine
        className="pointer-events-none absolute right-0 bottom-[calc(var(--access-y)-180px)] hidden lg:block"
      />
      <PlantaComun className="pointer-events-none absolute bottom-6 right-6 h-24 w-24 md:h-48 md:w-48 lg:hidden" />
    </div>
  );
}
