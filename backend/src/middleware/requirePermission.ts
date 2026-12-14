import { NextFunction,Request,Response } from "express"
import { prisma } from "../lib/prisma"
import { ForbiddenError, UnauthorizedError } from "../utils/AppError"


export const requirePermission=(...keys:string[])=>{
   return async (req:Request,res:Response,next:NextFunction)=>{
    const user=await prisma.user.findUnique({where:{id:req.id!},select:{status:true,accessExpiresAt:true,role:{select:{permissions:true}}}})
    if (!user || user.status !== "ACTIVE") throw new UnauthorizedError("Please login");
    if (user.accessExpiresAt && user.accessExpiresAt < new Date()) throw new UnauthorizedError("Your access has expired");
    const permissions=user.role.permissions
    if(permissions.includes("*")) return next()
    for(const key of keys){
    if(permissions.includes(key)) return next()
    }   
    throw new ForbiddenError("You don't have permission to do this")
   }
}