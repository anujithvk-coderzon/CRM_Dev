import Redis from "ioredis";

export const redis=new Redis(process.env.REDIS!)

export const bullConnection=new Redis(process.env.REDIS!,{maxRetriesPerRequest:null})

redis.on("connect",()=>console.log('Redis connected'));
redis.on("error",(err)=>console.log("Redis connection failed",err.message));