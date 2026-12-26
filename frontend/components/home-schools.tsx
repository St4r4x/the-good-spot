import type { HousingMarker } from "@/lib/housing";
import { distanceLabel } from "@/lib/pois";
import {
  schoolFacts,
  schoolsOf,
  type HomeSchools as Found,
  type KnownSchool,
  type SchoolLevel,
  type SectorAnswer,
} from "@/lib/schools";
import { useEffect, useId, useState } from "react";

const LEVELS: { level: SchoolLevel; name: string; nearest: string }[] = [
  { level: "maternelle", name: "Maternelle", nearest: "Maternelle la plus proche" },
  { level: "elementaire", name: "Élémentaire", nearest: "Élémentaire la plus proche" },
  { level: "college", name: "Collège", nearest: "Collège le plus proche" },
];

type LevelProps = {
  level: SchoolLevel;
  label: string;
  answer: SectorAnswer;
  onShow: (school: KnownSchool) => void;
};

function Level({ level, label, answer, onShow }: LevelProps) {
  const { schools, name } = answer;
  return (
    <li className="border-t border-border py-2">
      <h4 className="text-muted-foreground">
        {label}
        {schools.length > 1 &&
          (level === "college"
            ? `, un de ces ${schools.length} collèges`
            : `, une de ces ${schools.length} écoles`)}
      </h4>
      {name && <p>La ville ne précise pas celle du secteur « {name} ».</p>}
      {schools.length === 0 && <p>Aucun établissement public dans la commune.</p>}
      {schools.map((school) => (
        <div key={school.id}>
          <div className="-my-1 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onShow(school)}
              title="Voir sur la carte"
              className="min-h-11 min-w-0 cursor-pointer py-1 text-left font-semibold text-primary hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 md:min-h-7"
            >
              {school.name}
            </button>
            <span className="shrink-0">{distanceLabel(school.meters)}</span>
          </div>
          {schoolFacts(school, level === "college" ? undefined : level).map((fact) => (
            <p key={fact} className="text-muted-foreground">
              {fact}
            </p>
          ))}
        </div>
      ))}
    </li>
  );
}

// Where the sectors come from, and what to do without them.
function Sources({ maternelle, elementaire, college }: Found) {
  const primary = [maternelle, elementaire];
  const year = primary.find((answer) => answer.year)?.year;
  const unknown = primary.find(({ kind, name }) => kind === "nearest" && !name);
  const town = unknown?.schools[0]?.town;
  return (
    <div className="border-t border-border pt-2 text-muted-foreground">
      {unknown ? (
        <p>
          Les secteurs de maternelle et d&apos;élémentaire ne sont pas publiés pour cette adresse : la
          mairie les donne.{" "}
          {town && (
            <a
              href={`https://www.google.com/search?${new URLSearchParams({ q: `secteur scolaire école ${town}` })}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-primary underline underline-offset-2"
            >
              Chercher les secteurs ({town})
            </a>
          )}
        </p>
      ) : (
        <p>Secteurs publiés par la ville{year && ` (${year})`}. À confirmer auprès de la mairie.</p>
      )}
      {college.kind === "sector" && <p>Collège : carte scolaire du ministère de l&apos;Éducation nationale.</p>}
    </div>
  );
}

type HomeSchoolsProps = {
  housing: HousingMarker;
  onShow: (school: KnownSchool) => void;
};

// The public schools that the children living there would go to.
export function HomeSchools({ housing, onShow }: HomeSchoolsProps) {
  const id = useId();
  const [found, setFound] = useState<Found | "loading" | "error" | null>("loading");
  const { lat, lon, resolvedAddress } = housing;

  useEffect(() => {
    let isCurrent = true;
    schoolsOf({ lat, lon, resolvedAddress }).then(
      (schools) => isCurrent && setFound(schools),
      () => isCurrent && setFound("error")
    );
    return () => {
      isCurrent = false;
    };
  }, [lat, lon, resolvedAddress]);

  if (!found) return null;
  return (
    <section aria-labelledby={id} className="mt-2 rounded-lg bg-card px-3 py-2 text-xs">
      <h3 id={id} className="pb-2 text-sm font-semibold">
        Écoles de secteur
      </h3>
      {found === "loading" && <p role="status">Recherche des écoles…</p>}
      {found === "error" && <p role="alert">Les écoles n&apos;ont pas pu être chargées.</p>}
      {typeof found === "object" && (
        <>
          <ul>
            {LEVELS.map(({ level, name, nearest }) => (
              <Level
                key={level}
                level={level}
                label={found[level].kind === "nearest" ? nearest : name}
                answer={found[level]}
                onShow={onShow}
              />
            ))}
          </ul>
          <Sources {...found} />
        </>
      )}
    </section>
  );
}
