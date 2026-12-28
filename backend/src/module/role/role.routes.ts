import { Router } from "express";
import { requireAuth } from "../../middleware/jwt.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { branchScope } from "../../middleware/branchScope.js";
import { createRole, deleteRole, editPermission, permissions, roles } from "./role.controller.js";

const router=Router()

router.get('/',requireAuth,branchScope,requirePermission('roles.view','users.invite'),roles)
router.get('/permissions',requireAuth,requirePermission('roles.view'),permissions)
router.post('/',requireAuth,requirePermission('roles.create'),createRole)
router.put('/:id',requireAuth,requirePermission('roles.edit'),editPermission)
router.delete('/:id',requireAuth,requirePermission('roles.delete'),deleteRole)

export default router;
