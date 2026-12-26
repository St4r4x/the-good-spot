type Rect = Pick<DOMRect, "left" | "top" | "right" | "bottom">;

type MapPadding = {
  paddingTopLeft: [number, number];
  paddingBottomRight: [number, number];
};

const MARGIN = 24;

// What floats over the map would hide what it is fitted to. Reserve the covered side: left for
// a panel (desktop), bottom for a card about as wide as the map (mobile).
// `topBar` is whatever lies along the top edge.
export function visiblePadding(map: Rect, panels: Rect[], topBar: Rect | null = null): MapPadding {
  let left = MARGIN;
  let bottom = MARGIN;
  const top = MARGIN + (topBar ? topBar.bottom - map.top : 0);
  for (const panel of panels) {
    const isAtBottom = panel.right - panel.left > (map.right - map.left) / 2;
    if (isAtBottom) bottom = Math.max(bottom, MARGIN + map.bottom - panel.top);
    else left = Math.max(left, MARGIN + panel.right - map.left);
  }
  return { paddingTopLeft: [left, top], paddingBottomRight: [MARGIN, bottom] };
}
