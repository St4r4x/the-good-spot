import { cn } from "@/lib/utils";

type FieldErrorProps = { id?: string; className?: string; children?: string | null };

// Under what is to be corrected.
export function FieldError({ id, className, children }: FieldErrorProps) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className={cn("text-sm font-semibold text-destructive", className)}>
      {children}
    </p>
  );
}
