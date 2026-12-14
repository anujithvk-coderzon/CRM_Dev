import { z } from "zod";

export const tagSchema=z.object({
  name:z.string({error:"Tag name is required"}).trim().min(1,"Tag name is required").max(30,"Tag name must be at most 30 characters")
})
