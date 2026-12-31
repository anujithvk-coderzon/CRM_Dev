import { z } from "zod";

export const taskSchema=z.object({
  title:z.string({error:"Title is required"}).trim().min(2,"Title must be at least 2 characters").max(150,"Title must be at most 150 characters"),
  description:z.string().trim().max(1000,"Description must be at most 1000 characters").optional(),
  dueDate:z.preprocess((value)=>value || undefined,z.coerce.date({error:"Enter a valid date"}).optional()), // "" or null = no due date
  assignedToId:z.preprocess((value)=>value || undefined,z.string().optional()), // "" = not assigned yet
  status:z.enum(["TODO","IN_PROGRESS","DONE"]).optional(), // edit only
  priority:z.enum(["LOW","NORMAL","HIGH"]).optional(),
})

export type TaskInput=z.infer<typeof taskSchema>

// a comment: one short piece of text
export const taskTextSchema=z.object({
  text:z.string({error:"Write something first"}).trim().min(1,"Write something first").max(1000,"Keep it under 1000 characters"),
})
