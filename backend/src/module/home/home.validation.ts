import { z } from "zod";

export const homeSchema=z.object({
  to:z.coerce.date({error:"Pick a valid date"}),
  team:z.enum(["true","false"]).optional().transform((value)=>value==="true"),   // coerce.boolean would read "false" as true
  cursor:z.string().optional()   // id of the last follow-up already loaded
})
