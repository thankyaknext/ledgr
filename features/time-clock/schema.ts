import { z } from "zod";

export const punchSchema = z.object({
  action: z.enum(["in", "out"]),
  idempotencyKey: z.string().uuid(),
  deviceId: z.string().min(8).max(100),
  presenceCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  reading: z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    accuracy: z.number().min(0).max(100_000),
    altitude: z.number().nullable(),
    altitudeAccuracy: z.number().nullable(),
    heading: z.number().nullable(),
    speed: z.number().nullable(),
    timestamp: z.number(),
  }),
});
export type PunchInput = z.input<typeof punchSchema>;

export interface PunchResult {
  ok: boolean;
  code: string;
  message: string;
  entry_id?: string;
  site_name?: string;
  distance_m?: number;
  accuracy_m?: number;
  flags?: string[];
  at?: string;
  replayed?: boolean;
  /** Reading looks like a phone's deliberately blurred "approximate" location. */
  approximate?: boolean;
  verified_by?: "gps" | "shop_network";
}

export const correctionSchema = z
  .object({
    entryId: z.string().uuid(),
    clockIn: z.string().min(1, "Enter the clock-in time."),
    clockOut: z.string().optional(),
    reason: z.string().trim().min(3, "Explain why this entry is being corrected.").max(500),
  })
  .refine((v) => !v.clockOut || Date.parse(v.clockOut) >= Date.parse(v.clockIn), {
    message: "Clock-out must be after clock-in.",
    path: ["clockOut"],
  });

export const correctionRequestSchema = z
  .object({
    entryId: z.string().uuid().optional(),
    clockIn: z.string().min(1, "Enter the clock-in time."),
    clockOut: z.string().optional(),
    reason: z.string().trim().min(3, "Explain what happened.").max(500),
  })
  .refine((v) => !v.clockOut || Date.parse(v.clockOut) >= Date.parse(v.clockIn), {
    message: "Clock-out must be after clock-in.",
    path: ["clockOut"],
  });

export const FLAG_LABELS: Record<string, { label: string; detail: string }> = {
  identical_coordinates: { label: "Repeated coordinates", detail: "Exactly the same coordinates were used in earlier punches. Real devices rarely repeat to 7 decimals." },
  perfect_accuracy: { label: "Too-perfect accuracy", detail: "The device reported 1 m accuracy or better, which real phones rarely do." },
  missing_sensor_fields: { label: "Missing GPS data", detail: "A GPS-grade fix arrived without altitude data, which real GPS fixes include." },
  impossible_travel: { label: "Impossible travel", detail: "The distance from the previous punch implies a speed over 250 km/h." },
  new_device: { label: "New device", detail: "This punch came from a browser or phone not seen before for this person." },
  missing_device_id: { label: "No device ID", detail: "The browser did not send a device identifier." },
  open_too_long: { label: "Open too long", detail: "The entry stayed open longer than the organization's limit." },
  manual_entry: { label: "Manual entry", detail: "Created from an approved missed-punch request." },
};
