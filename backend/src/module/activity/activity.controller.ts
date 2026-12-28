import type { Request, Response } from "express";
import { activityCreateSchema } from "./activity.validation.js";
import { completeActivityService, createActivityService, deleteActivityService, updateActivityService } from "./activity.service.js";

export async function createActivity(req:Request,res:Response){
  const validated=activityCreateSchema.safeParse(req.body)
  if(!validated.success) throw validated.error
  const activity=await createActivityService(req.params.leadId as string,validated.data,req.id!,req.branchId)
  return res.status(201).json({message:"Follow-up added",activity})
}

export async function updateActivity(req:Request,res:Response){
  const validated=activityCreateSchema.safeParse(req.body)
  if(!validated.success) throw validated.error
  const next=await updateActivityService(req.params.activityId as string,validated.data,req.id!,req.branchId)
  return res.status(200).json({message:"Follow-up updated",next})
}

export async function completeActivity(req:Request,res:Response){
  const next=await completeActivityService(req.params.activityId as string,req.id!,req.branchId)
  return res.status(200).json({message:"Follow-up done",next})
}

export async function deleteActivity(req:Request,res:Response){
  const next=await deleteActivityService(req.params.activityId as string,req.id!,req.branchId)
  return res.status(200).json({message:"Follow-up deleted",next})
}
