import { Router } from "express";
import { requireAuth } from "../../middleware/jwt.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { branchScope } from "../../middleware/branchScope.js";
import { completeActivity, deleteActivity, updateActivity } from "./activity.controller.js";

const router=Router()

router.put('/:activityId',requireAuth,branchScope,requirePermission('leads.edit.all','leads.edit.own'),updateActivity)
router.put('/:activityId/done',requireAuth,branchScope,requirePermission('leads.edit.all','leads.edit.own'),completeActivity)
router.delete('/:activityId',requireAuth,branchScope,requirePermission('leads.edit.all','leads.edit.own'),deleteActivity)

export default router;
