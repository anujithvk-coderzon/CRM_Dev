import type { Request, Response } from "express";
import { tagSchema } from "./tag.validation.js";
import { createTagService, tagsService } from "./tag.service.js";

export async function tags(req:Request,res:Response){
  const tags=await tagsService()
  return res.status(200).json({message:"Success",tags})
}

export async function createTag(req:Request,res:Response){
  const validated=tagSchema.safeParse(req.body)
  if(!validated.success) throw validated.error
  const tag=await createTagService(validated.data.name)
  return res.status(201).json({message:"Tag created",tag})
}
