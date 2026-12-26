import { RULES_DATE, type Aid } from "@/lib/aids";

const KIND_TITLES: Record<Aid["kind"], string> = {
  here: "Pour ce logement",
  no: "Pas accessible",
  elsewhere: "À chercher ailleurs",
};

// Each aid, why they can have it or not, and who to ask.
export function BuyerAids({ aids }: { aids: Aid[] }) {
  const kinds = [...new Set(aids.map(({ kind }) => kind))];
  return (
    <>
      {kinds.map((kind) => (
        <div key={kind} className="pt-3">
          <h6 className="pb-1.5 font-semibold text-muted-foreground">{KIND_TITLES[kind]}</h6>
          <ul>
            {aids
              .filter((aid) => aid.kind === kind)
              .map(({ name, value, details }) => (
                <li key={name} className="flex flex-col gap-0.5 border-t border-border py-2">
                  <p className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-semibold">{name}</span>
                    <span className="shrink-0 font-bold">{value}</span>
                  </p>
                  <p className="text-muted-foreground">{details}</p>
                </li>
              ))}
          </ul>
        </div>
      ))}
      <p className="border-t border-border pt-2 text-muted-foreground">
        Règles de l&apos;État et d&apos;Action Logement au {RULES_DATE}, pour une résidence
        principale ; des plafonds changent chaque 1er janvier. La banque décide toujours. Un{" "}
        <a
          href="https://www.anil.org/qui-sommes-nous/reseau-des-adil/"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-primary hover:underline"
        >
          conseiller ADIL
        </a>{" "}
        vérifie votre dossier gratuitement.
      </p>
    </>
  );
}
