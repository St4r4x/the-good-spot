import { CardFact, CardLinks } from "@/components/place-card";
import {
  classSizeLabel,
  priorityLabel,
  resultLabels,
  reviewsUrl,
  type PrimaryLevel,
  type School,
} from "@/lib/schools";
import { Award, GraduationCap, House, Users } from "lucide-react";

const LEVELS: PrimaryLevel[] = ["maternelle", "elementaire"];

export function SchoolCard({ school }: { school: School }) {
  const { classSizes = {}, social } = school;
  const levels = LEVELS.filter((level) => classSizes[level]);
  // Lycées and private schools are never in it.
  const couldBePriority = /^(École|Collège).* publi(c|que)$/.test(school.type);
  const services = [
    school.canteen && "Cantine",
    priorityLabel(school) ?? (couldBePriority && "Hors éducation prioritaire"),
  ].filter(Boolean);
  return (
    <>
      <strong>{school.name}</strong>
      <div className="text-muted-foreground">
        {[school.type, school.address].filter(Boolean).join(" · ")}
      </div>
      <ul className="mt-2 flex flex-col gap-2">
        {levels.map((level) => (
          <CardFact
            key={level}
            icon={Users}
            detail={`Moyenne du département\u00a0: ${classSizes[level]![1].toLocaleString("fr-FR")}`}
          >
            {classSizeLabel(school, level)}
            {levels.length > 1 && (level === "maternelle" ? " en maternelle" : " en élémentaire")}
          </CardFact>
        ))}
        {resultLabels(school).map((label) => (
          <CardFact key={label} icon={Award}>
            {label}
          </CardFact>
        ))}
        {social && (
          <CardFact
            icon={House}
            detail={`Moyenne des établissements de ce type\u00a0: ${social[1]}. Décrit les familles, pas la qualité de l'enseignement.`}
          >
            Milieu social : {social[0]} (indice IPS)
          </CardFact>
        )}
        {services.length > 0 && <CardFact icon={GraduationCap}>{services.join(" · ")}</CardFact>}
      </ul>
      <CardLinks
        web={school.web}
        phone={school.phone}
        maps={{ label: "Avis et photos", url: reviewsUrl(school) }}
      />
    </>
  );
}
