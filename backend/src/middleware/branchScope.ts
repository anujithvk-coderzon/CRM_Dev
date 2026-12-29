import { NextFunction, Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { ForbiddenError, UnauthorizedError } from "../utils/AppError";


export const branchScope=async(req:Request,res:Response,next:NextFunction)=>{
    const user= await prisma.user.findUnique({where:{id:req.id!},select:{branchId:true,role:{select:{permissions:true}}}})
    if(!user) throw new UnauthorizedError("Please login")
    const permissions=user.role.permissions
    const seesAll=permissions.includes("*") || permissions.includes("branches.management")
    if(seesAll){
        const opened=req.headers["x-branch-id"]
        req.branchId=typeof opened ==='string'&& opened ? opened : undefined
    }
    else{
       if(!user.branchId) throw new ForbiddenError("You aren't in a branch yet. Ask the owner to add you to one.")
       req.branchId=user.branchId
    }
    next()
    }