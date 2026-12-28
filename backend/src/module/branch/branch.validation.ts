import { z } from "zod";

export const branchSchema=z.object({
  name:z.string().trim().min(2,"Branch name must be at least 2 characters").max(60)
})

export const deleteBranchSchema=z.object({
  moveToBranchId:z.string().optional()
})
