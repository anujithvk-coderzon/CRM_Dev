import { z } from "zod";

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(100)
      .regex(/^[A-Za-z .]+$/, "Name can only contain letters, spaces and dots"),
    email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email")),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(72)
      .regex(/[A-Z]/, "Password must contain one uppercase letter")
      .regex(/[a-z]/, "Password must contain one small letter")
      .regex(/[0-9]/, "Password must contain one numeric value")
      .regex(/[^A-Za-z0-9]/, "Password must contain one special character"),
    confirm_password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(72)
      .regex(/[A-Z]/, "Password must contain one uppercase letter")
      .regex(/[a-z]/, "Password must contain one small letter")
      .regex(/[0-9]/, "Password must contain one numeric value")
      .regex(/[^A-Za-z0-9]/, "Password must contain one special character"),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "Passwords do not match",
    path: ["confirm_password"],
  });

export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email")),
  password: z.string().min(1, "Enter your password"),
});

export type LoginInput = z.infer<typeof loginSchema>;

// Same password rules as register, shared by change / reset password.
const newPassword=z.string().min(8,"Password must be at least 8 characters").max(72)
  .regex(/[A-Z]/,"Password must contain one uppercase letter")
  .regex(/[a-z]/,"Password must contain one small letter")
  .regex(/[0-9]/,"Password must contain one numeric value")
  .regex(/[^A-Za-z0-9]/,"Password must contain one special character")

export const changePasswordSchema=z.object({
  current_password:z.string().min(1,"Enter your current password"),
  password:newPassword,
  confirm_password:z.string(),
}).refine((data)=>data.password===data.confirm_password,{message:"Passwords do not match",path:["confirm_password"]})
  .refine((data)=>data.password!==data.current_password,{message:"Choose a password different from your current one",path:["password"]})

export const forgotPasswordSchema=z.object({
  email:z.string().trim().toLowerCase().pipe(z.email("Enter a valid email")),
})

export const resetPasswordSchema=z.object({
  token:z.string().min(1,"Invalid link"),
  password:newPassword,
  confirm_password:z.string(),
}).refine((data)=>data.password===data.confirm_password,{message:"Passwords do not match",path:["confirm_password"]})

export type ChangePasswordInput=z.infer<typeof changePasswordSchema>
export type ForgotPasswordInput=z.infer<typeof forgotPasswordSchema>
export type ResetPasswordInput=z.infer<typeof resetPasswordSchema>
