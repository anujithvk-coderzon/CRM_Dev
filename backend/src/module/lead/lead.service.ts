import { prisma } from "../../lib/prisma.js";
import { BadRequestError, ForbiddenError, NotFoundError, UnauthorizedError } from "../../utils/AppError.js";
import { LeadStatus } from '../../generated/prisma/enums.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { LeadsQuery } from './lead.validation.js';
import { readFileSync, } from 'node:fs'
import { parse } from "csv-parse/sync";
import path from "node:path";
import { importQueue } from "../../queue/import.queue.js";
import { uploadFile } from "../../lib/bunny.js";

async function seesAllLeads(userId:string){
  const user=await prisma.user.findUnique({where:{id:userId},select:{role:{select:{permissions:true}}}})
  if(!user) throw new UnauthorizedError("Please login")
  const perms=user.role.permissions
  return {all:perms.includes('*') || perms.includes('leads.view.all'),own:perms.includes('leads.view.own')}
}

const PAGE_SIZE=25

export async function leadsService(formId:string,query:LeadsQuery,userId:string,branchId?:string){
  const {all,own}=await seesAllLeads(userId)
  if(!all && !own) return {leads:[],total:0,pageSize:PAGE_SIZE,counts:{}}
  const where:Prisma.LeadWhereInput={formId,...(branchId && {branchId})}
  if(!all) where.assignedToId=userId
  else if(query.owner==="mine") where.assignedToId=userId
  else if(query.owner==="none") where.assignedToId=null
  if(query.tagId) where.tags={some:{id:query.tagId}}
  if(query.lead) where.id=query.lead
  if(query.q){
    // search every field's value; % and _ typed by the user are matched literally
    const text="%"+query.q.replace(/[\\%_]/g,"\\$&")+"%"
    const found=await prisma.$queryRaw<{id:string}[]>`SELECT id FROM leads WHERE "formId"=${formId} AND EXISTS (SELECT 1 FROM jsonb_each_text(data) AS field WHERE field.value ILIKE ${text})`
    where.AND={id:{in:found.map((row)=>row.id)}}
  }
  // counts per status for the filter chips: every filter except status itself
  const groups=await prisma.lead.groupBy({by:["status"],where,_count:{_all:true}})
  const counts=Object.fromEntries(groups.map((group)=>[group.status,group._count._all]))
  if(query.status) where.status=query.status
  const [leads,total]=await Promise.all([
    prisma.lead.findMany({where,orderBy:{createdAt:"desc"},skip:(query.page-1)*PAGE_SIZE,take:PAGE_SIZE,include:{assignedTo:{select:{id:true,name:true}},tags:{select:{id:true,name:true,color:true}},activities:{where:{doneAt:null},orderBy:{dueAt:"asc"},take:1,select:{id:true,type:true,note:true,dueAt:true}}}}),
    prisma.lead.count({where}),
  ])
  return {leads,total,pageSize:PAGE_SIZE,counts}
}

export async function createLeadService(formId:string,data:any,userId:string,branchId?:string){
  if(!branchId) throw new BadRequestError("Open a branch first") // a lead always belongs to a branch
  const form=await prisma.form.findUnique({where:{id:formId},select:{fields:{orderBy:{order:"asc"}}}})
  if(!form) throw new NotFoundError("Form not found")
  const lead:Record<string,unknown>={}
  for(const field of form.fields){
    const value=data?.[field.key]
    if(field.required && (value===undefined || value==="")) throw new BadRequestError(`${field.label} is required`)
    if(value!==undefined && value!=="") lead[field.key]=value
  }
  // the owner doesn't work leads (they can't be assigned one), so a lead they add starts unassigned
  const creator=await prisma.user.findUnique({where:{id:userId},select:{isOwner:true}})
  await prisma.lead.create({data:{formId,branchId,data:lead as object,assignedToId:creator?.isOwner ? null : userId,leadEvents:{create:{type:"CREATED",userId}}}})
  return 'Lead created'
}

export async function updateLeadStatusService(leadId:string,status:LeadStatus,userId:string,branchId?:string){
  const user=await prisma.user.findUnique({where:{id:userId},select:{role:{select:{permissions:true}}}})
  if(!user) throw new UnauthorizedError("Please login")
  const perms=user.role.permissions
  const lead=await prisma.lead.findUnique({where:{id:leadId}})
  if(!lead || (branchId && lead.branchId!==branchId)) throw new NotFoundError("Lead not found")
  const canEditAll=perms.includes('*') || perms.includes('leads.edit.all')
  const isMine=lead.assignedToId===userId
  if(!canEditAll && !isMine) throw new ForbiddenError("You can only change your own leads")
  if(lead.status===status) return lead
  const updated=await prisma.lead.update({where:{id:leadId},data:{status,leadEvents:{create:{type:"STATUS_CHANGED",meta:{from:lead.status,to:status},userId}}}})
  return updated
}

export async function updateLeadService(leadId:string,data:any,userId:string,branchId?:string){
  const user=await prisma.user.findUnique({where:{id:userId},select:{role:{select:{permissions:true}}}})
  if(!user) throw new UnauthorizedError("Please login")
  const perms=user.role.permissions
  const lead=await prisma.lead.findUnique({where:{id:leadId}})
  if(!lead || (branchId && lead.branchId!==branchId)) throw new NotFoundError("Lead not found")
  const canEditAll=perms.includes('*') || perms.includes('leads.edit.all')
  const isMine=lead.assignedToId===userId
  if(!canEditAll && !isMine) throw new ForbiddenError("You can only change your own leads")
  const form=await prisma.form.findUnique({where:{id:lead.formId},select:{fields:{orderBy:{order:"asc"}}}})
  if(!form) throw new NotFoundError("Form not found")
  const values:Record<string,unknown>={}
  for(const field of form.fields){
    const value=data?.[field.key]
    if(field.required && (value===undefined || value==="")) throw new BadRequestError(`${field.label} is required`)
    if(value!==undefined && value!=="") values[field.key]=value
  }
  const old=lead.data as Record<string,unknown>
  const fields=form.fields.filter((field)=>JSON.stringify(old[field.key])!==JSON.stringify(values[field.key])).map((field)=>field.label)
  const updated=await prisma.lead.update({where:{id:leadId},data:{data:values as object,...(fields.length ? {leadEvents:{create:{type:"EDITED",meta:{fields},userId}}} : {})},include:{assignedTo:{select:{id:true,name:true}},tags:{select:{id:true,name:true,color:true}}}})
  return updated
}

export async function deleteLeadService(leadId:string,userId:string,branchId?:string){
  const user=await prisma.user.findUnique({where:{id:userId},select:{role:{select:{permissions:true}}}})
  if(!user) throw new UnauthorizedError("Please login")
  const perms=user.role.permissions
  const lead=await prisma.lead.findUnique({where:{id:leadId}})
  if(!lead || (branchId && lead.branchId!==branchId)) throw new NotFoundError("Lead not found")
  const canDeleteAll=perms.includes('*') || perms.includes('leads.delete.all')
  const isMine=lead.assignedToId===userId
  if(!canDeleteAll && !isMine) throw new ForbiddenError("You can only delete your own leads")
  await prisma.lead.delete({where:{id:leadId}})
  return "Lead deleted"
}

export async function assignLeadService(leadId:string,assigneeId:string,userId:string,branchId?:string){
  const user=await prisma.user.findUnique({where:{id:userId},select:{role:{select:{permissions:true}}}})
  if(!user) throw new UnauthorizedError("Please login")
  if(!assigneeId) throw new BadRequestError("Assignee Id required")
  const assignee=await prisma.user.findUnique({where:{id:assigneeId},select:{name:true,status:true,isOwner:true,accessExpiresAt:true,branchId:true,role:{select:{permissions:true}}}})
  if(!assignee) throw new NotFoundError('Assignee not found')
  if(assignee.isOwner) throw new BadRequestError("Leads can't be assigned to the owner")
  if(assignee.status!=='ACTIVE') throw new BadRequestError("This person can't sign in, so they can't work this lead")
  if(assignee.accessExpiresAt && assignee.accessExpiresAt<new Date()) throw new BadRequestError("This person's access has expired")
  const assigneePerms=assignee.role.permissions; 
  const canSee=assigneePerms.includes("*") || assigneePerms.includes('leads.view.own') || assigneePerms.includes('leads.view.all')
  const canEdit=assigneePerms.includes("*") || assigneePerms.includes('leads.edit.own') || assigneePerms.includes('leads.edit.all')
  if(! canSee || !canEdit) throw new BadRequestError("This person's role permission not allowing leads view or edit so they can't handle leads")
  const lead=await prisma.lead.findUnique({where:{id:leadId},select:{assignedToId:true,branchId:true,assignedTo:{select:{name:true}}}})
  if(!lead || (branchId && lead.branchId!==branchId)) throw new NotFoundError("Lead not found")
  if(assignee.branchId && assignee.branchId!==lead.branchId) throw new BadRequestError("This person works in another branch")
  if(lead.assignedToId===assigneeId) return "Lead assigned"
  await prisma.$transaction([
    prisma.lead.update({where:{id:leadId},data:{assignedToId:assigneeId,leadEvents:{create:{type:"ASSIGNED",meta:{from:lead.assignedTo?.name ?? null,to:assignee.name},userId}}}}),
    prisma.activity.updateMany({where:{leadId,doneAt:null},data:{assignedToId:assigneeId}}),
  ])
  return "Lead assigned"
}

export async function updateLeadTagsService(leadId:string,tagIds:string[],userId:string,branchId?:string){
  const user=await prisma.user.findUnique({where:{id:userId},select:{role:{select:{permissions:true}}}})
  if(!user) throw new UnauthorizedError("Please login")
  const perms=user.role.permissions
  const lead=await prisma.lead.findUnique({where:{id:leadId},include:{tags:{select:{id:true,name:true}}}})
  if(!lead || (branchId && lead.branchId!==branchId)) throw new NotFoundError("Lead not found")
  const canEditAll=perms.includes('*') || perms.includes('leads.edit.all')
  const isMine=lead.assignedToId===userId
  if(!canEditAll && !isMine) throw new ForbiddenError("You can only change your own leads")
  const found=await prisma.tag.findMany({where:{id:{in:tagIds}},select:{id:true,name:true}})
  if(found.length!==tagIds.length) throw new BadRequestError("Some of these tags don't exist")
  const removedIds=lead.tags.map((tag)=>tag.id).filter((id)=>!tagIds.includes(id))
  const added=found.filter((tag)=>!lead.tags.some((old)=>old.id===tag.id)).map((tag)=>tag.name)
  const removed=lead.tags.filter((tag)=>removedIds.includes(tag.id)).map((tag)=>tag.name)
  const event=added.length || removed.length ? {leadEvents:{create:{type:"TAGS_CHANGED" as const,meta:{added,removed},userId}}} : {}
  const [updated]=await prisma.$transaction([
    prisma.lead.update({where:{id:leadId},data:{tags:{set:tagIds.map((id)=>({id}))},...event},select:{id:true,tags:{select:{id:true,name:true,color:true}}}}),
    prisma.tag.deleteMany({where:{id:{in:removedIds},leads:{none:{}}}}),
  ])
  return updated
}

export async function leadTimelineService(leadId:string,userId:string,branchId?:string){
  const user=await prisma.user.findUnique({where:{id:userId},select:{role:{select:{permissions:true}}}})
  if(!user) throw new UnauthorizedError("Please login")
  const perms=user.role.permissions
  const lead=await prisma.lead.findUnique({where:{id:leadId},select:{assignedToId:true,branchId:true}})
  if(!lead || (branchId && lead.branchId!==branchId)) throw new NotFoundError("Lead not found")
  const canViewAll=perms.includes('*') || perms.includes('leads.view.all')
  const isMine=perms.includes('leads.view.own') && lead.assignedToId===userId
  if(!canViewAll && !isMine) throw new ForbiddenError("You can only see your own leads")
  return prisma.leadEvent.findMany({where:{leadId},orderBy:{createdAt:"desc"},take:100,select:{id:true,type:true,meta:true,createdAt:true,user:{select:{id:true,name:true}}}})
}

export async function importCsvService(formId:string,file:Express.Multer.File|undefined,userId:string,branchId?:string){
  if(!branchId) throw new BadRequestError("Open a branch first") // imported leads join this branch
  if(!file) throw new BadRequestError("Choose a csv file")
  const form=await prisma.form.findUnique({where:{id:formId},select:{id:true,fields:{select:{label:true}}}})
  if(!form) throw new NotFoundError("Form not found")
  const importedData:string[][]=parse(file.buffer,{bom:true,trim:true,to:1})
  if(importedData.length===0) throw new BadRequestError("Imported csv is empty")
  const header=importedData[0]!.map((column)=>column.toLowerCase())
  const labels=form.fields.map((field)=>field.label.toLowerCase())
  for(const column of header){
    if(!labels.includes(column)) throw new BadRequestError(`Unknown column ${column}`)
  }
  for(const label of labels){
    if(!header.includes(label)) throw new BadRequestError (`Missing column: ${label}`)
  }
  if(new Set(header).size<header.length) throw new BadRequestError ("A column appears twice")
  const id=crypto.randomUUID()
   await uploadFile(`imports/${id}.csv`,file.buffer)
  const created=await prisma.import.create({data:{id,fileName:file.originalname,formId,userId}})
  await importQueue.add("import",{importId:created.id,formId,branchId})
  return created
}

export async function importStatusService(formId:string,importId:string){
  const found=await prisma.import.findFirst({where:{id:importId,formId}})
  if(!found) throw new NotFoundError("Import not found")
  return found
}

export async function bulkAssignService(leadsIds:string[],assigneeId:string,userId:string,branchId?:string){
  const assignee=await prisma.user.findUnique({where:{id:assigneeId},select:{accessExpiresAt:true,branchId:true,role:{select:{permissions:true}}, status:true,name:true,isOwner:true}})
  if(!assignee) throw new NotFoundError("Assignee not found")
  if(branchId && assignee.branchId!==branchId) throw new BadRequestError("This person works in another branch")
  const leadBranch=branchId ?? assignee.branchId // only leads of the branch the assignee works in
  if(assignee.accessExpiresAt && assignee.accessExpiresAt<new Date()) throw new BadRequestError("This person's access has expired")
  if(assignee.status!=='ACTIVE') throw new BadRequestError("This person can't sign in, so they can't work this lead")
  if(assignee.isOwner) throw new BadRequestError("Leads can't be assigned to the owner")
  const perms=assignee.role.permissions
  const canSee=perms.includes("*") || perms.includes('leads.view.own') || perms.includes('leads.view.all')
  const canEdit=perms.includes("*") || perms.includes('leads.edit.own') || perms.includes('leads.edit.all')
  if(!canSee || !canEdit) throw new BadRequestError("This person's role permission not allowing leads view or edit so they can't handle leads")
  const leads=await prisma.lead.findMany({where:{id:{in:leadsIds},...(leadBranch && {branchId:leadBranch}),OR:[{assignedToId:null},{assignedToId:{not:assigneeId}}]},select:{id:true,assignedTo:{select:{name:true}}}})
  
  await prisma.$transaction([
    ...leads.map((lead)=>prisma.lead.update({where:{id:lead.id},data:{assignedToId:assigneeId,leadEvents:{create:{type:'ASSIGNED',meta:{from:lead.assignedTo?.name ?? null,to:assignee.name},userId}}}})),
     prisma.activity.updateMany({where:{leadId:{in:leads.map((lead)=>lead.id)},doneAt:null},data:{assignedToId:assigneeId}})
  ])
  return `${leads.length} ${leads.length===1 ? "lead" : "leads"} assigned to ${assignee.name}`
}