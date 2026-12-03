import { z } from "zod";

const num = (label: string) =>
  z.preprocess(
    (v) => (typeof v === "string" ? (v.trim() === "" ? undefined : Number(v.replace(",", "."))) : v),
    z.number({ message: `Enter ${label}.` }).refine((n) => Number.isFinite(n), `Enter ${label}.`),
  );

export const siteSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "Enter a name.").max(80),
  lat: num("a latitude").pipe(z.number().min(-90).max(90, "Latitude must be between -90 and 90.")),
  lng: num("a longitude").pipe(z.number().min(-180).max(180, "Longitude must be between -180 and 180.")),
  radius_m: num("a radius").pipe(z.number().min(10, "Too small: use a radius of at least 10 m (a square side of at least 20 m).").max(5000, "Use at most 5,000 m.")),
  max_accuracy_m: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().min(5).max(5000).nullable(),
  ),
  shape: z.enum(["circle", "square"]),
  active: z.boolean(),
});
export type SiteInput = z.input<typeof siteSchema>;
