import { Router } from "express";
import { requireAuth } from "../../middleware/jwt.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { branchScope } from "../../middleware/branchScope.js";
import { assignLead, bulkAssign, deleteLead, leadTimeline, updateLead, updateLeadStatus, updateLeadTags } from "./lead.controller.js";
import { createActivity } from "../activity/activity.controller.js";

const router=Router()

router.put('/:leadId',requireAuth,branchScope,requirePermission('leads.edit.all','leads.edit.own'),updateLead)
router.delete('/:leadId',requireAuth,branchScope,requirePermission('leads.delete.all','leads.delete.own'),deleteLead)
router.put('/:leadId/status',requireAuth,branchScope,requirePermission('leads.edit.all','leads.edit.own'),updateLeadStatus)
router.put('/:leadId/assign',requireAuth,branchScope,requirePermission('leads.assign'),assignLead)
router.put('/:leadId/tags',requireAuth,branchScope,requirePermission('leads.edit.all','leads.edit.own'),updateLeadTags)
router.get('/:leadId/timeline',requireAuth,branchScope,requirePermission('leads.view.own','leads.view.all'),leadTimeline)
router.post('/:leadId/activities',requireAuth,branchScope,requirePermission('leads.edit.all','leads.edit.own'),createActivity)
router.put('/leads/assign/bulk',requireAuth,branchScope,requirePermission('leads.assign'),bulkAssign)
export default router;
