import { requireAuth } from './../../middleware/jwt';
import { Router } from "express";
import { authStatus, register, login, logout, rotateAccessToken, me, profile, changePassword, forgotPassword, resetPassword } from "./auth.controller.js";

const router = Router();

router.get("/status", authStatus);
router.post("/register", register);
router.post("/login", login);
router.get('/me',requireAuth,me)
router.get('/profile',requireAuth,profile)
router.post('/change-password',requireAuth,changePassword)
router.post('/forgot-password',forgotPassword)
router.post('/reset-password',resetPassword)
router.post("/refresh", rotateAccessToken);
router.post("/logout",logout);
export default router;
