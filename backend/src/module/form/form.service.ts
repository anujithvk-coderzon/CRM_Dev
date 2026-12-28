import { prisma } from "../../lib/prisma.js";
import { NotFoundError, UnauthorizedError } from "../../utils/AppError.js";

export async function createFormService(name:string,description?:string){
  const form=await prisma.form.create({data:{name,description:description || null}})
  return form
}

export async function formsService(userId:string,branchId?:string){
  const user=await prisma.user.findUnique({where:{id:userId},select:{role:{select:{permissions:true}}}})
  if(!user) throw new UnauthorizedError("Please login")
  const perms=user.role.permissions
  const all=perms.includes('*') || perms.includes('leads.view.all')
  const forms=await prisma.form.findMany({orderBy:{createdAt:"desc"},include:{_count:{select:{fields:true,leads:{where:{...(branchId && {branchId}),...(all ? {} : {assignedToId:userId})}}}}}})
  return forms
}

export async function formService(id:string){
  const form=await prisma.form.findUnique({where:{id},include:{fields:{orderBy:{order:"asc"}}}})
  if(!form) throw new NotFoundError("Form not found")
  return form
}

export async function addFieldService(formId:string,field:any){
  // after the last field; a count would repeat a position once a field has been removed
  const last=await prisma.formField.findFirst({where:{formId},orderBy:{order:"desc"},select:{order:true}})
  const created=await prisma.formField.create({data:{formId,label:field.label,key:field.key,type:field.type,required:field.required ?? false,options:field.options ?? [],placeholder:field.placeholder,order:(last?.order ?? -1)+1}})
  return created
}

export async function deleteFieldService(formId:string,fieldId:string){
  const field=await prisma.formField.findFirst({where:{id:fieldId,formId}})
  if(!field) throw new NotFoundError("Field not found")
  await prisma.$transaction([
    prisma.formField.delete({where:{id:fieldId}}),
    prisma.formField.updateMany({where:{formId,order:{gt:field.order}},data:{order:{decrement:1}}}),
  ])
  return field
}
