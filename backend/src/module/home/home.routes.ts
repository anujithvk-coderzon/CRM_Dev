import { Router } from "express";
import { requireAuth } from "../../middleware/jwt.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { home } from "./home.controller.js";

const router=Router()

router.get('/',requireAuth,requirePermission('leads.view.own','leads.view.all'),home)

export default router;
