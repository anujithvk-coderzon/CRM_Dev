import { prisma } from "../../lib/prisma.js";
import { BadRequestError } from "../../utils/AppError.js";

// New tags take the next colour in turn, so the list stays easy to tell apart.
const COLORS=["orange","blue","violet","green","red","teal","gray"]

export async function tagsService(){
  const tags=await prisma.tag.findMany({orderBy:{name:"asc"},select:{id:true,name:true,color:true}})
  return tags
}

export async function createTagService(name:string){
  const exists=await prisma.tag.findFirst({where:{name:{equals:name,mode:"insensitive"}}})
  if(exists) throw new BadRequestError(`Tag “${exists.name}” already exists`)
  const count=await prisma.tag.count()
  const tag=await prisma.tag.create({data:{name,color:COLORS[count % COLORS.length]!},select:{id:true,name:true,color:true}})
  return tag
}
