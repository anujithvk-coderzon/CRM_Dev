import { prisma } from "../../lib/prisma.js";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from "../../utils/AppError.js";

export async function branchesService(){
  return prisma.branch.findMany({orderBy:{createdAt:"asc"},select:{id:true,name:true,createdAt:true,_count:{select:{users:true,leads:true}},users:{select:{role:{select:{name:true}}}}}})
}

export async function createBranchService(id:string,name:string){
  const owner=await prisma.user.findUnique({where:{id},select:{isOwner:true}})
  if(!owner?.isOwner) throw new ForbiddenError("Only the owner can create branches")
  const existing=await prisma.branch.findUnique({where:{name}})
  if(existing) throw new ConflictError("A branch with this name already exists")
  return prisma.branch.create({data:{name},select:{id:true,name:true}})
}

export async function deleteBranchService(id:string,branchId:string,moveToBranchId?:string){
  const owner=await prisma.user.findUnique({where:{id},select:{isOwner:true}})
  if(!owner?.isOwner) throw new ForbiddenError("Only the owner can delete branches")
  const branch=await prisma.branch.findUnique({where:{id:branchId},select:{name:true,_count:{select:{users:true,leads:true}}}})
  if(!branch) throw new NotFoundError("Branch not found")
  if(branch._count.users+branch._count.leads===0){
    await prisma.branch.delete({where:{id:branchId}})
    return `${branch.name} deleted`
  }
  if(!moveToBranchId) throw new ConflictError("This branch still has people or leads. Choose a branch to move them to.")
  if(moveToBranchId===branchId) throw new BadRequestError("Pick a different branch to move them to")
  const target=await prisma.branch.findUnique({where:{id:moveToBranchId},select:{name:true}})
  if(!target) throw new BadRequestError("Pick a valid branch to move them to")
  await prisma.$transaction([
    prisma.user.updateMany({where:{branchId},data:{branchId:moveToBranchId}}),
    prisma.lead.updateMany({where:{branchId},data:{branchId:moveToBranchId}}),
    prisma.branch.delete({where:{id:branchId}})
  ])
  return `${branch.name} deleted. Its people and leads moved to ${target.name}`
}
