import { UpLink } from "@/components/view-link";
import { useFocus } from "@/lib/use-focus";
import { cn } from "@/lib/utils";
import type { View } from "@/lib/view";
import type { ReactNode } from "react";

type PageTitleProps = {
  id?: string;
  // On a page that has no other title.
  isMain?: boolean;
  takesFocus?: boolean;
  className?: string;
  children: ReactNode;
};

export function PageTitle({ id, isMain, takesFocus = true, className, children }: PageTitleProps) {
  const ref = useFocus<HTMLHeadingElement>(takesFocus);
  const Title = isMain ? "h1" : "h2";
  return (
    <Title
      id={id}
      ref={ref}
      tabIndex={-1}
      className={cn("font-heading text-2xl leading-tight font-bold text-balance outline-none", className)}
    >
      {children}
    </Title>
  );
}

type SubPageProps = {
  parent: View;
  parentLabel: string;
  title: string;
  // When something else on the page is where to start.
  titleTakesFocus?: boolean;
  children: ReactNode;
};

// One subject, opened from another screen.
export function SubPage({ parent, parentLabel, title, titleTakesFocus, children }: SubPageProps) {
  return (
    <div className="flex flex-col px-5 pb-8">
      <UpLink to={parent} className="-ml-1.5 min-h-12 self-start">
        {parentLabel}
      </UpLink>
      <PageTitle takesFocus={titleTakesFocus}>{title}</PageTitle>
      {children}
    </div>
  );
}
