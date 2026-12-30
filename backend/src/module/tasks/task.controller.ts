import { Request, Response } from "express";
import { deleteTaskService, getTasksService, taskCreationService, updateTaskService } from "./task.service";
import { taskSchema } from "./task.validation";

export async function createTask(req:Request,res:Response) {
    const validated=taskSchema.safeParse(req.body)
    if(!validated.success) throw validated.error
    const response=await taskCreationService(req.id as string,req.params.projectId as string,validated.data,req.branchId)
    return res.status(200).json({message:response})
}

export async function getTasks(req:Request,res:Response) {
    const tasks=await getTasksService(req.id as string,req.params.projectId as string,req.branchId)
    return res.status(200).json({message:"Success",tasks})
}

export async function updateTask(req:Request,res:Response) {
    const validated=taskSchema.safeParse(req.body)
    if(!validated.success) throw validated.error
    const response=await updateTaskService(req.id as string,req.params.taskId as string,validated.data,req.branchId)
    return res.status(200).json({message:response})
}

export async function deleteTask(req:Request,res:Response) {
    const response=await deleteTaskService(req.params.taskId as string,req.branchId)
    return res.status(200).json({message:response})
}
