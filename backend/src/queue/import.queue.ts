import { Queue } from "bullmq"
import { bullConnection } from "../lib/redis"


export type ImportJob={importId:string,formId:string,branchId:string}


export const importQueue=new Queue<ImportJob>("import",{
  connection:bullConnection,
  defaultJobOptions:{
    attempts:1,
    removeOnComplete:100,
    removeOnFail:500
  }
})

