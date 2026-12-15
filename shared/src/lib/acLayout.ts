// Where the autocomplete popup goes inside a pane (FG-015). It always fits the pane's width, however
// narrow, and takes the side of the cursor with more room, with a height that keeps it inside.

export interface PopupGeometry {
  width: number;
  left: number;
  top: number;
  maxHeight: number;
  above: boolean;
}

const MARGIN = 8;
const ROW = 30;
const CHROME = 28;

export function popupGeometry(rect: { left: number; top: number; cellHeight: number }, hostW: number, hostH: number, items: number): PopupGeometry {
  const width = Math.max(96, Math.min(380, hostW - 2 * MARGIN));
  const left = Math.min(Math.max(MARGIN, rect.left), Math.max(MARGIN, hostW - width - MARGIN));
  const wanted = Math.min(256, Math.max(1, items) * ROW + CHROME);
  const below = hostH - (rect.top + rect.cellHeight) - 4 - MARGIN;
  const above = rect.top - 4 - MARGIN;
  const placeAbove = below < wanted && above > below;
  const room = placeAbove ? above : below;
  const maxHeight = Math.max(56, Math.min(wanted, room));
  const top = placeAbove ? Math.max(MARGIN, rect.top - 4 - maxHeight) : rect.top + rect.cellHeight + 4;
  return { width, left, top, maxHeight, above: placeAbove };
}
