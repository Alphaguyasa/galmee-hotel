import { z } from "zod";
import { plainTyped } from "@/lib/galmee/typed-number";

/** Numbers as people type them: "1,250.50" and "12,5". */
const typed = <T extends z.ZodType>(number: T) => z.preprocess(plainTyped, number);

export const MIN_PASSWORD = 10;

export const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().max(128),
});

export const signupSchema = credentialsSchema.extend({
  password: z.string().min(MIN_PASSWORD).max(128),
});

// Ethiopian mobile/landline: 09xxxxxxxx, 07xxxxxxxx or +2519xxxxxxxx; spaces and dashes allowed.
export const phoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .pipe(z.string().regex(/^(\+251|0)[1-9]\d{8}$/));

export const onboardingSchema = z.object({
  hotelName: z.string().trim().min(2).max(120),
  fullName: z.string().trim().min(2).max(120),
  phone: phoneSchema,
});

export function formToObject(formData: FormData, keys: readonly string[]) {
  return Object.fromEntries(keys.map((k) => [k, formData.get(k) ?? ""]));
}

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** A hotel website address: lowercase letters, digits and dashes, 3 to 40 long, no dash at either end. */
export const siteSlug = z.string().regex(/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/);
const uuid = z.string().uuid();
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || undefined);

export const dayParam = day;
export const uuidParam = uuid;

export const newStaySchema = z
  .object({
    room: uuid,
    guestName: z.string().trim().min(2).max(120),
    guestPhone: z.union([z.literal(""), phoneSchema]).transform((v) => v || undefined),
    checkIn: day,
    checkOut: day,
    adults: z.coerce.number().int().min(1).max(20),
    children: z.coerce.number().int().min(0).max(20),
    nightlyRate: z.union([z.literal(""), typed(z.coerce.number().min(0).max(10_000_000))]).transform((v) => (v === "" ? undefined : v)),
    ratePlan: z.union([z.literal(""), uuid]).optional().transform((v) => v || undefined),
    source: z.enum(["walk_in", "phone", "website", "other"]),
    checkInNow: z.string().transform((v) => v === "on"),
    clientRef: uuid,
    request: z.union([z.literal(""), uuid]).transform((v) => v || undefined),
    customer: z.union([z.literal(""), uuid]).optional().transform((v) => v || undefined),
  })
  .refine((v) => v.checkOut > v.checkIn, { path: ["checkOut"] });

/** One guest, several rooms; the rooms themselves are read by `pickedRooms`. */
export const groupBookingSchema = z
  .object({
    guestName: z.string().trim().min(2).max(120),
    guestPhone: z.union([z.literal(""), phoneSchema]).transform((v) => v || undefined),
    checkIn: day,
    checkOut: day,
    source: z.enum(["walk_in", "phone", "website", "other"]),
    clientRef: uuid,
    customer: z.union([z.literal(""), uuid]).transform((v) => v || undefined),
  })
  .refine((v) => v.checkOut > v.checkIn, { path: ["checkOut"] });

const orNull = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null);

/** What the house tells its guests. The password is kept as typed (spaces count); Wi-Fi wants 8 to 63 characters. */
export const houseSchema = z
  .object({
    wifiName: orNull(32),
    wifiPassword: z.union([z.literal(""), z.string().min(8).max(63)]).transform((v) => v || null),
    breakfast: orNull(80),
    leaveBy: orNull(40),
    notes: orNull(400),
  })
  .refine((v) => v.wifiPassword === null || v.wifiName !== null, { path: ["wifiPassword"] });

export const payTogetherSchema = z.object({
  parts: z.array(z.object({ stay: uuid, amount: z.number().positive().max(100_000_000) })).min(1).max(31),
  method: z.enum(["cash", "telebirr", "cbe_birr", "bank", "other"]),
  reference: optionalText(80),
  clientRef: uuid,
});

export const leaveTogetherSchema = z.object({ stay: uuid, rooms: z.array(uuid).min(1).max(31) });

export const waitingSchema = z
  .object({
    guestName: z.string().trim().min(2).max(120),
    guestPhone: z.union([z.literal(""), phoneSchema]).transform((v) => v || undefined),
    roomType: z.union([z.literal(""), uuid]).transform((v) => v || undefined),
    checkIn: day,
    checkOut: day,
    adults: z.coerce.number().int().min(1).max(20),
    note: optionalText(200),
  })
  .refine((v) => v.checkOut > v.checkIn && Date.parse(v.checkOut) - Date.parse(v.checkIn) <= 60 * 86_400_000, { path: ["checkOut"] });
export const peopleSchema = z.object({ stay: uuid, adults: z.coerce.number().int().min(1).max(20), children: z.coerce.number().int().min(0).max(20) });

export const reopenStaySchema = z.object({ stay: uuid, reason: z.string().trim().min(3).max(200) });
export const reversePaymentSchema = z.object({ stay: uuid, payment: uuid, reason: z.string().trim().min(3).max(200) });

export const changeStaySchema = z
  .object({
    stay: uuid,
    // Empty for a guest already in the room: the arrival day is history.
    checkIn: z.union([z.literal(""), day]).transform((v) => v || undefined),
    checkOut: day,
    room: uuid,
    nightlyRate: z.union([z.literal(""), typed(z.coerce.number().min(0).max(10_000_000))]).transform((v) => (v === "" ? undefined : v)),
  })
  .refine((v) => !v.checkIn || v.checkOut > v.checkIn, { path: ["checkOut"] });

/** A night for the police register: a real calendar day. */
export const registerDaySchema = day.refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)));

export const checkOutSchema = z.object({
  stay: uuid,
  amount: typed(z.coerce.number().min(0).max(100_000_000)),
  method: z.enum(["cash", "telebirr", "cbe_birr", "bank", "other"]),
  reference: optionalText(80),
  leaveBalance: z.string().transform((v) => v === "on"),
});

export const roomTypeSchema = z.object({
  name: z.string().trim().min(1).max(80),
  capacity: z.coerce.number().int().min(1).max(20),
  rate: typed(z.coerce.number().min(0).max(10_000_000)),
});

export const rateSchema = z.object({
  roomType: uuid,
  rate: typed(z.coerce.number().min(0).max(10_000_000)),
});

const optionalDay = z.union([day, z.literal("")]);

export const ratePlanSchema = z.object({
  roomType: uuid,
  name: z.string().trim().min(1).max(80),
  rate: typed(z.coerce.number().min(0).max(10_000_000)),
  seasonFrom: optionalDay,
  seasonTo: optionalDay,
});

export const ratePlanSeasonSchema = z.object({
  plan: uuid,
  seasonFrom: optionalDay,
  seasonTo: optionalDay,
});

export const ratePlanPriceSchema = z.object({
  plan: uuid,
  rate: typed(z.coerce.number().min(0).max(10_000_000)),
});

/** One number or several ("101-110, 201"), read by `roomNumbers`. */
export const roomSchema = z.object({ number: z.string().trim().min(1).max(300), roomType: uuid, floor: optionalText(20) });

export const editRoomSchema = z.object({ room: uuid, number: z.string().trim().min(1).max(12), roomType: uuid, floor: z.string().trim().max(20) });

export const roomToFixSchema = z.object({ room: uuid, toFix: z.string().trim().max(400), closed: z.string().transform((v) => v === "on") });

export const editRoomTypeSchema = z.object({
  roomType: uuid,
  name: z.string().trim().min(1).max(80),
  capacity: z.coerce.number().int().min(1).max(20),
  description: z.string().trim().max(400),
});

export const bookingRequestSchema = z
  .object({
    slug: z.string().regex(/^[a-z0-9-]{3,40}$/),
    guestName: z.string().trim().min(2).max(120),
    phone: phoneSchema,
    checkIn: day,
    checkOut: day,
    roomType: z.union([z.literal(""), uuid]).transform((v) => v || undefined),
    adults: z.coerce.number().int().min(1).max(20),
    message: optionalText(500),
  })
  .refine((v) => v.checkOut > v.checkIn, { path: ["checkOut"] });

/** A Telegram chat id, digits only (groups start with a minus), or empty. */
export const telegramChat = z
  .string()
  .trim()
  .regex(/^(-?\d{5,20})?$/)
  .transform((v) => v || undefined);

const optionalBirr = z
  .string()
  .trim()
  .transform((v) => (v === "" ? undefined : Number(plainTyped(v))))
  .pipe(
    z
      .number()
      .positive()
      .max(10_000_000)
      .refine((v) => Math.abs(Math.round(v * 100) - v * 100) < 1e-6)
      .optional(),
  );

export const depositRequestSchema = z.object({ stay: uuid, amount: optionalBirr });
export const depositConfirmSchema = z.object({ stay: uuid, deposit: uuid, txnRef: z.string().trim().min(4).max(40) });
export const depositSettingsSchema = z.object({
  telebirrNumber: z.union([z.literal(""), phoneSchema]).transform((v) => v || undefined),
  telebirrName: z.union([z.literal("").transform(() => undefined), z.string().trim().min(2).max(60)]),
  amount: optionalBirr,
  hours: z.coerce.number().int().min(1).max(168),
});

export const siteSchema = z.object({
  slug: z.string().trim().toLowerCase().pipe(siteSlug),
  displayName: z.string().trim().min(2).max(120),
  headline: optionalText(160),
  about: optionalText(1200),
  address: optionalText(240),
  phone: z.union([z.literal(""), phoneSchema]).transform((v) => v || undefined),
  receptionTelegram: telegramChat,
  published: z.string().transform((v) => v === "on"),
});

export const guestEditSchema = z.object({
  customer: uuid,
  name: z.string().trim().min(2).max(120),
  phone: z.union([z.literal(""), phoneSchema]).transform((v) => v || undefined),
});

/** A guest or company paying off (part of) what they owe on credit. */
export const repaymentSchema = z.object({
  customer: uuid,
  amount: typed(z.coerce
    .number()
    .positive()
    .max(100_000_000)
    .refine((v) => Math.round(v * 100) === v * 100)),
  method: z.enum(["cash", "telebirr", "cbe_birr", "bank", "other"]),
  reference: optionalText(80),
  clientRef: uuid,
});
