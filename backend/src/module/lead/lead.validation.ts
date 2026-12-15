import { z } from "zod";
import { LeadStatus } from "../../generated/prisma/enums.js";

export const leadStatusSchema=z.object({ status:z.enum(LeadStatus,{error:"Pick a valid status"}) })

// filters for a form's leads table; all optional
export const leadsQuerySchema=z.object({
  q:z.string().trim().max(100,"Search is too long").optional(),
  status:z.enum(LeadStatus,{error:"Pick a valid status"}).optional(),
  tagId:z.string().optional(),
  owner:z.enum(["mine","none"],{error:"Pick a valid owner"}).optional(),   // only for people who see all leads
  lead:z.string().optional(),   // one lead by id (opening a link from the home page)
  page:z.coerce.number({error:"Pick a valid page"}).int().min(1).default(1)
})

export type LeadsQuery=z.infer<typeof leadsQuerySchema>

export const leadTagsSchema=z.object({
  tagIds:z.array(z.string(),{error:"Pick tags"}).max(20,"A lead can have at most 20 tags").transform((ids)=>[...new Set(ids)])
})

export const bulkAssignSchema=z.object({
  leadIds:z.array(z.uuid()).min(1,"Select at least one lead").max(100,"Up to 100 leads at a time"),
  assigneeId:z.uuid({error:"Choose a person"}),
})
