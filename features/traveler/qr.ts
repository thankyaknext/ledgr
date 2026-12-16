import "server-only";
import QRCode from "qrcode";
import { siteUrl } from "@/lib/env";

/** The link a printed traveler QR opens: no job or personal details, only an id and a key. */
export function travelerLink(shortId: string, token: string): string {
  return `${siteUrl().replace(/\/$/, "")}/t/${shortId}?k=${encodeURIComponent(token)}`;
}

/**
 * QR code as SVG. Error correction "Q" (about 25% of the code can be damaged)
 * keeps it readable on oily or worn shop paper. Black on white for any printer.
 */
export async function qrSvg(text: string): Promise<string> {
  return QRCode.toString(text, { type: "svg", errorCorrectionLevel: "Q", margin: 2, color: { dark: "#000000", light: "#ffffff" } });
}
