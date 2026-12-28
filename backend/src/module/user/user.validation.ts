import { z } from "zod";

export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email")),
  roleId: z.string().min(1, "Pick a role"),
  branchId: z.string().optional(),
});

export type InviteInput = z.infer<typeof inviteSchema>;

export const acceptInviteSchema=z.object({
  token:z.string().min(1,"Invalid link"),
  name:z.string().trim().min(2,"Name must be at least 2 characters").max(100)
    .regex(/^[A-Za-z .]+$/,"Name can only contain letters, spaces and dots"),
  password:z.string().min(8,"Password must be at least 8 characters").max(72)
    .regex(/[A-Z]/,"Password must contain one uppercase letter")
    .regex(/[a-z]/,"Password must contain one small letter")
    .regex(/[0-9]/,"Password must contain one numeric value")
    .regex(/[^A-Za-z0-9]/,"Password must contain one special character"),
  confirm_password:z.string(),
}).refine((data)=>data.password===data.confirm_password,{
  message:"Passwords do not match",
  path:["confirm_password"],
})

export type AcceptInviteInput=z.infer<typeof acceptInviteSchema>

export const updateUserSchema=z.object({
  name:z.string().trim().min(2,"Name must be at least 2 characters").max(100)
    .regex(/^[A-Za-z .]+$/,"Name can only contain letters, spaces and dots").optional(),
  roleId:z.string().min(1,"Pick a role"),
  accessExpiresAt:z.iso.datetime({message:"Pick a valid date"}).nullable()
    .refine((value)=>value===null || new Date(value)>new Date(),{message:"Pick today or a later date"}),
})

export type UpdateUserInput=z.infer<typeof updateUserSchema>
