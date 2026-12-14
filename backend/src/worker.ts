import "dotenv/config";
import { bullConnection, redis } from "./lib/redis";
import { emailWorker } from "./workers/email.worker";
import { importWorker } from "./workers/import.worker";



const shutdown=async(signal:string)=>{
    console.log(`${signal} received, closing worker...`);
    await emailWorker.close()
    await importWorker.close()
    await bullConnection.quit()
    await redis.quit()
    process.exit()
}

process.on("SIGINT",()=>shutdown("SIGINT"))
process.on("SIGTERM",()=>shutdown("SIGTERM"))