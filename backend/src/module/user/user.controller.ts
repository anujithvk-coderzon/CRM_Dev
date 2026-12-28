import type { Request, Response } from "express";
import { acceptInviteSchema, inviteSchema, updateUserSchema } from "./user.validation.js";
import { acceptInviteService, blockUserService, deleteUserService, inviteUserService, unblockUserService, updateUserService, usersService, assignableUsersService } from "./user.service.js";

export async function users(req:Request,res:Response){
  console.log("branchID :", req.branchId);
  
  const users=await usersService(req.branchId)
  return res.status(200).json({message:"Success",users})
}

export async function inviteUser(req:Request,res:Response){
  const validated=inviteSchema.safeParse(req.body)
  if(!validated.success) throw validated.error
  const user=await inviteUserService(req.id!,validated.data,req.branchId)
  return res.status(201).json({message:`Invitation sent to ${user.email}`,user})
}

export async function acceptInvite(req:Request,res:Response){
  const validated=acceptInviteSchema.safeParse(req.body)
  if(!validated.success) throw validated.error
  const message=await acceptInviteService(validated.data)
  return res.status(200).json({message})
}

export async function updateUser(req:Request,res:Response){
  const validated=updateUserSchema.safeParse(req.body)
  if(!validated.success) throw validated.error
  const user=await updateUserService(req.id!,req.params.id as string,validated.data,req.branchId)
  return res.status(200).json({message:"User updated",user})
}

export async function blockUser(req:Request,res:Response){
  const user=await blockUserService(req.id!,req.params.id as string,req.branchId)
  return res.status(200).json({message:`${user.name} is blocked`,user})
}

export async function unblockUser(req:Request,res:Response){
  const user=await unblockUserService(req.id!,req.params.id as string,req.branchId)
  return res.status(200).json({message:`${user.name} can sign in again`,user})
}

export async function deleteUser(req:Request,res:Response){
  const message=await deleteUserService(req.id!,req.params.id as string,req.branchId)
  return res.status(200).json({message})
}

export async function assignableUsers(req:Request,res:Response){
  const roles=await assignableUsersService(req.branchId)
  return res.status(200).json({message:"Success",roles})
}
