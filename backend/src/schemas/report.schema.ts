import { z } from "zod";

export const reportQuerySchema = z
  .object({
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    branchId: z.string().uuid().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    interval: z.enum(["daily", "monthly"]).default("daily"),
  })
  .refine(
    (data) =>
      !data.startDate ||
      !data.endDate ||
      new Date(data.startDate) <= new Date(data.endDate),
    {
      message: "startDate must be before or equal to endDate.",
      path: ["startDate"],
    },
  )
  .refine(
    (data) =>
      (!data.startDate || !Number.isNaN(Date.parse(data.startDate))) &&
      (!data.endDate || !Number.isNaN(Date.parse(data.endDate))),
    {
      message: "Invalid date format.",
      path: ["startDate"],
    },
  );

export type ReportQuery = z.infer<typeof reportQuerySchema>;