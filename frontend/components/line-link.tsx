import { ViewLink } from "@/components/view-link";
import { useFocus } from "@/lib/use-focus";
import { cn } from "@/lib/utils";
import type { View } from "@/lib/view";
import { ChevronRight, type LucideIcon } from "lucide-react";

type LineLinkProps = {
  to: View;
  Icon?: LucideIcon;
  title: string;
  value: string;
  more?: string;
  // They have to give or choose something first.
  isToDo?: boolean;
  takesFocus?: boolean;
};

// One subject and its answer. It opens the rest.
export function LineLink({ to, Icon, title, value, more, isToDo, takesFocus = false }: LineLinkProps) {
  const ref = useFocus<HTMLAnchorElement>(takesFocus);
  return (
    <li className="border-t border-border">
      <ViewLink
        ref={ref}
        to={to}
        className="flex min-h-15 items-center gap-3.5 py-2 pr-3.5 pl-5 transition-colors duration-150 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset motion-reduce:transition-none"
      >
        {Icon && <Icon aria-hidden className="size-5.5 shrink-0 text-muted-foreground" />}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[13px] leading-snug text-muted-foreground">{title}</span>
          <span
            className={cn("line-clamp-2 text-[15px] leading-snug font-semibold", isToDo && "text-primary")}
          >
            {value}
          </span>
          {more && <span className="line-clamp-2 text-[13px] leading-snug text-muted-foreground">{more}</span>}
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
      </ViewLink>
    </li>
  );
}
