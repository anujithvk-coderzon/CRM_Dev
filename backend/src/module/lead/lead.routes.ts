import { Router } from "express";
import { requireAuth } from "../../middleware/jwt.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { assignLead, deleteLead, leadTimeline, updateLead, updateLeadStatus, updateLeadTags } from "./lead.controller.js";
import { createActivity } from "../activity/activity.controller.js";

const router=Router()

router.put('/:leadId',requireAuth,requirePermission('leads.edit.all','leads.edit.own'),updateLead)
router.delete('/:leadId',requireAuth,requirePermission('leads.delete.all','leads.delete.own'),deleteLead)
router.put('/:leadId/status',requireAuth,requirePermission('leads.edit.all','leads.edit.own'),updateLeadStatus)
router.put('/:leadId/assign',requireAuth,requirePermission('leads.assign'),assignLead)
router.put('/:leadId/tags',requireAuth,requirePermission('leads.edit.all','leads.edit.own'),updateLeadTags)
router.get('/:leadId/timeline',requireAuth,requirePermission('leads.view.own','leads.view.all'),leadTimeline)
router.post('/:leadId/activities',requireAuth,requirePermission('leads.edit.all','leads.edit.own'),createActivity)

export default router;
