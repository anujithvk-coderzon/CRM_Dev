import { Router } from "express";
import { requireAuth } from "../../middleware/jwt.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { acceptInvite, assignableUsers, blockUser, deleteUser, inviteUser, unblockUser, updateUser, users } from "./user.controller.js";
import { branchScope } from "../../middleware/branchScope.js";

const router=Router()

router.get('/',requireAuth,branchScope,requirePermission('users.view'),users)
router.get('/assignable',requireAuth,branchScope,requirePermission('leads.assign'),assignableUsers)
router.post('/invite',requireAuth,branchScope,requirePermission('users.invite'),inviteUser)
router.post('/accept-invite',acceptInvite)
router.put('/:id',requireAuth,branchScope,requirePermission('users.edit'),updateUser)
router.put('/:id/block',requireAuth,branchScope,requirePermission('users.block'),blockUser)
router.put('/:id/unblock',requireAuth,branchScope,requirePermission('users.block'),unblockUser)
router.delete('/:id',requireAuth,branchScope,requirePermission('users.delete'),deleteUser)

export default router;
