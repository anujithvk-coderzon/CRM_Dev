import { z } from "zod";
import { ActivityType } from "../../generated/prisma/enums.js";

export const activityCreateSchema=z.object({
  type:z.enum(ActivityType,{error:"Pick a valid type"}).default("CALL"),
  note:z.string().trim().max(500,"Note must be at most 500 characters").optional().transform((value)=>value || null),
  dueAt:z.coerce.date({error:"Pick a valid date and time"}).refine((date)=>date.getTime()>Date.now()-5*60*1000,"Pick a time that hasn't passed")
})

export type ActivityCreateInput=z.infer<typeof activityCreateSchema>
