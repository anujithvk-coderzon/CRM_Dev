import { Router } from "express";
import { requireAuth } from "../../middleware/jwt.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { acceptInvite, assignableUsers, blockUser, deleteUser, inviteUser, unblockUser, updateUser, users } from "./user.controller.js";

const router=Router()

router.get('/',requireAuth,requirePermission('users.view'),users)
router.get('/assignable',requireAuth,requirePermission('leads.assign'),assignableUsers)
router.post('/invite',requireAuth,requirePermission('users.invite'),inviteUser)
router.post('/accept-invite',acceptInvite)
router.put('/:id',requireAuth,requirePermission('users.edit'),updateUser)
router.put('/:id/block',requireAuth,requirePermission('users.block'),blockUser)
router.put('/:id/unblock',requireAuth,requirePermission('users.block'),unblockUser)
router.delete('/:id',requireAuth,requirePermission('users.delete'),deleteUser)

export default router;
