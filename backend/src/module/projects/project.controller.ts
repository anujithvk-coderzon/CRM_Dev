import { Request, Response } from "express";
import { addProjectMemberService, removeProjectMemberService, createProjectService, deleteProjectService, getProjectService, getProjectsService, projectPeopleService, updateProjectService } from "./project.service";
import { projectSchema } from "./project.validation";
import { BadRequestError } from "../../utils/AppError";

export async function getProjects(req:Request,res:Response){
const userId= req.id as string;
const branchId=req.branchId
const projects=await getProjectsService(userId,branchId)
return res.status(200).json({message:"Projects fetched successfully", projects})
}

export async function createProject(req:Request,res:Response){
    const userId=req.id as string;
    const branchId=req.branchId;
    if(!branchId) throw new BadRequestError("Branch selection required")
    const validated=projectSchema.safeParse(req.body)
    if(!validated.success) throw validated.error
    const project=await createProjectService(userId,validated.data,branchId)
    return res.status(201).json({message:"Project created",project})
}

export async function projectPeople(req:Request,res:Response){
    const people=await projectPeopleService(req.branchId)
    return res.status(200).json({message:"Success",people})
}

export async function updateProject(req:Request,res:Response){
    const validated=projectSchema.safeParse(req.body)
    if(!validated.success) throw validated.error
    const project=await updateProjectService(req.id!,req.params.projectId as string,validated.data,req.branchId)
    return res.status(200).json({message:"Project updated",project})
}

export async function deleteProject(req:Request,res:Response){
    await deleteProjectService(req.params.projectId as string,req.branchId)
    return res.status(200).json({message:"Project deleted"})
}

export async function getProject(req:Request,res:Response){
    const project=await getProjectService(req.id!,req.params.projectId as string,req.branchId)
    return res.status(200).json({message:"Success",project})
}

export async function addProjectMember(req:Request,res:Response){
    const response=await addProjectMemberService(req.params.projectId as string,req.params.userId as string,req.branchId)
    return res.status(201).json({message:response})
}


export async function removeProjectMember(req:Request,res:Response){
    const response=await removeProjectMemberService(req.params.projectId as string,req.params.userId as string,req.branchId)
    return res.status(200).json({message:response})
}
