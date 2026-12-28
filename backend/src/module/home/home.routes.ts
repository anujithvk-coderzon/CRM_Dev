import { Router } from "express";
import { requireAuth } from "../../middleware/jwt.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { branchScope } from "../../middleware/branchScope.js";
import { home } from "./home.controller.js";

const router=Router()

router.get('/',requireAuth,branchScope,requirePermission('leads.view.own','leads.view.all'),home)

export default router;
