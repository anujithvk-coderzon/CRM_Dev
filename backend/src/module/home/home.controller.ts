import type { Request, Response } from "express";
import { homeSchema } from "./home.validation.js";
import { homeService } from "./home.service.js";

export async function home(req:Request,res:Response){
  const validated=homeSchema.safeParse(req.query)
  if(!validated.success) throw validated.error
  const {forms,activities,nextCursor,noFollowUp,attention}=await homeService(validated.data.to,validated.data.team,validated.data.cursor,req.id!,req.branchId)
  return res.status(200).json({message:"Success",forms,activities,nextCursor,noFollowUp,attention})
}
