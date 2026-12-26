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

type FactProps = { icon: typeof Users; children: React.ReactNode; detail?: string };

function Fact({ icon: Icon, children, detail }: FactProps) {
  return (
    <li className="flex gap-2">
      <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <div>
        {children}
        {detail && <div className="text-muted-foreground">{detail}</div>}
      </div>
    </li>
  );
}

// In a popup of the map: no paragraphs, which Leaflet spaces out.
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
          <Fact
            key={level}
            icon={Users}
            detail={`Moyenne du département : ${classSizes[level]![1].toLocaleString("fr-FR")}`}
          >
            {classSizeLabel(school, level)}
            {levels.length > 1 && (level === "maternelle" ? " en maternelle" : " en élémentaire")}
          </Fact>
        ))}
        {resultLabels(school).map((label) => (
          <Fact key={label} icon={Award}>
            {label}
          </Fact>
        ))}
        {social && (
          <Fact
            icon={House}
            detail={`Moyenne des établissements de ce type : ${social[1]}. Décrit les familles, pas la qualité de l'enseignement.`}
          >
            Milieu social : {social[0]} (indice IPS)
          </Fact>
        )}
        {services.length > 0 && <Fact icon={GraduationCap}>{services.join(" · ")}</Fact>}
      </ul>
      <div className="popup-actions">
        {school.web && (
          <a href={school.web} target="_blank" rel="noopener noreferrer">
            Site web
          </a>
        )}
        {school.phone && <a href={`tel:${school.phone.replaceAll(" ", "")}`}>Appeler</a>}
        <a href={reviewsUrl(school)} target="_blank" rel="noopener noreferrer">
          Avis et photos
        </a>
      </div>
    </>
  );
}
