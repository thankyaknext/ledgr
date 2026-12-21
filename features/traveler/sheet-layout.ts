/** Shared by the PDF stamper (server) and the blank-margin check (browser). */
/** Header zone, in letter-landscape points from the top-left (also used by the blank-margin check). */
export const HEADER_LAYOUT = {
  designWidth: 792,
  /** Height of the band the header needs at the top of the page. */
  bandHeight: 88,
  left: { x: 40, labelW: 34, lineTo: 205 },
  qr: { x: 214, top: 8, size: 57.6 },
  right: { x: 500, labelW: 84, lineTo: 760 },
  baselines: [28, 46, 64],
} as const;

/** Areas that must be blank for "margin" mode, as fractions of page width/height from the top-left. */
export function headerZones(pageW: number, pageH: number) {
  const s = pageW / HEADER_LAYOUT.designWidth;
  const L = HEADER_LAYOUT;
  const z = (x0: number, x1: number, y0: number, y1: number) => ({ x: (x0 * s) / pageW, y: (y0 * s) / pageH, w: ((x1 - x0) * s) / pageW, h: ((y1 - y0) * s) / pageH });
  return [
    z(L.left.x, L.left.lineTo, 14, 70),
    z(L.qr.x, L.qr.x + L.qr.size + 55, L.qr.top, L.qr.top + L.qr.size + 12),
    z(L.right.x, L.right.lineTo, 14, 70),
  ];
}
