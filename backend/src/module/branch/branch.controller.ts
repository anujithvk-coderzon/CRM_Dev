import type { Request, Response } from "express";
import { branchesService, createBranchService, deleteBranchService } from "./branch.service.js";
import { branchSchema, deleteBranchSchema } from "./branch.validation.js";

export async function branches(req:Request,res:Response){
  const branches=await branchesService()
  return res.status(200).json({message:"Success",branches})
}

export async function createBranch(req:Request,res:Response){
  const validated=branchSchema.safeParse(req.body)
  if(!validated.success) throw validated.error
  const branch=await createBranchService(req.id!,validated.data.name)
  return res.status(201).json({message:`${branch.name} created`,branch})
}

export async function deleteBranch(req:Request,res:Response){
  const validated=deleteBranchSchema.safeParse(req.body ?? {})
  if(!validated.success) throw validated.error
  const message=await deleteBranchService(req.id!,req.params.branchId as string,validated.data.moveToBranchId)
  return res.status(200).json({message})
}
