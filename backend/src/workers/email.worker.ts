import { Worker } from "bullmq";
import { EmailJob } from "../queue/email.queue";
import { sendMail } from "../utils/mailer";
import { Connection } from "pg";
import { bullConnection } from "../lib/redis";


export const emailWorker=new Worker<EmailJob>("email",async(job)=>{
await sendMail(job.data)
},{connection:bullConnection,concurrency:5})

emailWorker.on("completed",(job)=>console.log(`Email sent to ${job.data.to}`));
emailWorker.on("failed",(job,err)=>console.log(`Email to ${job?.data.to} failed`,err.message));