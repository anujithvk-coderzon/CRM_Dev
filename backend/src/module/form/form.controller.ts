import type { Request, Response } from "express";
import { addFieldService, createFormService, deleteFieldService, formService, formsService } from "./form.service.js";

export async function createForm(req:Request,res:Response){
  const {name,description}=req.body
  const form=await createFormService(name,description)
  return res.status(201).json({message:"Form created",form})
}

export async function forms(req:Request,res:Response){
  const forms=await formsService(req.id!,req.branchId)
  return res.status(200).json({message:"Success",forms})
}

export async function form(req:Request,res:Response){
  const form=await formService(req.params.id as string)
  return res.status(200).json({message:"Success",form})
}

export async function addField(req:Request,res:Response){
  const field=await addFieldService(req.params.id as string,req.body)
  return res.status(201).json({message:"Field added",field})
}

export async function deleteField(req:Request,res:Response){
  const field=await deleteFieldService(req.params.id as string,req.params.fieldId as string)
  return res.status(200).json({message:`Field “${field.label}” removed`})
}
