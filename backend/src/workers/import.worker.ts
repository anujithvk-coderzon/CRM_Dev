import { bullConnection } from './../lib/redis';
import { Worker } from "bullmq";
import { ImportJob } from "../queue/import.queue";
import { prisma } from "../lib/prisma";
import { parse } from "csv-parse/sync";
import { deleteFile, getFile } from '../lib/bunny';

const BATCH=100


export const importWorker=new Worker<ImportJob>("import",async(job)=>{
  const {importId,formId,branchId}=job.data
  const filePath=`imports/${importId}.csv`

  const form=await prisma.form.findUniqueOrThrow({where:{id:formId},select:{fields:true}})
  const records:Record<string,string>[]=parse(await getFile(filePath),{columns:(header:string[])=>header.map((column)=>column.toLowerCase()),bom:true,skip_empty_lines:true,trim:true})
  const current=await prisma.import.update({where:{id:importId},data:{status:"RUNNING",total:records.length}})

  const leads:Record<string,string>[]=[]
  const errors:{row:number,reason:string}[]=[]
  records.forEach((record,index)=>{
    const lead:Record<string,string>={}
    for(const field of form.fields){
      const value=record[field.label.toLowerCase()]
      if(value) lead[field.key]=value
    }
    const missing=form.fields.find((field)=>field.required && !lead[field.key])
    if(missing) errors.push({row:index+2,reason:`${missing.label} is missing`})  
    else leads.push(lead)
  })
  await prisma.import.update({where:{id:importId},data:{failed:errors.length}})

  for(let start=0;start<leads.length;start+=BATCH){
    const part=leads.slice(start,start+BATCH)
    await prisma.$transaction(async(tx)=>{
      const created=await tx.lead.createManyAndReturn({data:part.map((data)=>({formId,branchId,data})),select:{id:true}})
      await tx.leadEvent.createMany({data:created.map((lead)=>({type:"CREATED" as const,meta:{source:"Import"},leadId:lead.id,userId:current.userId}))})
    })
    await prisma.import.update({where:{id:importId},data:{imported:start+part.length}})
  }

  await prisma.import.update({where:{id:importId},data:{status:"DONE",errors:errors.slice(0,1000)}})
  await deleteFile(filePath)
},{connection:bullConnection})

importWorker.on("completed",(job)=>console.log(`Import ${job.data.importId} done`))
importWorker.on("failed",async(job,err)=>{
  console.log(`Import ${job?.data.importId} failed`,err.message)
  if(job) await prisma.import.update({where:{id:job.data.importId},data:{status:"FAILED"}}).catch(()=>{})
})
