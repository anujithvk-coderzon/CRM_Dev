import { prisma } from "../../lib/prisma";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../utils/AppError";
import { TaskInput } from "./task.validation";
import { getProjectService } from "../projects/project.service";
import { emailQueue } from "../../queue/email.queue";
import { taskAssignedEmail } from "./task.email";

const STATUS_NAME={TODO:"To do",IN_PROGRESS:"In progress",DONE:"Done"}
const PRIORITY_NAME={LOW:"Low",NORMAL:"Normal",HIGH:"High"}
const sameDay=(a?:Date|null,b?:Date|null)=>(a?.getTime() ?? null)===(b?.getTime() ?? null)

export async function taskCreationService(callerId:string,projectId:string,data:TaskInput,branchId?:string) {
    const project=await prisma.project.findUnique({where:{id:projectId},select:{name:true,branchId:true,managerId:true,dueDate:true}})
    if(!project || (branchId && project.branchId!==branchId)) throw new NotFoundError("Project not found")
    const caller=await prisma.user.findUnique({where:{id:callerId},select:{name:true,role:{select:{permissions:true}}}})
    if(!caller) throw new NotFoundError("User not found")
    const permission=caller.role.permissions;
    const canCreate= permission.includes('*') || permission.includes('branches.management') || permission.includes('tasks.create')
    const canAssign= permission.includes('*') || permission.includes('branches.management') || permission.includes('tasks.assign')
    const userId=data.assignedToId
    if(!canCreate) throw new ForbiddenError("You dont have permission to create tasks")
    if(userId){
        if(!canAssign) throw new ForbiddenError("You dont have permission to assign tasks")
        const user=await prisma.projectMember.findUnique({where:{projectId_userId:{projectId,userId}}})
        if(!user && userId!==project.managerId) throw new NotFoundError("Assignee is not a member of this project")
    }
    if(data.dueDate && project.dueDate && data.dueDate>project.dueDate) throw new BadRequestError("The task can't be due after the project's due date")
    const task=await prisma.task.create({data:{
        title:data.title,
        description:data.description ?? null,
        dueDate: data.dueDate ?? null,
        assignedToId:userId ?? null,
        ...(data.priority && {priority:data.priority}),
        projectId
    }})
    await prisma.taskActivity.create({data:{taskId:task.id,userId:callerId,text:"created this task"}})
    // tell the person it was given to, unless they gave it to themselves
    if(userId && userId!==callerId){
        const assignee=await prisma.user.findUnique({where:{id:userId},select:{email:true}})
        if(assignee) await emailQueue.add("task-assigned",{to:assignee.email,...taskAssignedEmail({assignerName:caller.name,taskTitle:task.title,projectName:project.name,link:`${process.env.CLIENT_URL}/projects/${projectId}`})})
    }
    return 'Task created successfully'
}

// a role that only has "own" task permissions sees just the tasks assigned to them
const SEES_ALL_TASKS=["*","branches.management","tasks.view.all","tasks.create","tasks.edit.all","tasks.delete","tasks.assign"]

export async function getTasksService(userId:string,projectId:string,branchId?:string) {
    await getProjectService(userId,projectId,branchId) // refuses a project the person can't open, or one in another branch
    const user=await prisma.user.findUnique({where:{id:userId},select:{role:{select:{permissions:true}}}})
    if(!user) throw new NotFoundError("User not found")
    const all=SEES_ALL_TASKS.some((key)=>user.role.permissions.includes(key))
    const tasks=await prisma.task.findMany({where:{projectId,...(!all && {assignedToId:userId})},include:{assignedTo:{select:{id:true,name:true}},_count:{select:{comments:true}}},orderBy:{createdAt:'asc'}})
    return tasks
}

// every task given to the caller, across the projects of their branch
export async function myTasksService(userId:string,branchId?:string) {
    const tasks=await prisma.task.findMany({where:{assignedToId:userId,...(branchId && {project:{branchId}})},include:{assignedTo:{select:{id:true,name:true}},project:{select:{id:true,name:true}}},orderBy:{createdAt:'asc'}})
    return tasks
}

// one task with its comments and history
export async function getTaskService(userId:string,taskId:string,branchId?:string) {
    const task=await prisma.task.findUnique({where:{id:taskId},include:{
        assignedTo:{select:{id:true,name:true}},
        project:{select:{id:true,name:true,branchId:true}},
        comments:{orderBy:{createdAt:'asc'},include:{author:{select:{id:true,name:true}}}},
        activity:{orderBy:{createdAt:'desc'},take:30,include:{user:{select:{id:true,name:true}}}}
    }})
    if(!task || (branchId && task.project.branchId!==branchId)) throw new NotFoundError("Task not found")
    await getProjectService(userId,task.projectId,branchId) // refuses a project the person can't open
    const user=await prisma.user.findUnique({where:{id:userId},select:{role:{select:{permissions:true}}}})
    if(!user) throw new NotFoundError("User not found")
    const all=SEES_ALL_TASKS.some((key)=>user.role.permissions.includes(key))
    if(!all && task.assignedToId!==userId) throw new NotFoundError("Task not found")
    return task
}

export async function updateTaskService(callerId:string,taskId:string,data:TaskInput,branchId?:string) {
    const task=await prisma.task.findUnique({where:{id:taskId},select:{title:true,status:true,priority:true,dueDate:true,projectId:true,assignedToId:true,project:{select:{name:true,branchId:true,managerId:true,dueDate:true}}}})
    if(!task || (branchId && task.project.branchId!==branchId)) throw new NotFoundError("Task not found")
    const caller=await prisma.user.findUnique({where:{id:callerId},select:{name:true,role:{select:{permissions:true}}}})
    if(!caller) throw new NotFoundError("User not found")
    const permission=caller.role.permissions;
    const canEditAll= permission.includes('*') || permission.includes('branches.management') || permission.includes('tasks.edit.all')
    const canAssign= permission.includes('*') || permission.includes('branches.management') || permission.includes('tasks.assign')
    const canEditOwn= permission.includes('tasks.edit.own') && task.assignedToId===callerId
    if(!canEditAll && !canEditOwn) throw new ForbiddenError("You can only update tasks assigned to you")
    const statusChanged= data.status && data.status!==task.status
    if(!canEditAll){
        if(statusChanged){
            await prisma.task.update({where:{id:taskId},data:{status:data.status!}})
            await prisma.taskActivity.create({data:{taskId,userId:callerId,text:`moved this to ${STATUS_NAME[data.status!]}`}})
        }
        return 'Task updated successfully'
    }
    const userId=data.assignedToId
    const assigneeChanged=(userId ?? null)!==task.assignedToId
    if(assigneeChanged){
        if(!canAssign) throw new ForbiddenError("You dont have permission to assign tasks")
        if(userId){
            const user=await prisma.projectMember.findUnique({where:{projectId_userId:{projectId:task.projectId,userId}}})
            if(!user && userId!==task.project.managerId) throw new NotFoundError("Assignee is not a member of this project")
        }
    }
    const dueChanged=!sameDay(data.dueDate,task.dueDate)
    if(dueChanged && data.dueDate && task.project.dueDate && data.dueDate>task.project.dueDate) throw new BadRequestError("The task can't be due after the project's due date")
    await prisma.task.update({where:{id:taskId},data:{
        title:data.title,
        description:data.description ?? null,
        dueDate: data.dueDate ?? null,
        assignedToId:userId ?? null,
        ...(data.status && {status:data.status}),
        ...(data.priority && {priority:data.priority})
    }})
    
    const assignee=assigneeChanged && userId ? await prisma.user.findUnique({where:{id:userId},select:{name:true,email:true}}) : null
    const changes:string[]=[]
    if(statusChanged) changes.push(`moved this to ${STATUS_NAME[data.status!]}`)
    if(data.priority && data.priority!==task.priority) changes.push(`set the priority to ${PRIORITY_NAME[data.priority]}`)
    if(dueChanged) changes.push(data.dueDate ? `set the due date to ${data.dueDate.toDateString()}` : "removed the due date")
    if(assigneeChanged) changes.push(assignee ? `gave this to ${assignee.name}` : "left this with nobody")
    if(data.title!==task.title) changes.push("renamed this task")
    if(changes.length) await prisma.taskActivity.createMany({data:changes.map((text)=>({taskId,userId:callerId,text}))})
    if(assignee && userId!==callerId) await emailQueue.add("task-assigned",{to:assignee.email,...taskAssignedEmail({assignerName:caller.name,taskTitle:data.title,projectName:task.project.name,link:`${process.env.CLIENT_URL}/projects/${task.projectId}`})})
    return 'Task updated successfully'
}

export async function deleteTaskService(taskId:string,branchId?:string) {
    const task=await prisma.task.findUnique({where:{id:taskId},select:{project:{select:{branchId:true}}}})
    if(!task || (branchId && task.project.branchId!==branchId)) throw new NotFoundError("Task not found")
    await prisma.task.delete({where:{id:taskId}})
    return 'Task deleted successfully'
}

// anyone who can see a task can talk about it
export async function addCommentService(callerId:string,taskId:string,text:string,branchId?:string) {
    await getTaskService(callerId,taskId,branchId) // refuses a task the person can't see
    await prisma.taskComment.create({data:{taskId,authorId:callerId,text}})
    return 'Comment added'
}
