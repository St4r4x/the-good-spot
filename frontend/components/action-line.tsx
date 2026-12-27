import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";

// Something to do with what is on screen, on its own line. Also for a link.
export const ACTION_LINE =
  "flex min-h-13 w-full cursor-pointer items-center gap-3.5 px-5 text-left text-[15px] font-semibold outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset [&_svg]:size-5.5 [&_svg]:shrink-0";

type ActionLineProps = { Icon: LucideIcon } & ComponentProps<"button">;

export function ActionLine({ Icon, className, children, ...props }: ActionLineProps) {
  return (
    <button type="button" {...props} className={cn(ACTION_LINE, className)}>
      <Icon aria-hidden />
      {children}
    </button>
  );
}
