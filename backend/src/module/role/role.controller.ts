
import type { Request, Response } from "express";
import { createRoleService, deleteRoleService, editPermissionService, permissionService, rolesService } from "./role.service.js";
import { deleteRoleSchema, roleSchema } from "./role.validation.js";
import { BadRequestError } from "../../utils/AppError.js";

export async function permissions(req:Request,res:Response) {
    const PERMISSION_MODULES= await permissionService(req.id!)
    return res.status(200).json({message:"Success",modules:PERMISSION_MODULES})
}

export async function roles(req:Request,res:Response){
  const roles=await rolesService(req.branchId)
  return res.status(200).json({message:"Success",roles})
}

export async function createRole(req:Request,res:Response) {
    const validated=roleSchema.safeParse(req.body)
    if(!validated.success) throw validated.error
    const response=await createRoleService(req.id!,validated.data)
    return res.status(200).json({message:response})
}

export async function editPermission(req:Request,res:Response){
  const id=req.id
  const roleId= req.params.id as string
  if(!roleId) throw new BadRequestError("Role Id Required")
  const validated=roleSchema.safeParse(req.body)
  if(!validated.success) throw validated.error
  const response=await editPermissionService(req.id!,roleId,validated.data)
  return res.status(200).json({message:response})
}

export async function deleteRole(req:Request,res:Response){
  const validated=deleteRoleSchema.safeParse(req.body ?? {})
  if(!validated.success) throw validated.error
  const response=await deleteRoleService(req.id!,req.params.id as string,validated.data)
  return res.status(200).json({message:response})
}
