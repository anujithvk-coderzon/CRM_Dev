import { Router } from "express";
import { requireAuth } from "../../middleware/jwt.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { branches, createBranch, deleteBranch } from "./branch.controller.js";

const router=Router()

router.get('/',requireAuth,requirePermission('branches.management'),branches)
router.post('/',requireAuth,createBranch) // owner only, checked in the service
router.delete('/:branchId',requireAuth,deleteBranch) // owner only, checked in the service

export default router;
