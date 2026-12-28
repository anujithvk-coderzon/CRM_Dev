import { Router } from "express";
import { requireAuth } from "../../middleware/jwt.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { branchScope } from "../../middleware/branchScope.js";
import { addField, createForm, deleteField, form, forms } from "./form.controller.js";
import { createLead, importCsv, importStatus, leads } from "../lead/lead.controller.js";
import { upload } from "../../utils/multer.js";

const router=Router()

router.get('/',requireAuth,branchScope,requirePermission('forms.view','leads.view.own','leads.view.all'),forms)
router.post('/',requireAuth,requirePermission('forms.create'),createForm)
router.get('/:id',requireAuth,requirePermission('forms.view','leads.view.own','leads.view.all'),form)
router.post('/:id/fields',requireAuth,requirePermission('forms.edit'),addField)
router.delete('/:id/fields/:fieldId',requireAuth,requirePermission('forms.edit'),deleteField)
// a form's leads: listing and adding need the form, everything else is under /api/leads/:leadId
router.get('/:id/leads',requireAuth,branchScope,requirePermission('leads.view.own','leads.view.all'),leads)
router.post('/:id/leads',requireAuth,branchScope,requirePermission('leads.create'),createLead)
router.post('/:id/imports',requireAuth,branchScope,requirePermission('leads.import'),upload,importCsv)
router.get('/:id/imports/:importId',requireAuth,requirePermission('leads.import'),importStatus)

export default router;
