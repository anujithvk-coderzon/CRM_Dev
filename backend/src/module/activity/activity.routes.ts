import { Router } from "express";
import { requireAuth } from "../../middleware/jwt.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { completeActivity, deleteActivity, updateActivity } from "./activity.controller.js";

const router=Router()

router.put('/:activityId',requireAuth,requirePermission('leads.edit.all','leads.edit.own'),updateActivity)
router.put('/:activityId/done',requireAuth,requirePermission('leads.edit.all','leads.edit.own'),completeActivity)
router.delete('/:activityId',requireAuth,requirePermission('leads.edit.all','leads.edit.own'),deleteActivity)

export default router;
