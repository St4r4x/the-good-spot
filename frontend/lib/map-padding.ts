type Rect = Pick<DOMRect, "left" | "top" | "right" | "bottom">;

type MapPadding = {
  paddingTopLeft: [number, number];
  paddingBottomRight: [number, number];
};

const MARGIN = 24;

// The panel floats over the map, so fitting to the full map size would centre
// the zone underneath it. Reserve the covered side: left when the panel sits
// beside the map (desktop), bottom when it is a full-width sheet (mobile).
export function visiblePadding(map: Rect, panel: Rect | null): MapPadding {
  let left = MARGIN;
  let bottom = MARGIN;
  if (panel) {
    const isBottomSheet = panel.right - panel.left >= map.right - map.left;
    if (isBottomSheet) bottom += map.bottom - panel.top;
    else left += panel.right - map.left;
  }
  return { paddingTopLeft: [left, MARGIN], paddingBottomRight: [MARGIN, bottom] };
}
