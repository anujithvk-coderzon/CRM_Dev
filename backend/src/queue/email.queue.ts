import {Queue} from "bullmq"
import { bullConnection } from "../lib/redis"

export type EmailJob={to:string,subject:string,text:string,html:string}

export const emailQueue= new Queue<EmailJob>("email",{
    connection:bullConnection,
    defaultJobOptions:{
        attempts:5,
        backoff:{type:'exponential',delay:10_000},
        removeOnComplete:100,
        removeOnFail:500
    }
})