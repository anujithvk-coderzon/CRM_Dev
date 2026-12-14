import multer from "multer";
import { BadRequestError } from "./AppError";
import path from "node:path"

export const upload=multer({
    storage:multer.diskStorage({
        destination:'upload/import',
        filename(req, file, callback) {
            callback(null,`${crypto.randomUUID()}.csv`)
        },
    }),
    limits:{fileSize:10*1024*1024},
     fileFilter:(_req,file,cb)=>{
    if(path.extname(file.originalname).toLowerCase()!==".csv") return cb(new BadRequestError("Upload a .csv file"))
    cb(null,true)
  }
}).single("file")