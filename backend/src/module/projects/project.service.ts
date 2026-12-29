import { prisma } from "../../lib/prisma";
import { BadRequestError, ForbiddenError, NotFoundError} from "../../utils/AppError";
import { ProjectInput } from "./project.validation";

export async function getProjectsService(userId:string,branchId?:string){
    const user=await prisma.user.findUnique({where:{id:userId},select:{id:true,role:{select:{permissions:true}},isOwner:true,status:true,accessExpiresAt:true,branchId:true}})
    if(!user) throw new NotFoundError("User not found")
    if(user.status!='ACTIVE' || user.accessExpiresAt && user.accessExpiresAt <= new Date())throw new ForbiddenError("Your account is inactive or access has expired")
    const all= user.role.permissions.includes("*") || user.role.permissions.includes('branches.management') || user.role.permissions.includes('projects.view.all')
    const projects=await prisma.project.findMany({
        where:{
            ...(branchId && {branchId}),
            ...(!all && {OR:[{managerId:userId},{members:{some:{userId}}}]})
        },
        include:{manager:{select:{id:true,name:true}}},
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

export async function projectPeopleService(branchId?:string){
  if(!branchId) return []
  const people=await prisma.user.findMany({where:{branchId,status:"ACTIVE",isOwner:false},select:{id:true,name:true,role:{select:{name:true}}},orderBy:{name:"asc"}})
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
  if(data.managerId && data.managerId!==project.managerId && !await prisma.user.findFirst({where:{id:data.managerId,branchId:project.branchId,status:"ACTIVE"},select:{id:true}})) throw new BadRequestError("Pick a project manager from this branch")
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