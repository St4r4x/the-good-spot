import { Logo } from "@/components/logo";
import { ParisExample } from "@/components/paris-example";
import Link from "next/link";

export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(420px,5fr)_7fr]">
      <main className="mx-auto flex w-full max-w-md flex-col px-5 pt-4 pb-10 lg:px-8 lg:pt-8">
        <Link href="/" className="flex min-h-11 w-fit items-center">
          <Logo />
        </Link>
        <div className="mt-6 lg:mt-12">{children}</div>
      </main>
      {/* Not on mobile: the form comes first there. */}
      <div className="relative hidden overflow-hidden bg-map-backdrop lg:block">
        <ParisExample className="top-1/2 left-1/2 w-[1600px]" />
      </div>
    </div>
  );
}
