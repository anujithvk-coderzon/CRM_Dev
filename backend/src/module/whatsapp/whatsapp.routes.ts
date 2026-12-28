import { requirePermission } from './../../middleware/requirePermission';
import { Router } from "express";
import { requireAuth } from "../../middleware/jwt";
import { conversations, messages, receiveWebhook, reply, verifyWebhook } from "./whatsapp.controller";

const router=Router()

router.get('/webhook',verifyWebhook)
router.post('/webhook',receiveWebhook)
router.get('/conversations',requireAuth,requirePermission('whatsapp.management'),conversations)
router.get('/conversations/:conversationId/messages',requireAuth,requirePermission('whatsapp.management'),messages)
router.post('/conversations/:conversationId/reply',requireAuth,requirePermission('whatsapp.management'),reply)

export default router