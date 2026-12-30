import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import authRoutes from "./module/auth/auth.routes.js";
import formRoutes from "./module/form/form.routes.js";
import userRoutes from "./module/user/user.routes.js";
import roleRoutes from "./module/role/role.routes.js";
import tagRoutes from "./module/tag/tag.routes.js";
import leadRoutes from "./module/lead/lead.routes.js";
import activityRoutes from "./module/activity/activity.routes.js";
import homeRoutes from "./module/home/home.routes.js";
import whatsappRoutes from "./module/whatsapp/whatsapp.routes.js"
import branchRoutes from "./module/branch/branch.routes.js";
import projectRoutes from "./module/projects/project.routes.js";
import taskRoutes from "./module/tasks/task.routes.js";
import { errorHandler } from "./middleware/errorHandler.js";

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: process.env.CLIENT_URL ?? "http://localhost:5173",
    credentials: true,
  }),
);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.use("/api/auth", authRoutes);
app.use("/api/forms", formRoutes);
app.use("/api/users", userRoutes);
app.use("/api/roles", roleRoutes);
app.use("/api/tags", tagRoutes);
app.use("/api/leads", leadRoutes);
app.use("/api/activities", activityRoutes);
app.use("/api/home", homeRoutes);
app.use('/api/whatsapp',whatsappRoutes)
app.use("/api/branches", branchRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/tasks", taskRoutes);
app.get('/privacy',(_req,res)=>res.send('We store customer WhatsApp messages only to respond to enquiries and never share them.'))

app.use(errorHandler);

export default app;
