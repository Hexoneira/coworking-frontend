import Image from "next/image";

export function BrandLogo({
  width,
  className = "",
  priority = false,
}: Readonly<{
  width: number;
  className?: string;
  priority?: boolean;
}>) {
  const shared = {
    width: 520,
    height: 116,
    className: `h-auto ${className}`.trim(),
    style: { width: `${width}px` },
    priority,
  } as const;

  return (
    <>
      <Image
        src="/brand/logo-horizontal.svg"
        alt="Coworking-UD — Sistema de espacios y recursos compartidos"
        {...shared}
        className={`${shared.className} dark:hidden`}
      />
      <Image
        src="/brand/logo-inverso.svg"
        alt="Coworking-UD — Sistema de espacios y recursos compartidos"
        {...shared}
        className={`${shared.className} hidden dark:block`}
      />
    </>
  );
}
