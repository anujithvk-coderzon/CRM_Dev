import { z } from "zod";
import { ALL_PERMISSIONS } from "../../utils/permissions.js";

export const roleSchema = z.object({
  name: z
    .string({ error: "Role name is required" })
    .trim()
    .min(2, "Role name must be at least 2 characters")
    .max(50, "Role name must be at most 50 characters")
    .regex(/^[A-Za-z0-9 ]+$/, "Role name can only contain letters, numbers and spaces"),
  description: z
    .string()
    .trim()
    .max(200, "Description must be at most 200 characters")
    .optional()
    .transform((value) => value || null), // empty or missing → null (clears it when editing)
  permissions: z
    .array(z.string())
    // unknown keys are dropped, not refused: old roles may still hold permissions that were removed from the list
    .transform((keys) => [...new Set(keys)].filter((key) => ALL_PERMISSIONS.includes(key)))
    .refine((keys) => keys.length > 0, "Pick at least one permission"),
});

export type RoleInput = z.infer<typeof roleSchema>;

export const deleteRoleSchema=z.object({
  moveToRoleId:z.string().min(1).optional(),   // where to move people who still have this role
})

export type DeleteRoleInput=z.infer<typeof deleteRoleSchema>
