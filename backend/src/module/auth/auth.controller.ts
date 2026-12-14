import type { Request, Response } from "express";
import {changePasswordService, forgotPasswordService, resetPasswordService, authStatusService, loginService, logoutService, meService, profileService, registerService, rotateAccessTokenService} from "./auth.service.js";
import { changePasswordSchema, forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema } from "./auth.validation.js";
import { redis } from "../../lib/redis.js";
import { hash } from "../../middleware/jwt.js";
import { BadRequestError, UnauthorizedError } from "../../utils/AppError.js";

export async function authStatus(req:Request,res:Response){
  const status=await authStatusService()
  return res.json({ ownerExists: status })
}

export async function register(req: Request, res: Response) {
  const validated = registerSchema.safeParse(req.body);
  if (!validated.success) throw validated.error;
  const message = await registerService(validated.data);
  return res.status(201).json({ message });
}

export async function me(req:Request,res:Response){
const id=req.id;
if(!id) throw new UnauthorizedError("Please login")
const user=await meService(id!)
return res.status(200).json({message:"Success",user})
}

const SEVEN_DAYS = 7 * 24 * 60 * 60;

const refreshCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
};

export async function login(req: Request, res: Response) {
  const validated = loginSchema.safeParse(req.body);
  if (!validated.success) throw validated.error;
  const { email, password } = validated.data;
  const { user, accessToken, refreshToken } = await loginService(email, password);
  await redis.set(`refreshToken:${user.id}`, hash(refreshToken), "EX", SEVEN_DAYS);
  res.cookie("crmRefresh", refreshToken, { ...refreshCookieOptions, maxAge: SEVEN_DAYS * 1000 });
  res.json({ user, accessToken });
}

export async function rotateAccessToken(req:Request,res:Response) {
  const refreshToken=req.cookies.crmRefresh;
  if(!refreshToken) throw new UnauthorizedError("Please Login")
  const accessToken=await rotateAccessTokenService(refreshToken)
  return res.status(200).json({message:"access token refreshed",accessToken})
}

export async function logout(req: Request, res: Response) {
  const refreshToken = req.cookies.crmRefresh;
  if (refreshToken) await logoutService(refreshToken);
  res.clearCookie("crmRefresh", refreshCookieOptions);
  res.json({ message: "Logged out" });
}

export async function profile(req:Request,res:Response){
  const user=await profileService(req.id!)
  return res.status(200).json({message:"Success",user})
}

export async function changePassword(req:Request,res:Response){
  const validated=changePasswordSchema.safeParse(req.body)
  if(!validated.success) throw validated.error
  const {accessToken,refreshToken}=await changePasswordService(req.id!,validated.data)
  await redis.set(`refreshToken:${req.id}`,hash(refreshToken),"EX",SEVEN_DAYS)
  res.cookie("crmRefresh",refreshToken,{...refreshCookieOptions,maxAge:SEVEN_DAYS*1000})
  return res.status(200).json({message:"Password changed",accessToken})
}

export async function forgotPassword(req:Request,res:Response){
  const validated=forgotPasswordSchema.safeParse(req.body)
  if(!validated.success) throw validated.error
  const message=await forgotPasswordService(validated.data)
  return res.status(200).json({message})
}

export async function resetPassword(req:Request,res:Response){
  const validated=resetPasswordSchema.safeParse(req.body)
  if(!validated.success) throw validated.error
  const message=await resetPasswordService(validated.data)
  return res.status(200).json({message})
}
