import { prisma } from "../../lib/prisma.js";
import { UnauthorizedError } from "../../utils/AppError.js";
import { formsService } from "../form/form.service.js";

const PAGE_SIZE=50
const leadSelect={id:true,formId:true,data:true,assignedTo:{select:{id:true,name:true}},form:{select:{name:true,fields:{select:{key:true},orderBy:{order:"asc" as const}}}}}

async function myActivityService(to:Date,userId:string,team=false,cursor?:string,branchId?:string){
  const owner=team ? {} : {assignedToId:userId}
  const inBranch=branchId ? {branchId} : {} // an activity's branch is its lead's branch
  const activities=await prisma.activity.findMany({where:{...owner,lead:inBranch,doneAt:null,dueAt:{lte:to}},orderBy:[{dueAt:"asc"},{id:"asc"}],take:PAGE_SIZE,...(cursor ? {cursor:{id:cursor},skip:1} : {}),select:{id:true,type:true,note:true,dueAt:true,assignedTo:{select:{id:true,name:true}},lead:{select:leadSelect}}})
  const nextCursor=activities.length===PAGE_SIZE ? activities[PAGE_SIZE-1]!.id : null
  const leads=await prisma.lead.findMany({where:{...owner,...inBranch,activities:{none:{doneAt:null}},status:{notIn:['WON','LOST']}},orderBy:{createdAt:"desc"},take:10,select:leadSelect})
  return {
    activities:activities.map((activity)=>({id:activity.id,type:activity.type,note:activity.note,dueAt:activity.dueAt,assignedTo:activity.assignedTo,lead:shortLead(activity.lead)})),
    nextCursor,
    noFollowUp:leads.map(shortLead)
  }
}

function shortLead(lead:{id:string,formId:string,data:unknown,assignedTo:{id:string,name:string}|null,form:{name:string,fields:{key:string}[]}}){
  const data=lead.data as Record<string,unknown>
  const first=lead.form.fields.find((field)=>data[field.key]!==undefined && data[field.key]!=="")
  return {id:lead.id,formId:lead.formId,name:first ? String(data[first.key]) : "Lead",assignedTo:lead.assignedTo,form:{name:lead.form.name}}
}

async function attentionService(branchId?:string){
  const open={status:{notIn:['WON' as const,'LOST' as const]},...(branchId && {branchId})}
  const inactive={assignedTo:{OR:[{status:{not:'ACTIVE' as const}},{accessExpiresAt:{lt:new Date()}}]}}
  const [unassigned,unassignedCount,ownerInactive,ownerInactiveCount]=await Promise.all([
    prisma.lead.findMany({where:{...open,assignedToId:null},orderBy:{createdAt:"desc"},take:10,select:leadSelect}),
    prisma.lead.count({where:{...open,assignedToId:null}}),
    prisma.lead.findMany({where:{...open,...inactive},orderBy:{createdAt:"desc"},take:10,select:leadSelect}),
    prisma.lead.count({where:{...open,...inactive}}),
  ])
  return {unassigned:unassigned.map(shortLead),unassignedCount,ownerInactive:ownerInactive.map(shortLead),ownerInactiveCount}
}

export async function homeService(to:Date,team:boolean,cursor:string|undefined,userId:string,branchId?:string){
  const user=await prisma.user.findUnique({where:{id:userId,status:'ACTIVE'},select:{role:{select:{permissions:true}}}})
  if(!user) throw new UnauthorizedError("Please login")
  const perms=user.role.permissions
  const seesAll=perms.includes('*') || perms.includes('leads.view.all')
  const forms=await formsService(userId,branchId)
  const {activities,nextCursor,noFollowUp}=await myActivityService(to,userId,team && seesAll,cursor,branchId)
  const attention=seesAll ? await attentionService(branchId) : null
  return {forms,activities,nextCursor,noFollowUp,attention}
}
