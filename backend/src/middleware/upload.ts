import crypto from "node:crypto";
import path from "node:path";
import multer from "multer";
import { BadRequestError } from "../utils/AppError.js";

// One CSV file in the "file" field, max 10 MB, saved as uploads/imports/<random id>.csv
export const uploadCsv=multer({
  storage:multer.diskStorage({
    destination:"uploads/imports",
    filename:(_req,_file,cb)=>cb(null,`${crypto.randomUUID()}.csv`)   // never trust the user's file name on disk
  }),
  limits:{fileSize:10*1024*1024},
  fileFilter:(_req,file,cb)=>{
    if(path.extname(file.originalname).toLowerCase()!==".csv") return cb(new BadRequestError("Upload a .csv file"))
    cb(null,true)
  }
}).single("file")
