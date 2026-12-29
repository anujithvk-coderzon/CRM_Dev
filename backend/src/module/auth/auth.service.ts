import bcrypt from "bcrypt";
import { prisma } from "../../lib/prisma.js";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError, UnauthorizedError } from "../../utils/AppError.js";
import type { ChangePasswordInput, ForgotPasswordInput, RegisterInput, ResetPasswordInput } from "./auth.validation.js";
import { emailQueue } from "../../queue/email.queue.js";
import { resetEmail } from "./reset.email.js";
import { accessTokenGeneration, hash, refreshTokenGeneration, resetTokenGeneration, verifyRefreshToken } from "../../middleware/jwt.js";
import { redis } from "../../lib/redis.js";
import { modulesFor } from "../../utils/permissions.js";

export async function authStatusService(){
 const owner= await prisma.user.findFirst({where:{isOwner:true}})
 const status=owner ? true : false;
 return status
}
export async function registerService({ name, email, password }: RegisterInput) {
  const owner = await prisma.user.findFirst({ where: { isOwner: true }, select: { id: true } });
  if (owner) {
    throw new ConflictError("Owner already exists. Ask the owner to invite you.");
  }
  const hashedPassword = await bcrypt.hash(password, 10);
  const ownerRole = await prisma.role.upsert({
    where: { name: "Owner" },
    update: {},
    create: { name: "Owner", permissions: ["*"] },
  });
  await prisma.user.create({
    data: { name, email, password: hashedPassword, isOwner: true, status: "ACTIVE", roleId: ownerRole.id },
  });
  // every company starts with one branch; the owner sits above all branches
  await prisma.branch.upsert({ where: { name: "Main branch" }, update: {}, create: { name: "Main branch" } });
  return "Owner registered successfully";
}

export async function meService(id:string){
  const user=await prisma.user.findUnique({where:{id},select:{id:true,name:true,status:true,email:true,isOwner:true,branch:{select:{id:true,name:true}},role:{select:{id:true,name:true,permissions:true}}}})
  if(!user || user.status !=='ACTIVE') throw new UnauthorizedError("Please login")
  return user  
}

export async function loginService(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.password) throw new UnauthorizedError("Invalid email or password");
  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) throw new UnauthorizedError("Invalid email or password");
  if (user.status === "BLOCKED") throw new ForbiddenError("Your account has been blocked. Please contact your administrator.");
  if (user.status !== "ACTIVE") throw new ForbiddenError("Your account is not active");
  if (user.accessExpiresAt && user.accessExpiresAt < new Date()) throw new ForbiddenError("Your access has expired");
  return {
    user: { id: user.id, name: user.name, email: user.email },
    accessToken: accessTokenGeneration(user.id),
    refreshToken: refreshTokenGeneration(user.id),
  };
}

export async function rotateAccessTokenService(token: string) {
  let id: string;
  try {
    id = verifyRefreshToken(token).id;
  } catch {
    throw new UnauthorizedError("Please login"); 
  }
  const user = await prisma.user.findUnique({ where: { id }, select: { id: true ,status:true,accessExpiresAt:true} });
  if (!user) throw new UnauthorizedError("Please login");

  // Account checks first, so a blocked person is told why (blocking also removes their saved token).
  if(user.status==="BLOCKED") throw new ForbiddenError("Your account has been blocked. Please contact your administrator.")
  if(user.status !=='ACTIVE') throw new ForbiddenError("Your account is not active")
  if(user.accessExpiresAt && user.accessExpiresAt<new Date()) throw new ForbiddenError("Your access has expired")
  const savedHash = await redis.get(`refreshToken:${user.id}`);
  if (!savedHash || savedHash !== hash(token)) throw new UnauthorizedError("Please login");
  return accessTokenGeneration(user.id);
}


export async function logoutService(token: string) {
  let id: string;
  try {
    id = verifyRefreshToken(token).id;
  } catch {
    return; 
  }

  const key = `refreshToken:${id}`;
  const savedHash = await redis.get(key);
  if (savedHash === hash(token)) await redis.del(key);
}

// Your own profile: details, role, and what you can do (as readable labels).
export async function profileService(id:string){
  const user=await prisma.user.findUnique({where:{id},select:{id:true,name:true,email:true,status:true,isOwner:true,createdAt:true,lastLoginAt:true,accessExpiresAt:true,role:{select:{id:true,name:true,description:true,permissions:true}}}})
  if(!user || user.status!=="ACTIVE") throw new UnauthorizedError("Please login")
  return {...user,modules:modulesFor(user.role.permissions)}
}

const RESET_SECONDS=60*60

// Change your password while signed in. Returns new tokens so this device stays signed in;
// saving the new refresh token replaces the old one, which signs out your other devices.
export async function changePasswordService(id:string,{current_password,password}:ChangePasswordInput){
  const user=await prisma.user.findUnique({where:{id},select:{id:true,password:true,status:true}})
  if(!user || user.status!=="ACTIVE" || !user.password) throw new UnauthorizedError("Please login")
  const isMatch=await bcrypt.compare(current_password,user.password)
  if(!isMatch) throw new BadRequestError("Your current password is incorrect")
  await prisma.user.update({where:{id},data:{password:await bcrypt.hash(password,10)}})
  return {accessToken:accessTokenGeneration(id),refreshToken:refreshTokenGeneration(id)}
}

// Always answers the same way, so nobody can use it to find out which emails have accounts.
export async function forgotPasswordService({email}:ForgotPasswordInput){
  const user=await prisma.user.findUnique({where:{email},select:{id:true,name:true,status:true,password:true}})
  if(user && user.status==="ACTIVE" && user.password){
    const {token,tokenHash}=resetTokenGeneration()
    await redis.set(`reset:${tokenHash}`,user.id,"EX",RESET_SECONDS)
    const link=`${process.env.CLIENT_URL}/reset-password?token=${token}`
    await emailQueue.add("reset",{to:email,...resetEmail({name:user.name,link})})
  }
  return "If an account exists for this email, we've sent a link to reset the password."
}

export async function resetPasswordService({token,password}:ResetPasswordInput){
  const key=`reset:${hash(token)}`
  const userId=await redis.get(key)
  if(!userId) throw new BadRequestError("This reset link is invalid or has expired.")
  const user=await prisma.user.findUnique({where:{id:userId},select:{status:true}})
  if(!user || user.status!=="ACTIVE") throw new BadRequestError("This reset link can't be used.")
  await prisma.user.update({where:{id:userId},data:{password:await bcrypt.hash(password,10)}})
  await redis.del(key)                              // the link works once
  await redis.del(`refreshToken:${userId}`)         // sign out everywhere
  return "Password changed. You can now sign in."
}
