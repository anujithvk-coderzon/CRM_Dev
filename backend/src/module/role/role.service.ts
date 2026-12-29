import { prisma } from "../../lib/prisma.js";
import { redis } from "../../lib/redis.js";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from "../../utils/AppError.js";
import { PERMISSION_MODULES } from "../../utils/permissions.js";
import { DeleteRoleInput, RoleInput } from "./role.validation.js";


type CreateRoleType={
    name: string,
    description:string,
    permissions:string[]
}
async function myPermissions(id:string){
    const user=await prisma.user.findUnique({where:{id},select:{role:{select:{permissions:true}}}})
    if(!user) throw new NotFoundError("User not found")
    return user.role.permissions ?? []
}

export async function permissionService(id:string) {
    const mine=await myPermissions(id)
    if(mine.includes("*")) return PERMISSION_MODULES
    return PERMISSION_MODULES.map((m)=>({...m,permissions:m.permissions.filter((p)=>mine.includes(p.key))})).filter((m)=>m.permissions.length>0)
}


// Roles are company-wide. Two counts per role:
// _count.users = the opened branch's people, plus the owner (who sits above every branch)
// totalUsers   = everyone in the company with the role (deleting a role moves all of them, not only this branch's)
export async function rolesService(branchId?:string){
  const [roles,totals]=await Promise.all([
    prisma.role.findMany({orderBy:{createdAt:"asc"},include:{_count:{select:{users:branchId ? {where:{OR:[{branchId},{isOwner:true}]}} : true}}}}),
    prisma.user.groupBy({by:["roleId"],_count:{_all:true}}),
  ])
  return roles.map((role)=>({...role,totalUsers:totals.find((total)=>total.roleId===role.id)?._count._all ?? 0}))
}

export async function createRoleService(id:string,data:RoleInput) {
   const mine=await myPermissions(id)
   // roles are shared by every branch, so a branch manager can't change them
   if(!mine.includes("*") && !mine.includes("branches.management")) throw new ForbiddenError("Roles are shared by every branch. Only the owner or head office can change them.")
   if(!mine.includes("*")){
      const notAllowed=data.permissions.filter((key)=>!mine.includes(key))
      if(notAllowed.length>0) throw new ForbiddenError("You can only give permissions you have yourself")
   }
   const existingRole=await prisma.role.findFirst({where:{name:{equals:data.name,mode:"insensitive"}}})
   if(existingRole) throw new ConflictError("Role with this name already exist")
   const role=await prisma.role.create({data})
   return role
}

async function changeableRole(id:string,roleId:string){
  const me=await prisma.user.findUnique({where:{id},select:{roleId:true,role:{select:{permissions:true}}}})
  if(!me) throw new NotFoundError("User not found")
  const role=await prisma.role.findUnique({where:{id:roleId}})
  if(!role) throw new NotFoundError("Role not found")
  if(role.name==="Owner") throw new ForbiddenError("The Owner role can't be changed")
  const mine=me.role.permissions
  if(!mine.includes("*") && !mine.includes("branches.management")) throw new ForbiddenError("Roles are shared by every branch. Only the owner or head office can change them.")
  if(!mine.includes("*")){
    if(me.roleId===roleId) throw new ForbiddenError("You can't change your own role")
    if(role.permissions.some((key)=>!mine.includes(key))) throw new ForbiddenError("This role is above your permissions")
  }
  return {mine,role}
}

export async function editPermissionService(id:string,roleId:string,data:RoleInput){
  const {mine}=await changeableRole(id,roleId)
  if(!mine.includes("*")){
    const notAllowed=data.permissions.filter((key)=>!mine.includes(key))
    if(notAllowed.length>0) throw new ForbiddenError("You can only give permissions you have yourself")
  }
  const existingRole=await prisma.role.findFirst({where:{name:{equals:data.name,mode:"insensitive"},NOT:{id:roleId}}})
  if(existingRole) throw new ConflictError("Role with this name already exist")
  await prisma.role.update({where:{id:roleId},data})
  return 'Role updated Successfully'
}

export async function deleteRoleService(id:string,roleId:string,{moveToRoleId}:DeleteRoleInput){
  const {mine,role}=await changeableRole(id,roleId)
  const people=await prisma.user.findMany({where:{roleId},select:{id:true}})

  if(people.length===0){
    await prisma.role.delete({where:{id:roleId}})
    return `${role.name} deleted`
  }

  // People still have this role: move them first (never delete people with their role).
  if(!moveToRoleId) throw new ConflictError(`${people.length} user(s) have this role. Choose a role to move them to.`)
  if(moveToRoleId===roleId) throw new BadRequestError("Pick a different role to move them to")
  const target=await prisma.role.findUnique({where:{id:moveToRoleId}})
  if(!target || target.name==="Owner") throw new BadRequestError("Pick a valid role to move them to")
  if(!mine.includes("*") && target.permissions.some((key)=>!mine.includes(key))) throw new ForbiddenError("You can only move people into a role within your own permissions")

  // Move + delete together: if one fails, neither happens.
  await prisma.$transaction([
    prisma.user.updateMany({where:{roleId},data:{roleId:target.id}}),
    prisma.role.delete({where:{id:roleId}}),
  ])

  // Sign the moved people out so their new permissions apply on the next sign-in.
  await redis.del(...people.map((p)=>`refreshToken:${p.id}`))
  return `${role.name} deleted. ${people.length} ${people.length===1?"person":"people"} moved to ${target.name}.`
}

