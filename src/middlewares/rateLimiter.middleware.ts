import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { ApiError } from "../utils/ApiError";
import { env } from "../config/env";

// Website Media pages: a visitor's ❤ likes and shares (Admin → Media Feed → Clicks & likes)
export const mediaCounterLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many requests. Please try again later." },
});

// Rate limiter for login endpoint — protect against brute-force DDoS
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30,
  message: new ApiError(429, "Too many login attempts from this network. Please try again in 15 minutes."),
  standardHeaders: true,
  legacyHeaders: false,
});

// Rate limiter for 2FA verification endpoint — 5 wrong codes per 5 minutes
export const twoFALimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 5,
  // Only wrong codes count: successful logins must not use up the limit
  skipSuccessfulRequests: true,
  message: new ApiError(429, "Too many 2FA attempts. Try again in 5 minutes."),
  standardHeaders: true,
  legacyHeaders: false,
});

// Website chatbot — every message costs OpenAI tokens, so this also runs in development
export const chatLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 15,
  message: new ApiError(429, "Too many messages. Please wait a minute and try again."),
  standardHeaders: true,
  legacyHeaders: false,
});

// Chatbot details form — each submit can send WhatsApp messages
// Chat clicks and scripted replies saved before the details form
export const chatTrackLimiter = rateLimit({

  windowMs: 60 * 1000, // 1 minute

  max: 60,

  message: new ApiError(429, "Too many requests. Please wait a minute and try again."),

  standardHeaders: true,

  legacyHeaders: false,

});



// Saumya's voice: replies read out (text-to-speech) and the visitor's recordings turned into text
export const chatVoiceLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 80,
  message: new ApiError(429, "Too many voice requests. Please wait a few minutes."),
  standardHeaders: true,
  legacyHeaders: false,
});

// Spoken calls: opening one, and everything sent during it (turns, tools)
export const chatCallLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 12,
  message: new ApiError(429, "Too many calls. Please wait a few minutes or type your message."),
  standardHeaders: true,
  legacyHeaders: false,
});

// The chat window asks every few seconds whether the team wrote (live chat)
export const chatUpdatesLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  message: new ApiError(429, "Too many requests."),
  standardHeaders: true,
  legacyHeaders: false,
});

export const chatDuringCallLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  message: new ApiError(429, "Too many requests during the call."),
  standardHeaders: true,
  legacyHeaders: false,
});

export const chatTranscribeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  message: new ApiError(429, "Too many recordings. Please wait a few minutes or type your message."),
  standardHeaders: true,
  legacyHeaders: false,
});

export const chatLeadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10,
  message: new ApiError(429, "Too many attempts. Please try again later."),
  standardHeaders: true,
  legacyHeaders: false,
});

export const chatHistoryLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10,
  message: new ApiError(429, "Too many attempts. Please try again later."),
  standardHeaders: true,
  legacyHeaders: false,
});

// General API limiter
// Skipped outside production: locally the admin, the website's server rendering and the
// browser all call the API from the same localhost IP, so one CMS save (plus the page
// loads around it) blows through 100/min and fails with 429.
export const apiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 100,
  message: new ApiError(429, "Too many requests. Slow down."),
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV !== "production",
});

// Advisory Board nomination form — a person rarely needs more than a few submits an hour
export const nominationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10,
  message: new ApiError(429, "Too many nominations from this network. Please try again later."),
  // Only nominations that were saved count: fixing a validation mistake does not use up the limit
  skipFailedRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Website forms: saved submissions per network per hour. Every form gets its own count (one form's visitors never
 * use up another's), and it is off outside production, where every test comes from the same machine.
 */
const websiteFormLimiter = (max: number) =>
  rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max,
    // a plain body (an Error's message is not sent as JSON) the website can show
    message: { success: false, statusCode: 429, message: "Too many enquiries from this network. Please try again later." },
    skipFailedRequests: true,
    skip: () => env.NODE_ENV !== "production",
    standardHeaders: true,
    legacyHeaders: false,
  });

/** Other website forms (feedback, appointments) */
export const enquiryLimiter = websiteFormLimiter(15);
/** Contact Us page form */
export const contactEnquiryLimiter = websiteFormLimiter(15);
/** Pre-Booking registration form */
export const preBookingEnquiryLimiter = websiteFormLimiter(20);
/** Service pages' booking / request forms */
export const serviceEnquiryLimiter = websiteFormLimiter(20);
/** Moksha Sewa / Donate form */
export const donationLimiter = websiteFormLimiter(20);

/** Newsletter "Subscribe" forms */
export const newsletterLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 20,
  message: new ApiError(429, "Too many attempts from this network. Please try again later."),
  standardHeaders: true,
  legacyHeaders: false,
});

// Public 404 report endpoint (the website / edge reports a missing path)
export const notFoundReportLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  message: { success: false, message: "Too many reports. Slow down." },
  standardHeaders: true,
  legacyHeaders: false,
});

// Incoming automation webhook (n8n / Zapier): a few calls a minute is plenty, an audit is heavy
export const auditWebhookLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: { success: false, message: "Too many webhook calls. Slow down." },
  standardHeaders: true,
  legacyHeaders: false,
});

// Failed webhook authentication attempts (guessing the API key)
export const auditWebhookAuthFailLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  skipSuccessfulRequests: true,
  message: { success: false, message: "Too many failed attempts. Try again later." },
  standardHeaders: true,
  legacyHeaders: false,
});

// Public signed report download link
export const reportDownloadLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: { success: false, message: "Too many downloads. Slow down." },
  standardHeaders: true,
  legacyHeaders: false,
});

// Public SEO delivery reads (redirects / overrides): own bucket, so a build-time pull never starves the website's other calls
export const publicSeoReadLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  message: { success: false, message: "Too many requests. Slow down." },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Sending / checking an OTP: 5 per 15 minutes for one phone number or email (whatever network asks), so nobody can
 * flood a number with WhatsApp / email codes (each one costs money) or try codes one after another.
 */
export const contactOtpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyGenerator: (req) => {
    const body = (req.body ?? {}) as { phone?: unknown; email?: unknown };
    const who = String(body.phone || body.email || "").replace(/[^0-9a-z@._+-]/gi, "").toLowerCase();
    return who ? `otp:${req.path}:${who}` : `otp-ip:${req.path}:${ipKeyGenerator(req.ip ?? "")}`;
  },
  message: { success: false, statusCode: 429, message: "Too many OTP requests for this number. Please try again in 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
});
