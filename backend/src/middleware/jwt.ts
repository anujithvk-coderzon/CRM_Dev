import jwt from 'jsonwebtoken'
import crypto from 'crypto'
import { NextFunction, Request, Response } from 'express'
import { BadRequestError, UnauthorizedError } from '../utils/AppError'

export const accessTokenGeneration=(id:string)=>{
const token=jwt.sign({id},process.env.ACCESS_TOKEN_SECRET!,{expiresIn:15*60})
return token
}

export const refreshTokenGeneration=(id:string)=>{
const token=jwt.sign({id},process.env.REFRESH_TOKEN_SECRET!,{expiresIn:7*24*60*60})
return token
}

export const hash=(token:string)=>{
return crypto.createHash('sha256').update(token).digest('hex')
}


export const inviteTokenGeneration=()=>{
const token=crypto.randomBytes(32).toString('hex')
return { token, tokenHash:hash(token), expiresAt:new Date(Date.now()+48*60*60*1000) }
}

export const resetTokenGeneration=()=>{
const token=crypto.randomBytes(32).toString('hex')
return { token, tokenHash:hash(token), expiresAt:new Date(Date.now()+60*60*1000) }
}


export const verifyAccessToken=(token:string)=>{
 return jwt.verify(token,process.env.ACCESS_TOKEN_SECRET!) as {id:string}
}


export const verifyRefreshToken=(token:string)=>{
 return jwt.verify(token,process.env.REFRESH_TOKEN_SECRET!) as {id:string}
}

export const requireAuth=(req:Request,res:Response,next:NextFunction)=>{
const header=req.headers.authorization
if(!header) throw new UnauthorizedError('Please Sign in')
const token=header.split(' ')[1]
if(!token) throw new UnauthorizedError('please sign in')
try {
    req.id=verifyAccessToken(token).id
} catch (error) {
 throw new UnauthorizedError("Session Expired")
}
next()   
}