import type { Request, Response } from "express";
import { bulkAssignSchema, leadsQuerySchema, leadStatusSchema, leadTagsSchema } from "./lead.validation.js";
import { assignLeadService, bulkAssignService, createLeadService, deleteLeadService, importCsvService, importStatusService, leadsService, leadTimelineService, updateLeadService, updateLeadStatusService, updateLeadTagsService } from "./lead.service.js";

export async function leads(req:Request,res:Response){
  const validated=leadsQuerySchema.safeParse(req.query)
  if(!validated.success) throw validated.error
  const {leads,total,pageSize,counts}=await leadsService(req.params.id as string,validated.data,req.id!,req.branchId)
  return res.status(200).json({message:"Success",leads,total,pageSize,counts})
}

export async function createLead(req:Request,res:Response){
  const message=await createLeadService(req.params.id as string,req.body.data,req.id!,req.branchId)
  return res.status(201).json({message})
}

export async function updateLead(req:Request,res:Response){
  const lead=await updateLeadService(req.params.leadId as string,req.body.data,req.id!,req.branchId)
  return res.status(200).json({message:"Lead updated",lead})
}

export async function updateLeadStatus(req:Request,res:Response){
  const validated=leadStatusSchema.safeParse(req.body)
  if(!validated.success) throw validated.error
  const lead=await updateLeadStatusService(req.params.leadId as string,validated.data.status,req.id!,req.branchId)
  return res.status(200).json({message:"Status updated",lead})
}

export async function deleteLead(req:Request,res:Response){
  const message=await deleteLeadService(req.params.leadId as string,req.id!,req.branchId)
  return res.status(200).json({message})
}

export async function assignLead(req:Request,res:Response){
  const message=await assignLeadService(req.params.leadId as string,req.body.assigneeId,req.id!,req.branchId)
  return res.status(200).json({message})
}

export async function updateLeadTags(req:Request,res:Response){
  const validated=leadTagsSchema.safeParse(req.body)
  if(!validated.success) throw validated.error
  const lead=await updateLeadTagsService(req.params.leadId as string,validated.data.tagIds,req.id!,req.branchId)
  return res.status(200).json({message:"Tags saved",lead})
}

export async function leadTimeline(req:Request,res:Response){
  const events=await leadTimelineService(req.params.leadId as string,req.id!,req.branchId)
  return res.status(200).json({message:"Success",events})
}


export async function importCsv(req:Request,res:Response){
  const created=await importCsvService(req.params.id as string,req.file,req.id!,req.branchId)
  return res.status(201).json({message:"Import started",import:created})
}

export async function importStatus(req:Request,res:Response){
  const found=await importStatusService(req.params.id as string,req.params.importId as string)
  return res.status(200).json({message:"Success",import:found})
}

export async function bulkAssign(req:Request,res:Response){
  const validated=bulkAssignSchema.safeParse(req.body);
  const userId=req.id as string
  if(!validated.success) throw validated.error;
  const response=await bulkAssignService(validated.data.leadIds,validated.data.assigneeId,userId,req.branchId)
  return res.status(200).json({message:response})
}