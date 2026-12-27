import { Logo } from "@/components/logo";
import { ParisExample } from "@/components/paris-example";
import { cn } from "@/lib/utils";
import Link from "next/link";
import type { ReactNode } from "react";

type AuthLayoutProps = {
  children: ReactNode;
  // Beside the form, on a computer. The example of the landing page unless there is better.
  aside?: ReactNode;
  // Then it has all of the screen of a phone.
  isQuestion?: boolean;
};

export function AuthLayout({ children, aside, isQuestion = false }: AuthLayoutProps) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(420px,5fr)_7fr]">
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-card px-5 pt-4 lg:px-8 lg:pt-8">
        <Link
          href="/"
          className={cn("min-h-11 w-fit items-center", isQuestion ? "hidden lg:flex" : "flex")}
        >
          <Logo />
        </Link>
        <div className={cn("flex flex-1 flex-col", isQuestion ? "lg:mt-8" : "mt-6 pb-10 lg:mt-12")}>
          {children}
        </div>
      </main>
      {/* Not on mobile: the form comes first there. */}
      <div className="sticky top-0 hidden h-dvh overflow-hidden bg-map-backdrop lg:block">
        {aside ?? <ParisExample className="top-1/2 left-1/2 w-[1600px]" />}
      </div>
    </div>
  );
}
