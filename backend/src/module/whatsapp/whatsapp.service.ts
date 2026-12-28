import { prisma } from "../../lib/prisma";
import { BadRequestError, NotFoundError } from "../../utils/AppError";

export async function receiveWebhookService(body:any){
  for(const entry of body.entry ?? []){
    for(const change of entry.changes ?? []){
      const value=change.value
      const name=value.contacts?.[0]?.profile?.name
      for(const message of value.messages ?? []){
        const conversation=await prisma.whatsAppConversation.upsert({where:{waId:message.from},create:{waId:message.from,name},update:{lastMessageAt:new Date()}})
        await prisma.whatsAppMessage.upsert({where:{waMessageId:message.id},create:{conversationId:conversation.id,sender:"CUSTOMER",type:message.type,text:message.text?.body,waMessageId:message.id},update:{}})
      }
      for(const status of value.statuses ?? []){
        await prisma.whatsAppMessage.updateMany({where:{waMessageId:status.id},data:{status:status.status}})
      }
    }
  }
}


export async function replayService(conversationId:string,text:string,userId:string) {
    const conversation=await prisma.whatsAppConversation.findUnique({where:{id:conversationId}})
    if(!conversation) throw new NotFoundError("Conversation not found")
    if(Date.now()-conversation.lastMessageAt.getTime()>24*60*60*1000) throw new BadRequestError("The 24-hour reply window has closed")
    const res=await fetch(`https://graph.facebook.com/v25.0/${process.env.WHATSAPP_PHONE_ID}/messages`,{
        method:"POST",
        headers:{Authorization:`Bearer ${process.env.WHATSAPP_TOKEN}`,
        "Content-Type":"application/json"},
        body:JSON.stringify({messaging_product:"whatsapp",to:conversation.waId,type:"text",text:{body:text}})
    })
    const data:any=await res.json()
    if(!res.ok) throw new BadRequestError(data.error?.message ?? "Whatsapp could not send the message")
    // a reply also moves the chat to the top of the list
    await prisma.whatsAppConversation.update({where:{id:conversationId},data:{updatedAt:new Date()}})
    return prisma.whatsAppMessage.create({data:{conversationId,sender:"USER",text,waMessageId:data.messages[0].id,status:"sent",userId}})

}

export async function conversationsService(){
  return prisma.whatsAppConversation.findMany({orderBy:{updatedAt:"desc"},select:{id:true,waId:true,name:true,lastMessageAt:true,messages:{orderBy:{createdAt:"desc"},take:1,select:{text:true,sender:true,createdAt:true}}}})
}

export async function messagesService(conversationId:string){
  return prisma.whatsAppMessage.findMany({where:{conversationId},orderBy:{createdAt:"asc"},select:{id:true,sender:true,text:true,status:true,createdAt:true,user:{select:{name:true}}}})
}
