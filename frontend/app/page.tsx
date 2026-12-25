import { Logo } from "@/components/logo";
import { EXAMPLE_PEOPLE, ParisExample } from "@/components/paris-example";
import { TripDiagram } from "@/components/trip-diagram";
import { buttonVariants } from "@/components/ui/button";
import { MAP_COLORS } from "@/lib/map-colors";
import { cn } from "@/lib/utils";
import { House } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

const TITLE = "The Good Spot : trouvez où vivre à mi-chemin";
const DESCRIPTION =
  "Deux lieux de travail, une seule adresse. Voyez où habiter en vrais temps de trajet, pas à vol d'oiseau.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { title: TITLE, description: DESCRIPTION, images: ["/og.jpg"] },
};

const WRAPPER = "mx-auto w-full max-w-6xl px-5 md:px-8";
const HEADING = "font-heading text-3xl leading-[1.05] font-bold text-balance md:text-4xl";

// Someone already signed in is sent on to the map.
const START = "/login?mode=inscription";

const LIMITS: [number, number] = [30, 30];
const HOUSINGS: { address: string; times: [number, number]; verdict: string; isLate?: boolean }[] = [
  { address: "5 rue Daguerre, 75014", times: [18, 16], verdict: "Dans la zone" },
  { address: "12 rue des Batignolles, 75017", times: [9, 24], verdict: "Dans la zone" },
  { address: "48 rue de Charonne, 75011", times: [19, 34], verdict: "4 min de trop pour Karim", isLate: true },
];

function Step({ drawing, title, children }: { drawing: ReactNode; title: string; children: ReactNode }) {
  return (
    <li>
      <svg aria-hidden viewBox="0 0 280 190" className="h-40 md:h-44">
        {drawing}
      </svg>
      <h3 className="mt-3 font-heading text-xl font-bold">{title}</h3>
      <p className="mt-1 text-muted-foreground">{children}</p>
    </li>
  );
}

const lea = <circle cx="95" cy="95" r="90" fill={MAP_COLORS.zone1} />;
const karim = <circle cx="185" cy="95" r="90" fill={MAP_COLORS.zone2} />;
const NAME = "fill-foreground font-heading text-[22px] font-bold";

export default function LandingPage() {
  return (
    <div className="min-h-dvh overflow-x-hidden">
      <header className={cn(WRAPPER, "flex items-center justify-between py-4")}>
        <Logo />
        <Link
          href="/login"
          className="flex min-h-11 items-center rounded-sm font-semibold hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          Se connecter
        </Link>
      </header>

      <main>
        <section className="relative md:h-[620px] md:overflow-hidden md:bg-[#edf1ef]">
          <div className={cn(WRAPPER, "relative z-10 md:flex md:h-full md:items-center")}>
            <div className="pt-6 pb-8 md:-ml-8 md:w-[520px] md:rounded-2xl md:bg-card md:p-10">
              <h1 className="font-heading text-5xl leading-none font-extrabold tracking-tight text-balance md:text-6xl">
                Un chez-vous qui convient à vous deux
              </h1>
              <p className="mt-5 text-lg text-muted-foreground">
                Deux lieux de travail, une seule adresse. Voyez où habiter en vrais temps de trajet,
                pas à vol d&apos;oiseau.
              </p>
              <Link
                href={START}
                className={cn(buttonVariants({ size: "lg" }), "mt-7 w-full md:w-auto")}
              >
                Trouver notre zone
              </Link>
              <p className="mt-3 text-center text-sm text-muted-foreground md:text-left">
                Gratuit, avec un compte pour garder votre recherche
              </p>
            </div>
          </div>
          <div className="relative h-[400px] overflow-hidden bg-[#edf1ef] md:absolute md:inset-0 md:h-auto">
            <ParisExample
              preload
              className="top-1/2 left-1/2 w-[1000px] md:left-[70%] md:w-[1600px]"
            />
          </div>
        </section>

        <section className={cn(WRAPPER, "py-14 md:py-24")}>
          <h2 className={HEADING}>Bleu et jaune font vert</h2>
          <ol className="mt-8 grid gap-10 md:grid-cols-3 md:gap-8">
            <Step
              title="Léa travaille à Opéra"
              drawing={
                <>
                  {lea}
                  <text x="95" y="102" textAnchor="middle" className={NAME}>
                    Léa
                  </text>
                </>
              }
            >
              On calcule tout ce qu&apos;elle atteint en 30 minutes porte à porte.
            </Step>
            <Step
              title="Karim travaille à Convention"
              drawing={
                <>
                  {lea}
                  {karim}
                  <circle cx="95" cy="95" r="90" fill="none" stroke={MAP_COLORS.intersectionOutline} strokeWidth="2" strokeDasharray="6 6" />
                  <text x="230" y="102" textAnchor="middle" className={NAME}>
                    Karim
                  </text>
                </>
              }
            >
              Même calcul, avec ses transports et sa durée à lui.
            </Step>
            <Step
              title="Vert : là où vivre"
              drawing={
                <>
                  {lea}
                  {karim}
                  <path
                    d="M140 17a90 90 0 0 1 0 156a90 90 0 0 1 0-156z"
                    fill={MAP_COLORS.intersection}
                    stroke={MAP_COLORS.intersectionOutline}
                    strokeWidth="4"
                  />
                  <House x="116" y="71" width="48" height="48" className="text-white" />
                </>
              }
            >
              La zone qui marche pour les deux. Testez-y chaque annonce.
            </Step>
          </ol>
        </section>

        <section className="bg-muted">
          <div className={cn(WRAPPER, "grid items-center gap-8 py-14 md:grid-cols-2 md:gap-16 md:py-24")}>
            <div>
              <h2 className={HEADING}>Qui fait le plus long trajet ? Ça se voit.</h2>
              <p className="mt-4 text-lg text-muted-foreground">
                Collez l&apos;adresse d&apos;une annonce : la maison au milieu, chacun de son côté.
                Plus la ligne est courte, plus le trajet l&apos;est aussi. Loyer, surface et notes
                restent au même endroit pendant toute la recherche.
              </p>
            </div>
            <ul className="divide-y divide-border rounded-xl border border-border bg-card">
              {HOUSINGS.map(({ address, times, verdict, isLate }) => (
                <li key={address} className="flex flex-col gap-1.5 px-4 py-4">
                  <p className="font-semibold">{address}</p>
                  <TripDiagram times={times} limits={LIMITS} people={[...EXAMPLE_PEOPLE]} />
                  <p className="flex items-baseline justify-between text-sm font-semibold">
                    <span className="text-base font-bold">
                      <span className="sr-only">Léa : </span>
                      {times[0]} min
                    </span>
                    <span className={isLate ? "text-destructive" : "text-primary"}>{verdict}</span>
                    <span className="text-base font-bold">
                      <span className="sr-only">Karim : </span>
                      {times[1]} min
                    </span>
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="bg-primary text-primary-foreground">
          <div
            className={cn(WRAPPER, "flex flex-col gap-7 py-14 md:flex-row md:items-center md:justify-between md:py-20")}
          >
            <h2 className="font-heading text-4xl leading-none font-extrabold text-balance md:text-5xl">
              Et vous, où est votre vert ?
            </h2>
            <Link
              href={START}
              className={cn(
                buttonVariants({ size: "lg" }),
                "bg-person2 text-foreground hover:bg-card focus-visible:ring-card"
              )}
            >
              Trouver notre zone
            </Link>
          </div>
        </section>
      </main>

      <footer
        className={cn(WRAPPER, "flex items-center justify-between gap-6 py-5 text-sm text-muted-foreground")}
      >
        <span>The Good Spot. Cartes © OpenStreetMap</span>
        <a
          href="https://github.com/St4r4x/the-good-spot"
          className="flex min-h-11 items-center rounded-sm text-foreground underline underline-offset-2 focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          GitHub
        </a>
      </footer>
    </div>
  );
}
