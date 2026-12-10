type Side = "Top" | "Bottom" | "Left" | "Right";
type Rect = { left: number; right: number; top: number; bottom: number };

export function atDockEdge(rect: Rect, side: Side, point: { x: number; y: number }): boolean {
  const { x, y } = point;
  if (x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom) return false;
  switch (side) {
    case "Top": return y - rect.top <= 2;
    case "Bottom": return rect.bottom - 1 - y <= 2;
    case "Left": return x - rect.left <= 2;
    case "Right": return rect.right - 1 - x <= 2;
  }
}

export function shouldHideDock(
  mode: "Never" | "Always" | "OnOverlap", overlapped: boolean, fullscreen: boolean, interacting: boolean,
): boolean {
  return !interacting && (fullscreen || mode === "Always" || (mode === "OnOverlap" && overlapped));
}
