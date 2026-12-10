import { Router } from "express";
import {
  sendPhoneOtp,
  verifyPhoneOtp,
  sendEmailOtp,
  verifyEmailOtp,
} from "./verify.controller";
import { contactOtpLimiter } from "../../middlewares/rateLimiter.middleware";

const router = Router();

router.post("/send-phone-otp", contactOtpLimiter, sendPhoneOtp);
router.post("/verify-phone-otp", contactOtpLimiter, verifyPhoneOtp);
router.post("/send-email-otp", contactOtpLimiter, sendEmailOtp);
router.post("/verify-email-otp", contactOtpLimiter, verifyEmailOtp);

export default router;
