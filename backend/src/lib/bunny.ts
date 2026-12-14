const base=`https://${process.env.BUNNY_STORAGE_HOST}/${process.env.BUNNY_STORAGE_ZONE}`
const key=process.env.BUNNY_STORAGE_KEY!

export async function uploadFile(path:string,body:Buffer){
 const res=await fetch(`${base}/${path}`,{method:"PUT",headers:{AccessKey:key},body:new Uint8Array(body)})
 if(!res.ok) throw new Error(`Bunny upload failed:${res.status}`)
}

export async function getFile(path:string){
    const res=await fetch(`${base}/${path}`,{headers:{AccessKey:key}})
    if(!res.ok) throw new Error(`Bunny download failed: ${res.status}`)
    return Buffer.from(await res.arrayBuffer())
}

export async function deleteFile(path:string) {
    await fetch(`${base}/${path}`,{method:"DELETE",headers:{AccessKey:key}})
}