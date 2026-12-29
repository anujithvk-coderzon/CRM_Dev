import { z } from "zod";

// "" or null from the form means "no date"
const optionalDate=z.preprocess((value)=>value || undefined,z.coerce.date({error:"Enter a valid date"}).optional())

export const projectSchema=z.object({
  name:z.string({error:"Name is required"}).trim().min(2,"Name must be at least 2 characters").max(100,"Name must be at most 100 characters"),
  description:z.string().trim().max(1000,"Description must be at most 1000 characters").optional(),
  startDate:optionalDate,
  dueDate:optionalDate,
  managerId:z.preprocess((value)=>value || undefined,z.string().optional()), // the project manager; "" = nobody picked
  status:z.enum(["PLANNED","ACTIVE","ON_HOLD","COMPLETED","CANCELLED"]).optional(), // edit only
}).refine((data)=>!data.startDate || !data.dueDate || data.dueDate>=data.startDate,{message:"Due date can't be before the start date",path:["dueDate"]})

export type ProjectInput=z.infer<typeof projectSchema>
