import { Router } from "express";
import { requireAuth } from "../../middleware/jwt.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { createTag, tags } from "./tag.controller.js";

const router=Router()

router.get('/',requireAuth,requirePermission('leads.view.own','leads.view.all'),tags)
router.post('/',requireAuth,requirePermission('leads.edit.own','leads.edit.all'),createTag)

export default router;
