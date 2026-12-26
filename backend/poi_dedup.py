import math
import unicodedata
from collections import defaultdict
from difflib import SequenceMatcher
from itertools import product

DUPLICATE_DISTANCE_METERS = 30
DUPLICATE_NAME_SIMILARITY = 0.8
EARTH_RADIUS_METERS = 6_371_000
# Wider than DUPLICATE_DISTANCE_METERS both ways up to 70 degrees of latitude, so
# duplicates are always in the same cell or in one that touches it.
CELL_SIZE_DEG = 0.001


def normalize_name(name: str | None) -> str:
    if name is None:
        return ""
    stripped = "".join(
        c for c in unicodedata.normalize("NFKD", name) if not unicodedata.combining(c)
    )
    return stripped.lower().strip()


def _distance_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = (
        math.sin(d_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    )
    return 2 * EARTH_RADIUS_METERS * math.asin(math.sqrt(a))


def _is_duplicate(poi_a: dict, poi_b: dict) -> bool:
    if poi_a["group"] != poi_b["group"]:
        return False

    if poi_a["osm_id"] is not None and poi_b["osm_id"] is not None:
        type_a, type_b = poi_a["osm_type"], poi_b["osm_type"]
        if type_a is None or type_b is None:
            return False
        # Geoapify reports osm_type as "n"/"w"/"r"; Overpass reports the full
        # word "node"/"way"/"relation". Compare on the first letter so the
        # same real-world OSM element matches across sources regardless of
        # which API's format it came from.
        return poi_a["osm_id"] == poi_b["osm_id"] and type_a[:1].lower() == type_b[:1].lower()

    distance = _distance_meters(poi_a["lat"], poi_a["lon"], poi_b["lat"], poi_b["lon"])
    if distance >= DUPLICATE_DISTANCE_METERS:
        return False

    name_a, name_b = normalize_name(poi_a["name"]), normalize_name(poi_b["name"])
    if not name_a or not name_b:
        return False
    similarity = SequenceMatcher(None, name_a, name_b).ratio()
    return similarity >= DUPLICATE_NAME_SIMILARITY


def _osm_key(poi: dict) -> tuple | None:
    if poi["osm_id"] is None or poi["osm_type"] is None:
        return None
    return poi["group"], poi["osm_id"], poi["osm_type"][:1].lower()


def _cell(poi: dict) -> tuple[int, int]:
    return math.floor(poi["lat"] / CELL_SIZE_DEG), math.floor(poi["lon"] / CELL_SIZE_DEG)


class _Index:
    """Positions of the kept POIs that a new one could duplicate.

    Only narrows the search: _is_duplicate still decides, so positions left
    behind by a replaced POI are harmless.
    """

    def __init__(self) -> None:
        self._by_osm: dict[tuple, list[int]] = defaultdict(list)
        self._by_cell: dict[tuple, list[int]] = defaultdict(list)

    @staticmethod
    def _kind(poi: dict) -> tuple[str, bool]:
        return poi["group"], poi["osm_id"] is None

    def add(self, position: int, poi: dict) -> None:
        if key := _osm_key(poi):
            self._by_osm[key].append(position)
        self._by_cell[(*self._kind(poi), *_cell(poi))].append(position)

    def candidates(self, poi: dict) -> list[int]:
        found = set(self._by_osm.get(_osm_key(poi), ()))
        # Two POIs that both have an OSM id are only compared by id.
        kinds = [True] if poi["osm_id"] is not None else [True, False]
        x, y = _cell(poi)
        for kind, dx, dy in product(kinds, (-1, 0, 1), (-1, 0, 1)):
            found.update(self._by_cell.get((poi["group"], kind, x + dx, y + dy), ()))
        return sorted(found)


def dedupe_pois(pois: list[dict]) -> list[dict]:
    kept: list[dict] = []
    index = _Index()
    for poi in pois:
        duplicate_index = next(
            (i for i in index.candidates(poi) if _is_duplicate(kept[i], poi)),
            None,
        )
        if duplicate_index is None:
            index.add(len(kept), poi)
            kept.append(poi)
        elif (
            poi["source"] == "geoapify"
            and kept[duplicate_index]["source"] != "geoapify"
        ):
            index.add(duplicate_index, poi)
            kept[duplicate_index] = poi
    return kept
