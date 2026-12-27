import { Logo } from "@/components/logo";
import { EXAMPLE_PEOPLE, ParisExample } from "@/components/paris-example";
import { TripSummary } from "@/components/trip-diagram";
import { buttonVariants } from "@/components/ui/button";
import { MAP_COLORS } from "@/lib/map-colors";
import { cn } from "@/lib/utils";
import { Euro, GraduationCap, HandCoins, House, Link2, Trees, type LucideIcon } from "lucide-react";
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
const HEADING =
  "font-heading text-3xl leading-[1.08] font-bold tracking-tight text-balance md:text-4xl";
const TEXT = "text-[17px] leading-relaxed text-pretty text-muted-foreground lg:text-lg";
const FOCUS = "rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

function StartLink({ className }: { className?: string }) {
  return (
    // Someone already signed in is sent on to the map.
    <Link
      href="/login?mode=inscription"
      className={cn(buttonVariants({ size: "lg" }), "w-full text-[17px] md:w-auto md:px-9", className)}
    >
      Trouver notre zone
    </Link>
  );
}

const lea = <circle cx="64" cy="64" r="60" fill={MAP_COLORS.zone1} />;
const karim = <circle cx="124" cy="64" r="60" fill={MAP_COLORS.zone2} />;
const initial = (x: number, letter: string) => (
  <text x={x} y="74" textAnchor="middle" className="fill-foreground font-heading text-[30px] font-bold">
    {letter}
  </text>
);

const STEPS = [
  {
    title: "Léa travaille à Opéra",
    text: "En bleu, tout ce qu'elle atteint en 30 minutes, porte à porte.",
    drawing: (
      <>
        {lea}
        {initial(64, "L")}
      </>
    ),
  },
  {
    title: "Karim travaille à Convention",
    text: "En jaune, la même chose, avec ses transports et sa durée à lui.",
    drawing: (
      <>
        {lea}
        {karim}
        <circle
          cx="64"
          cy="64"
          r="60"
          fill="none"
          stroke={MAP_COLORS.intersectionOutline}
          strokeWidth="2.5"
          strokeDasharray="7 7"
        />
        {initial(154, "K")}
      </>
    ),
  },
  {
    title: "En vert, là où vivre",
    text: "Ce qui convient aux deux : c'est là que vous cherchez.",
    drawing: (
      <>
        {lea}
        {karim}
        <path
          d="M94 12a60 60 0 0 1 0 104a60 60 0 0 1 0-104z"
          fill={MAP_COLORS.intersection}
          stroke={MAP_COLORS.intersectionOutline}
          strokeWidth="4"
        />
        <House x="78" y="48" width="32" height="32" className="text-white" />
      </>
    ),
  },
];

const LIMITS: [number, number] = [30, 30];
const tripsOf = (minutes1: number, minutes2: number) => ({
  timeToWork1Minutes: minutes1,
  timeToWork2Minutes: minutes2,
  inZone: minutes1 <= LIMITS[0] && minutes2 <= LIMITS[1],
});

type Fact = { Icon: LucideIcon; title: string; value: string; more: string };

// What the sheet of the app really says of this place, at this price and with this income.
const FACTS: Fact[] = [
  { Icon: Euro, title: "Prix", value: "5 % au-dessus des ventes neuves", more: "7 580 €/m²" },
  {
    Icon: HandCoins,
    title: "Aides",
    value: "Prêt à taux zéro : 45 000 €",
    more: "Avec 62 000 € de revenus par an, à deux",
  },
  { Icon: GraduationCap, title: "Écoles", value: "Maternelle à 200 m", more: "Élémentaire à 460 m" },
  { Icon: Trees, title: "Autour", value: "Parc à 180 m, marché à 460 m", more: "Piscine à 520 m" },
];

function ExampleSheet() {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <p className="flex min-h-12 items-center gap-2.5 border-b border-border px-4 text-[15px] text-muted-foreground lg:px-5">
        <Link2 aria-hidden className="size-4.5 shrink-0" />
        <span className="truncate">bienici.com/annonce/vente/montrouge</span>
      </p>
      <div className="px-4 py-4 lg:px-5">
        <h3 className="font-heading text-[22px] leading-tight font-bold text-balance">
          Près du 40 avenue de la République
        </h3>
        <p className="pt-1 pb-3.5 text-[15px]">Montrouge · 470 000 € · 62 m² · Neuf</p>
        <TripSummary housing={tripsOf(29, 21)} limits={LIMITS} people={EXAMPLE_PEOPLE} />
      </div>
      <dl>
        {FACTS.map(({ Icon, title, value, more }) => (
          <div
            key={title}
            className="grid grid-cols-[22px_1fr] items-center gap-x-3.5 border-t border-border px-4 py-2.5 lg:px-5"
          >
            <Icon aria-hidden className="row-span-3 size-5.5 text-muted-foreground" />
            <dt className="text-[13px] leading-snug text-muted-foreground">{title}</dt>
            <dd className="leading-snug font-semibold">{value}</dd>
            <dd className="text-sm leading-snug text-muted-foreground">{more}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

const HOUSINGS = [
  { street: "5 rue Daguerre", town: "Paris 14e", trips: tripsOf(18, 16) },
  // One of each kind is enough on a phone.
  { street: "12 rue des Batignolles", town: "Paris 17e", trips: tripsOf(9, 24), isExtra: true },
  { street: "48 rue de Charonne", town: "Paris 11e", trips: tripsOf(19, 34) },
];

const QUESTIONS = [
  {
    question: "Où ça marche ?",
    answer: "En Île-de-France pour tout. Ailleurs en France, la zone, les trajets et les lieux.",
  },
  {
    question: "Quelles annonces ?",
    answer: "Un lien Bien'ici suffit. Pour les autres sites, donnez l'adresse.",
  },
  {
    question: "Et nos revenus ?",
    answer: "Demandés seulement si vous voulez calculer vos aides. Vous pouvez les effacer.",
  },
  {
    question: "D'où viennent les données ?",
    answer:
      "Île-de-France Mobilités, ventes de la DGFiP, Éducation nationale, OpenStreetMap.",
  },
];

const EXAMPLE = "L'exemple de Léa et Karim, qui veulent acheter.";
const RENT = "Vous louez ? La fiche garde les trajets, les écoles et le quartier, avec le loyer.";

function Wide({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn(WRAPPER, "py-13 lg:py-20", className)}>{children}</div>;
}

export default function LandingPage() {
  return (
    <div className="min-h-dvh overflow-x-hidden">
      <header className={cn(WRAPPER, "flex min-h-15 items-center justify-between gap-3 md:min-h-19")}>
        <Logo className="leading-tight max-[400px]:gap-2 max-[400px]:text-base max-[400px]:[&_img]:h-6" />
        <Link
          href="/login"
          className={cn("flex min-h-11 shrink-0 items-center font-semibold hover:underline", FOCUS)}
        >
          Se connecter
        </Link>
      </header>

      <main>
        <section className="relative md:h-150 md:overflow-hidden">
          <div className="relative h-86 overflow-hidden bg-map-backdrop md:absolute md:inset-0 md:h-auto">
            <ParisExample preload className="top-1/2 left-1/2 w-[830px] md:left-[70%] md:w-[1560px]" />
          </div>
          {/* The map goes on under it, on a phone too. */}
          <div className="relative -mt-6 rounded-t-3xl bg-card px-5 pt-7 pb-12 md:mx-auto md:mt-0 md:flex md:h-full md:max-w-6xl md:items-center md:rounded-none md:bg-transparent md:px-8 md:py-0 xl:px-0">
            <div className="md:w-125 md:rounded-2xl md:bg-card md:p-8 md:shadow-floating">
              <h1 className="font-heading text-[47px] leading-none font-extrabold tracking-tight text-balance md:text-6xl">
                Un chez-vous qui convient à vous deux
              </h1>
              <p className={cn(TEXT, "mt-4 md:mt-5")}>{DESCRIPTION}</p>
              <StartLink className="mt-6 md:mt-7" />
              <p className="mt-3 text-center text-sm text-muted-foreground md:text-left">
                Gratuit, pensé pour l&apos;Île-de-France
              </p>
            </div>
          </div>
        </section>

        <section className={cn(WRAPPER, "pb-14 md:pt-20 md:pb-22")}>
          <h2 className={HEADING}>Bleu et jaune font vert</h2>
          <ol className="mt-5 grid gap-5 md:mt-8 md:grid-cols-3 md:gap-12">
            {STEPS.map(({ title, text, drawing }) => (
              <li key={title} className="flex items-center gap-4 md:block">
                <svg aria-hidden viewBox="0 0 188 128" className="w-26 shrink-0 md:w-55">
                  {drawing}
                </svg>
                <div>
                  <h3 className="text-[17px] leading-snug font-bold text-balance md:mt-4 md:text-xl">
                    {title}
                  </h3>
                  <p className="mt-0.5 text-[15px] leading-snug text-pretty text-muted-foreground md:mt-1 md:text-[17px] md:leading-relaxed">
                    {text}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="bg-muted">
          <Wide className="lg:grid lg:grid-cols-[minmax(0,1fr)_460px] lg:items-center lg:gap-24">
            <div>
              <h2 className={cn(HEADING, "lg:text-[42px]")}>
                Collez une annonce.
                <br />
                Voici ce qu&apos;elle ne{"\u00a0"}dit{"\u00a0"}pas.
              </h2>
              <div className={cn(TEXT, "hidden flex-col gap-4 pt-5 lg:flex")}>
                <p>
                  Un lien Bien&apos;ici ou une adresse suffit. Nous ajoutons ce qui manque pour
                  décider : vos deux trajets, le prix des ventes voisines, vos aides, les écoles et
                  le quartier.
                </p>
                <p>{RENT}</p>
              </div>
              <p className={cn(TEXT, "pt-3 pb-5 lg:hidden")}>{EXAMPLE}</p>
            </div>
            <div className="max-w-115">
              <ExampleSheet />
              <p className="hidden pt-3 text-[15px] text-muted-foreground lg:block">{EXAMPLE}</p>
              <p className="pt-4 text-pretty text-muted-foreground lg:hidden">{RENT}</p>
            </div>
          </Wide>
        </section>

        <section>
          <Wide className="lg:grid lg:grid-cols-[460px_minmax(0,1fr)] lg:items-center lg:gap-24">
            <div className="lg:order-1">
              <h2 className={HEADING}>Qui fait le plus long trajet{"\u00a0"}? Ça se voit.</h2>
              <p className={cn(TEXT, "pt-3 pb-5 lg:pt-4 lg:pb-0")}>
                La maison au milieu, chacun de son côté. Plus la ligne est courte, plus le trajet
                l&apos;est aussi.
              </p>
            </div>
            <ul className="max-w-115 border-b border-border">
              {HOUSINGS.map(({ street, town, trips, isExtra }) => (
                <li key={street} className={cn("border-t border-border py-3.5", isExtra && "max-lg:hidden")}>
                  <p className="pb-2.5">
                    <strong>{street}</strong> <span className="text-muted-foreground">{town}</span>
                  </p>
                  <TripSummary housing={trips} limits={LIMITS} people={EXAMPLE_PEOPLE} />
                </li>
              ))}
            </ul>
          </Wide>
        </section>

        <section className={cn(WRAPPER, "pb-10 lg:pb-20")}>
          <h2 className={cn(HEADING, "text-2xl md:text-[28px]")}>Bon à savoir</h2>
          <dl className="mt-3 border-b border-border lg:mt-5 lg:grid lg:grid-cols-2 lg:gap-x-16 lg:border-b-0">
            {QUESTIONS.map(({ question, answer }) => (
              <div key={question} className="border-t border-border py-4">
                <dt className="text-[17px] font-bold">{question}</dt>
                <dd className="mt-1 text-pretty text-muted-foreground">{answer}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="bg-primary text-primary-foreground">
          <div
            className={cn(
              WRAPPER,
              "flex flex-col gap-6 py-12 md:flex-row md:items-center md:justify-between md:gap-12 md:py-18"
            )}
          >
            <h2 className="font-heading text-[38px] leading-[1.05] font-extrabold tracking-tight text-balance md:text-5xl">
              Et vous, où est votre vert{"\u00a0"}?
            </h2>
            <StartLink className="bg-card text-foreground hover:bg-secondary focus-visible:ring-card/60" />
          </div>
        </section>
      </main>

      <footer
        className={cn(WRAPPER, "flex items-center justify-between gap-6 py-3 text-sm text-muted-foreground")}
      >
        <span>Cartes © OpenStreetMap</span>
        <a
          href="https://github.com/St4r4x/the-good-spot"
          className={cn("flex min-h-11 items-center text-foreground underline underline-offset-2", FOCUS)}
        >
          GitHub
        </a>
      </footer>
    </div>
  );
}
