import { Logo } from "@/components/logo";
import { buttonVariants } from "@/components/ui/button";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Page introuvable | The Good Spot",
};

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-start justify-center gap-5 px-6 md:mx-auto md:w-full md:max-w-2xl">
      <Logo />
      <h1 className="font-heading text-4xl font-bold text-balance">Cette adresse n&apos;existe pas</h1>
      <p className="text-muted-foreground">
        La page a changé de place, ou le lien contient une erreur.
      </p>
      <Link href="/" className={buttonVariants()}>
        Retour à l&apos;accueil
      </Link>
    </main>
  );
}
