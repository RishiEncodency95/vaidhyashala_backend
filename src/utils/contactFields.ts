import { z } from "zod";

const mobileMessage = "Enter a valid mobile number with 7 to 15 digits.";

export const contactNameSchema = z.string().trim().min(1, "Enter your name.").max(100, "Use 100 characters or fewer.")
  .pipe(z.string().regex(/^(?=.*\p{L})[\p{L}\p{M}\p{Pd} .’'\u200C\u200D]+$/u, "Use letters and standard name punctuation."));

export const contactMobileSchema = z.string().trim().min(1, "Enter your mobile number.")
  .pipe(z.string().regex(/^\+?[\d\s()-]+$/, mobileMessage))
  .transform((value) => value.replace(/[\s()-]/g, ""))
  .pipe(z.string().regex(/^(?:\d{7,15}|\+[1-9]\d{6,14})$/, mobileMessage));
