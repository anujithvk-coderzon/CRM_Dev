import { prisma } from "../../lib/prisma";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError} from "../../utils/AppError";
import { ProjectInput } from "./project.validation";

// who sees every project of the branch: the ones whose permission acts on every project (the rest see the ones they manage or are a member of)
const SEES_ALL=["*","branches.management","projects.view.all","projects.edit.all","projects.delete","projects.members"]
const seesAllProjects=(permissions:string[])=>SEES_ALL.some((key)=>permissions.includes(key))

export async function getProjectsService(userId:string,branchId?:string){
    const user=await prisma.user.findUnique({where:{id:userId},select:{id:true,role:{select:{permissions:true}},isOwner:true,status:true,accessExpiresAt:true,branchId:true}})
    if(!user) throw new NotFoundError("User not found")
    if(user.status!='ACTIVE' || user.accessExpiresAt && user.accessExpiresAt <= new Date())throw new ForbiddenError("Your account is inactive or access has expired")
    const all=seesAllProjects(user.role.permissions)
    // the progress bar counts the same tasks the person sees inside the project: everyone's, or only their own
    const allTasks=["*","branches.management","tasks.view.all","tasks.create","tasks.edit.all","tasks.delete","tasks.assign"].some((key)=>user.role.permissions.includes(key))
    const projects=await prisma.project.findMany({
        where:{
            ...(branchId && {branchId}),
            ...(!all && {OR:[{managerId:userId},{members:{some:{userId}}}]})
        },
        include:{manager:{select:{id:true,name:true}},tasks:{where:allTasks ? {} : {assignedToId:userId},select:{status:true,dueDate:true}},_count:{select:{tasks:true}}},
        orderBy:{createdAt:'desc'}
    })
    return projects;
}


export async function createProjectService(userId:string,data:ProjectInput,branchId:string){
  const user=await prisma.user.findUnique({where:{id:userId},select:{id:true,role:{select:{permissions:true}},isOwner:true,status:true,accessExpiresAt:true,branchId:true}})
  if(!user) throw new NotFoundError("User not found")
  if(user.status!='ACTIVE' || user.accessExpiresAt && user.accessExpiresAt <= new Date())throw new ForbiddenError("Your account is inactive or access has expired")
  const canCreate= user.role.permissions.includes("*") || user.role.permissions.includes('branches.management') || user.role.permissions.includes('projects.create')
  if(!canCreate) throw new ForbiddenError("You cannot create projects")
  if(data.managerId && !await prisma.user.findFirst({where:{id:data.managerId,branchId,status:"ACTIVE"},select:{id:true}})) throw new BadRequestError("Pick a project manager from this branch")
  const project=await prisma.project.create({data:{
      name:data.name,
      description:data.description ?? null,     
      branchId,
      managerId:data.managerId ?? (user.isOwner ? null : userId),
      startDate:data.startDate ?? null,         
      dueDate:data.dueDate ?? null,             
      status:'ACTIVE',
    }})
 return project
}

export async function getProjectService(userId:string,projectId:string,branchId?:string){
  const person={select:{id:true,name:true,email:true,role:{select:{name:true}}}}
  const project=await prisma.project.findUnique({where:{id:projectId},include:{manager:person,members:{select:{user:person}},branch:{select:{name:true}}}})
  if(!project || (branchId && project.branchId!==branchId)) throw new NotFoundError("Project not found")
  const user=await prisma.user.findUnique({where:{id:userId},select:{role:{select:{permissions:true}}}})
  if(!user) throw new NotFoundError("User not found")
  const permissions=user.role.permissions
  const all=seesAllProjects(permissions)
  if(!all && project.managerId!==userId && !project.members.some((member)=>member.user.id===userId)) throw new NotFoundError("Project not found")
  return project
}

export async function projectPeopleService(branchId?:string){
  if(!branchId) return []
  const people=await prisma.user.findMany({where:{branchId,status:"ACTIVE",isOwner:false},select:{id:true,name:true,email:true,role:{select:{name:true}}},orderBy:{name:"asc"}})
  return people
}

export async function updateProjectService(userId:string,projectId:string,data:ProjectInput,branchId?:string){
  const project=await prisma.project.findUnique({where:{id:projectId},select:{branchId:true,managerId:true}})
  if(!project || (branchId && project.branchId!==branchId)) throw new NotFoundError("Project not found")
  const user=await prisma.user.findUnique({where:{id:userId},select:{role:{select:{permissions:true}}}})
  if(!user) throw new NotFoundError("User not found")
  const permissions=user.role.permissions
  const all= permissions.includes("*") || permissions.includes('branches.management') || permissions.includes('projects.edit.all')
  if(!all && project.managerId!==userId) throw new ForbiddenError("You can only edit projects you manage")
  if(!all && (data.managerId ?? null)!==project.managerId) throw new ForbiddenError("Only a branch manager can change the project manager")
  if(data.managerId && data.managerId!==project.managerId && !await prisma.user.findFirst({where:{id:data.managerId,branchId:project.branchId,status:"ACTIVE"},select:{id:true}})) throw new BadRequestError("Pick a project manager from this branch")
  // the outgoing manager stays on the project as a member
  if(project.managerId && (data.managerId ?? null)!==project.managerId) await prisma.projectMember.upsert({where:{projectId_userId:{projectId,userId:project.managerId}},update:{},create:{projectId,userId:project.managerId}})
  const updated=await prisma.project.update({where:{id:projectId},data:{
      name:data.name,
      description:data.description ?? null,
      managerId:data.managerId ?? null,
      startDate:data.startDate ?? null,
      dueDate:data.dueDate ?? null,
      ...(data.status && {status:data.status}),
    }})
  return updated
}

export async function deleteProjectService(projectId:string,branchId?:string){
  const project=await prisma.project.findUnique({where:{id:projectId},select:{branchId:true}})
  if(!project || (branchId && project.branchId!==branchId)) throw new NotFoundError("Project not found")
  await prisma.project.delete({where:{id:projectId}}) 
}


export async function addProjectMemberService(projectId:string,userId:string,branchId?:string) {
  const project=await prisma.project.findUnique({where:{id:projectId},select:{branchId:true}})
  if(!project || (branchId && project.branchId!==branchId)) throw new NotFoundError("Project not found")
  const member=await prisma.user.findFirst({where:{id:userId,branchId:project.branchId,status:"ACTIVE",isOwner:false},select:{id:true}})
  if(!member) throw new BadRequestError("Pick a person from this branch")
  const already=await prisma.projectMember.findUnique({where:{projectId_userId:{projectId,userId}}})
  if(already) throw new ConflictError("This person is already on the project")
  await prisma.projectMember.create({data:{projectId,userId}})
  return 'Member added'
}

export async function removeProjectMemberService(projectId:string,userId:string,branchId?:string) {
  const project=await prisma.project.findUnique({where:{id:projectId},select:{branchId:true}})
  if(!project || (branchId && project.branchId!==branchId)) throw new NotFoundError("Project not found")
  const removed=await prisma.projectMember.deleteMany({where:{projectId,userId}})
  if(removed.count===0) throw new NotFoundError("This person isn't on the project")
  // their unfinished tasks go back to nobody, so the work isn't lost with them
  const freed=await prisma.task.updateMany({where:{projectId,assignedToId:userId,status:{not:"DONE"}},data:{assignedToId:null}})
  return freed.count ? `Member removed. ${freed.count} unfinished ${freed.count===1 ? "task is" : "tasks are"} now unassigned` : 'Member removed'
}
