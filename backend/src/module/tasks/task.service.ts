import { prisma } from "../../lib/prisma";
import { ForbiddenError, NotFoundError } from "../../utils/AppError";
import { TaskInput } from "./task.validation";
import { getProjectService } from "../projects/project.service";



export async function taskCreationService(callerId:string,projectId:string,data:TaskInput,branchId?:string) {
    const project=await prisma.project.findUnique({where:{id:projectId},select:{branchId:true}})
    if(!project || (branchId && project.branchId!==branchId)) throw new NotFoundError("Project not found")
    const caller=await prisma.user.findUnique({where:{id:callerId},select:{role:{select:{permissions:true}}}})
    if(!caller) throw new NotFoundError("User not found")
    const permission=caller.role.permissions;
    const canCreate= permission.includes('*') || permission.includes('branches.management') || permission.includes('tasks.create')
    const canAssign= permission.includes('*') || permission.includes('branches.management') || permission.includes('tasks.assign')
    const userId=data.assignedToId
    if(!canCreate) throw new ForbiddenError("You dont have permission to create tasks")
    if(userId){
        if(!canAssign) throw new ForbiddenError("You dont have permission to assign tasks")
        const user=await prisma.projectMember.findUnique({where:{projectId_userId:{projectId,userId}}})
        if(!user) throw new NotFoundError("Assignee is not a member of this project")
    }
    await prisma.task.create({data:{
        title:data.title,
        description:data.description ?? null,
        dueDate: data.dueDate ?? null,
        assignedToId:userId ?? null,
        projectId
    }})
    return 'Task created successfully'
}

// a role that only has "own" task permissions sees just the tasks assigned to them
const SEES_ALL_TASKS=["*","branches.management","tasks.view.all","tasks.create","tasks.edit.all","tasks.delete","tasks.assign"]

export async function getTasksService(userId:string,projectId:string,branchId?:string) {
    await getProjectService(userId,projectId,branchId) // refuses a project the person can't open, or one in another branch
    const user=await prisma.user.findUnique({where:{id:userId},select:{role:{select:{permissions:true}}}})
    if(!user) throw new NotFoundError("User not found")
    const all=SEES_ALL_TASKS.some((key)=>user.role.permissions.includes(key))
    const tasks=await prisma.task.findMany({where:{projectId,...(!all && {assignedToId:userId})},include:{assignedTo:{select:{id:true,name:true}}},orderBy:{createdAt:'asc'}})
    return tasks
}

export async function updateTaskService(callerId:string,taskId:string,data:TaskInput,branchId?:string) {
    const task=await prisma.task.findUnique({where:{id:taskId},select:{projectId:true,assignedToId:true,project:{select:{branchId:true}}}})
    if(!task || (branchId && task.project.branchId!==branchId)) throw new NotFoundError("Task not found")
    const caller=await prisma.user.findUnique({where:{id:callerId},select:{role:{select:{permissions:true}}}})
    if(!caller) throw new NotFoundError("User not found")
    const permission=caller.role.permissions;
    const canEditAll= permission.includes('*') || permission.includes('branches.management') || permission.includes('tasks.edit.all')
    const canAssign= permission.includes('*') || permission.includes('branches.management') || permission.includes('tasks.assign')
    if(!canEditAll && task.assignedToId!==callerId) throw new ForbiddenError("You can only edit tasks assigned to you")
    const userId=data.assignedToId
    if((userId ?? null)!==task.assignedToId){
        if(!canAssign) throw new ForbiddenError("You dont have permission to assign tasks")
        if(userId){
            const user=await prisma.projectMember.findUnique({where:{projectId_userId:{projectId:task.projectId,userId}}})
            if(!user) throw new NotFoundError("Assignee is not a member of this project")
        }
    }
    await prisma.task.update({where:{id:taskId},data:{
        title:data.title,
        description:data.description ?? null,
        dueDate: data.dueDate ?? null,
        assignedToId:userId ?? null,
        ...(data.status && {status:data.status})
    }})
    return 'Task updated successfully'
}

export async function deleteTaskService(taskId:string,branchId?:string) {
    const task=await prisma.task.findUnique({where:{id:taskId},select:{project:{select:{branchId:true}}}})
    if(!task || (branchId && task.project.branchId!==branchId)) throw new NotFoundError("Task not found")
    await prisma.task.delete({where:{id:taskId}})
    return 'Task deleted successfully'
}
