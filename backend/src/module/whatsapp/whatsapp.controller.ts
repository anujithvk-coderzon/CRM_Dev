import { Request, Response } from "express";
import { conversationsService, messagesService, receiveWebhookService, replayService } from "./whatsapp.service";


export async function verifyWebhook(req:Request,res:Response){
  if(req.query["hub.mode"]==="subscribe" && req.query["hub.verify_token"]===process.env.WHATSAPP_VERIFY_TOKEN) return res.status(200).send(req.query["hub.challenge"])
  return res.sendStatus(403)
}

export async function receiveWebhook(req:Request,res:Response) {
    await receiveWebhookService(req.body)
    return res.sendStatus(200)
}

export async function reply(req:Request,res:Response){
  const text=req.body.text?.trim()
  if(!text) return res.status(400).json({message:"Write a message"})
  const sent=await replayService(req.params.conversationId as string,text,req.id!)
  return res.status(201).json({message:"Message sent",sent})
}

export async function conversations(req:Request,res:Response){
  const conversations=await conversationsService()
  return res.status(200).json({message:"Success",conversations})
}

export async function messages(req:Request,res:Response){
  const messages=await messagesService(req.params.conversationId as string)
  return res.status(200).json({message:"Success",messages})
}
