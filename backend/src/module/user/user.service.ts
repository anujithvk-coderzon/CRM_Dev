import bcrypt from "bcrypt";
import { prisma } from "../../lib/prisma.js";
import { redis } from "../../lib/redis.js";
import { hash, inviteTokenGeneration } from "../../middleware/jwt.js";
import { emailQueue } from "../../queue/email.queue.js";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from "../../utils/AppError.js";
import { inviteEmail } from "./invite.email.js";
import type { AcceptInviteInput, UpdateUserInput } from "./user.validation.js";

type InviteData={
  email:string,
  roleId:string,
  branchId?:string | undefined
}

const INVITE_SECONDS=48*60*60
const userFields={id:true,name:true,email:true,status:true,isOwner:true,createdAt:true,accessExpiresAt:true,role:{select:{id:true,name:true}},branch:{select:{id:true,name:true}}} as const

export async function usersService(branchId?:string){
  const users=await prisma.user.findMany({where:{...(branchId && {branchId})},select:userFields,orderBy:{createdAt:"asc"}})
  return users
}

export async function inviteUserService(id:string,data:InviteData,myBranchId?:string) {
  const existing=await prisma.user.findUnique({where:{email:data.email},select:{status:true}})
  if(existing?.status==="INVITED") throw new ConflictError("This person has already been invited")
  if(existing) throw new ConflictError("Someone with this email already has an account")
  const role=await prisma.role.findUnique({where:{id:data.roleId}})
  if(!role || role.name==="Owner") throw new BadRequestError("Pick a valid role")
  const inviter=await prisma.user.findUnique({where:{id},select:{name:true,role:{select:{permissions:true}}}})
  if(!inviter) throw new NotFoundError("User not found")
  const mine=inviter.role.permissions
  if(!mine.includes("*") && role.permissions.some((key)=>!mine.includes(key))) throw new ForbiddenError("You can only invite people into a role within your own permissions")
  const canPickBranch=mine.includes("*") || mine.includes("branches.management")
  const branchId=(canPickBranch && data.branchId) || myBranchId || null
  // a person without a branch is only allowed for a head-office role (one that sees every branch)
  if(!branchId && !role.permissions.includes("branches.management")) throw new BadRequestError("Open a branch first, then invite this person")
  if(branchId && !await prisma.branch.findUnique({where:{id:branchId},select:{id:true}})) throw new BadRequestError("Pick a valid branch")
  const user=await prisma.user.create({data:{name:data.email.split("@")[0]!,email:data.email,roleId:role.id,status:"INVITED",branchId},select:userFields})
  const {token,tokenHash}=inviteTokenGeneration()
  await redis.set(`invite:${tokenHash}`,user.id,"EX",INVITE_SECONDS)
  const link=`${process.env.CLIENT_URL}/accept-invite?token=${token}`
  await emailQueue.add("invite",{to:data.email,...inviteEmail({inviterName:inviter.name,roleName:role.name,link})})
  return user
}

export async function acceptInviteService({token,name,password}:AcceptInviteInput){
  const key=`invite:${hash(token)}`
  const userId=await redis.get(key)
  if(!userId) throw new BadRequestError("This invitation link is invalid or has expired.")
  const user=await prisma.user.findUnique({where:{id:userId},select:{status:true}})
  if(!user || user.status!=="INVITED") throw new BadRequestError("This invitation was already used.")

  const hashedPassword=await bcrypt.hash(password,10)
  await prisma.user.update({where:{id:userId},data:{name,password:hashedPassword,status:"ACTIVE"}})
  await redis.del(key)
  return "Account ready. You can now sign in."
}

async function manageable(id:string,targetId:string,branchId?:string){
  const me=await prisma.user.findUnique({where:{id},select:{role:{select:{permissions:true}}}})
  if(!me) throw new NotFoundError("User not found")
  const target=await prisma.user.findUnique({where:{id:targetId},select:{id:true,name:true,status:true,isOwner:true,roleId:true,branchId:true,role:{select:{permissions:true}}}})
  if(!target || (branchId && target.branchId!==branchId)) throw new NotFoundError("User not found") // another branch's person
  if(target.isOwner) throw new ForbiddenError("The owner can't be changed")
  if(target.id===id) throw new ForbiddenError("You can't change your own account here")
  const mine=me.role.permissions
  if(!mine.includes("*") && target.role.permissions.some((key)=>!mine.includes(key))) throw new ForbiddenError("This person's role is above your permissions")
  return {mine,target}
}

export async function updateUserService(id:string,targetId:string,data:UpdateUserInput,branchId?:string){
  const {mine,target}=await manageable(id,targetId,branchId)
  const role=await prisma.role.findUnique({where:{id:data.roleId}})
  if(!role || role.name==="Owner") throw new BadRequestError("Pick a valid role")
  if(!mine.includes("*") && role.permissions.some((key)=>!mine.includes(key))) throw new ForbiddenError("You can only give a role within your own permissions")
  const user=await prisma.user.update({
    where:{id:targetId},
    data:{
      ...(data.name && target.status!=="INVITED" ? {name:data.name} : {}),  // invited people choose their name when they accept
      roleId:role.id,
      accessExpiresAt:data.accessExpiresAt ? new Date(data.accessExpiresAt) : null,
    },
    select:userFields,
  })
  if(target.roleId!==role.id || data.accessExpiresAt) await redis.del(`refreshToken:${targetId}`)
  return user
}

export async function blockUserService(id:string,targetId:string,branchId?:string){
  const {target}=await manageable(id,targetId,branchId)
  if(target.status!=="ACTIVE") throw new BadRequestError("Only active users can be blocked")
  const user=await prisma.user.update({where:{id:targetId},data:{status:"BLOCKED"},select:userFields})
  await redis.del(`refreshToken:${targetId}`)   // signed out within 15 minutes, when their access token ends
  return user
}

export async function unblockUserService(id:string,targetId:string,branchId?:string){
  const {target}=await manageable(id,targetId,branchId)
  if(target.status!=="BLOCKED") throw new BadRequestError("This user isn't blocked")
  const user=await prisma.user.update({where:{id:targetId},data:{status:"ACTIVE"},select:userFields})
  return user
}

export async function deleteUserService(id:string,targetId:string,branchId?:string){
  const {target}=await manageable(id,targetId,branchId)
  // Their leads stay, just unassigned; then remove the account. Together, or not at all.
  await prisma.$transaction([
    prisma.lead.updateMany({where:{assignedToId:targetId},data:{assignedToId:null}}),
    prisma.activity.deleteMany({where:{OR:[{assignedToId:targetId},{createdById:targetId}]}}),
    prisma.user.delete({where:{id:targetId}}),
  ])
  await redis.del(`refreshToken:${targetId}`)   // end their session
  return target.status==="INVITED" ? "Invitation cancelled" : `${target.name} deleted`
}

export async function assignableUsersService(branchId?:string){
 const roles=await prisma.role.findMany({select:{id:true,name:true,permissions:true,users:{where:{...(branchId && {branchId}),status:'ACTIVE',isOwner:false,OR:[{accessExpiresAt:null},{accessExpiresAt:{gt:new Date()}}]},
 select:{id:true,name:true,email:true},orderBy:{name:'asc'}}},orderBy:{name:'asc'}})
 return roles.filter(role=>{
  const p=role.permissions
  const canSee= p.includes('*')||p.includes('leads.view.own')||p.includes('leads.view.all')
  const canEdit= p.includes('*')|| p.includes('leads.edit.own')||p.includes('leads.edit.all')
  return canSee && canEdit && role.users.length>0
 }).map(role=>({id:role.id,name:role.name,users:role.users}))
}
