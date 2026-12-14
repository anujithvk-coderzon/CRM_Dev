import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { MulterError } from "multer";
import { Prisma } from "../generated/prisma/client.js";
import { AppError } from "../utils/AppError.js";


export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ message: err.message });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({
      message: err.issues[0]?.message ?? "Invalid input",
      errors: err.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })),
    });
    return;
  }
  if (err instanceof MulterError) {
    res.status(400).json({ message: err.code === "LIMIT_FILE_SIZE" ? "File must be under 10 MB" : "Upload one CSV file in the \"file\" field" });
    return;
  }
  console.error(err);
  res.status(500).json({ message: "Something went wrong" });
}
