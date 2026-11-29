import { Button } from "@/components/ui/button";

export function AuthSubmitButton({
  isSubmitting,
  idleLabel,
  pendingLabel,
  statusMessage,
}: Readonly<{
  isSubmitting: boolean;
  idleLabel: string;
  pendingLabel: string;
  statusMessage: string;
}>) {
  return (
    <>
      <Button
        type="submit"
        variant="primary"
        disabled={isSubmitting}
        className="mt-1 w-full sm:w-fit sm:min-w-[172px]"
        data-access-target
      >
        {isSubmitting ? (
          <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle
              cx="12"
              cy="12"
              r="9"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="42"
              strokeDashoffset="14"
            />
          </svg>
        ) : null}
        {isSubmitting ? pendingLabel : idleLabel}
      </Button>
      <p role="status" aria-live="polite" className="sr-only">
        {isSubmitting ? statusMessage : ""}
      </p>
    </>
  );
}
