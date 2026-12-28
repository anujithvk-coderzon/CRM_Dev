import { prisma } from "../../lib/prisma.js";
import { BadRequestError, ForbiddenError, NotFoundError, UnauthorizedError } from "../../utils/AppError.js";
import type { ActivityCreateInput } from './activity.validation.js';

export async function createActivityService(leadId:string,data:ActivityCreateInput,userId:string,branchId?:string){
  const user=await prisma.user.findUnique({where:{id:userId},select:{role:{select:{permissions:true}}}})
  if(!user) throw new UnauthorizedError("Please login")
  const perms=user.role.permissions
  const lead=await prisma.lead.findUnique({where:{id:leadId}})
  if(!lead || (branchId && lead.branchId!==branchId)) throw new NotFoundError("Lead not found")
  const canEditAll=perms.includes('*') || perms.includes('leads.edit.all')
  const isMine=lead.assignedToId===userId
  if(!canEditAll && !isMine) throw new ForbiddenError("You can only add follow-ups to your own leads")
  const [activity]=await prisma.$transaction([
    prisma.activity.create({data:{
      leadId,
      type:data.type,
      note:data.note,
      dueAt:data.dueAt,
      assignedToId:lead.assignedToId ?? userId,
      createdById:userId
    },include:{assignedTo:{select:{id:true,name:true}},createdBy:{select:{id:true,name:true}}}}),
    prisma.leadEvent.create({data:{type:"FOLLOWUP_ADDED",meta:{type:data.type,dueAt:data.dueAt.toISOString()},leadId,userId}}),
  ])
  return activity
}

export async function completeActivityService(activityId:string,userId:string,branchId?:string){
  const user=await prisma.user.findUnique({where:{id:userId},select:{role:{select:{permissions:true}}}})
  if(!user) throw new UnauthorizedError("Please login")
  const perms=user.role.permissions
  const activity=await prisma.activity.findUnique({where:{id:activityId},include:{lead:{select:{assignedToId:true,branchId:true}}}})
  if(!activity || (branchId && activity.lead.branchId!==branchId)) throw new NotFoundError("Follow-up not found")
  const canEditAll=perms.includes('*') || perms.includes('leads.edit.all')
  const isMine=activity.lead.assignedToId===userId
  if(!canEditAll && !isMine) throw new ForbiddenError("You can only change your own leads")
  const leadId=activity.leadId
  if(activity.doneAt) throw new BadRequestError("This follow-up is already done")
  await prisma.$transaction([
    prisma.activity.update({where:{id:activityId},data:{doneAt:new Date()}}),
    prisma.leadEvent.create({data:{type:"FOLLOWUP_DONE",meta:{type:activity.type,note:activity.note},leadId,userId}}),
  ])
  const next=await prisma.activity.findFirst({where:{leadId,doneAt:null},orderBy:{dueAt:"asc"},select:{id:true,type:true,note:true,dueAt:true}})
  return next
}

export async function updateActivityService(activityId:string,data:ActivityCreateInput,userId:string,branchId?:string){
  const user=await prisma.user.findUnique({where:{id:userId},select:{role:{select:{permissions:true}}}})
  if(!user) throw new UnauthorizedError("Please login")
  const perms=user.role.permissions
  const activity=await prisma.activity.findUnique({where:{id:activityId},include:{lead:{select:{assignedToId:true,branchId:true}}}})
  if(!activity || (branchId && activity.lead.branchId!==branchId)) throw new NotFoundError("Follow-up not found")
  const canEditAll=perms.includes('*') || perms.includes('leads.edit.all')
  const isMine=activity.lead.assignedToId===userId
  if(!canEditAll && !isMine) throw new ForbiddenError("You can only change your own leads")
  const leadId=activity.leadId
  if(activity.doneAt) throw new BadRequestError("A done follow-up can't be changed")
  await prisma.activity.update({where:{id:activityId},data:{type:data.type,note:data.note,dueAt:data.dueAt}})
  // the time may have moved, so send back whichever open one now comes first
  const next=await prisma.activity.findFirst({where:{leadId,doneAt:null},orderBy:{dueAt:"asc"},select:{id:true,type:true,note:true,dueAt:true}})
  return next
}

export async function deleteActivityService(activityId:string,userId:string,branchId?:string){
  const user=await prisma.user.findUnique({where:{id:userId},select:{role:{select:{permissions:true}}}})
  if(!user) throw new UnauthorizedError("Please login")
  const perms=user.role.permissions
  const activity=await prisma.activity.findUnique({where:{id:activityId},include:{lead:{select:{assignedToId:true,branchId:true}}}})
  if(!activity || (branchId && activity.lead.branchId!==branchId)) throw new NotFoundError("Follow-up not found")
  const canEditAll=perms.includes('*') || perms.includes('leads.edit.all')
  const isMine=activity.lead.assignedToId===userId
  if(!canEditAll && !isMine) throw new ForbiddenError("You can only change your own leads")
  const leadId=activity.leadId
  await prisma.activity.delete({where:{id:activityId}})
  const next=await prisma.activity.findFirst({where:{leadId,doneAt:null},orderBy:{dueAt:"asc"},select:{id:true,type:true,note:true,dueAt:true}})
  return next
}
