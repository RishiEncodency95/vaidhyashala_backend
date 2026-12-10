import fs from "fs";
import path from "path";
import { buildCandidateConfirmationEmail } from "../../services/templates/candidateApplicationEmail";
import { buildHrApplicationEmail } from "../../services/templates/hrApplicationEmail";
import { getEmailLogo, LOGO_CID, renderHrForwardEmail } from "../../services/templates/hrForwardEmail";
import { buildSimpleEmail } from "../../services/templates/simpleEmail";
import { buildOtpEmail } from "../../services/otpEmail.service";
import { serviceLabel } from "./messageTemplates.service";
import { VISITOR_SAMPLES, type EmailTemplateDef } from "./messageTemplates.definitions";
import { buildVisitorEmail } from "./visitorEmail";

/**
 * Builds an email template with sample data and the given wording, exactly as the real sender would: for the admin preview
 * (images inlined so the browser shows them) and for test emails (images attached, as in real emails).
 */

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
  attachments: { filename: string; cid?: string; path?: string; content?: Buffer; contentType?: string; contentDisposition?: "inline" }[];
}

const SAMPLE_BREAKDOWN = [
  { label: "Relevant Experience", value: 90 },
  { label: "Education & Qualifications", value: 88 },
  { label: "Service Coordination", value: 85 },
  { label: "Process & Documentation Skills", value: 75 },
  { label: "Communication Skills", value: 80 },
  { label: "Role Requirements", value: 80 },
];

export function renderEmailTemplate(def: EmailTemplateDef, copy: Record<string, string>, vars: Record<string, string>): RenderedEmail {
  if (def.layout === "visitor") {
    const kind = def.kind ?? "service";
    const sample = VISITOR_SAMPLES[kind];
    // a service's own template: the sample registration is for that service
    const service = (def.servicePath && serviceLabel(def.servicePath)) || sample.service;
    return buildVisitorEmail(kind, def.audience ?? "team", { ...sample, service }, copy);
  }
  const score = Number(vars.match_score ?? 85) || 0;
  switch (def.key) {
    case "careers.candidate-confirmation":
      return buildCandidateConfirmationEmail(
        {
          candidateName: vars.candidate_name,
          jobTitle: vars.job_title,
          applicationId: vars.application_id,
          location: vars.location,
          submittedAt: new Date(),
          matchScore: score,
          eligible: true,
          breakdown: SAMPLE_BREAKDOWN,
          supportEmail: vars.support_email,
        },
        copy,
      );
    case "careers.hr-new-application":
      return buildHrApplicationEmail(
        {
          applicationId: vars.application_id,
          jobTitle: vars.job_title,
          submittedAt: new Date(),
          candidate: { name: vars.candidate_name, email: "vijay.sharma@example.com", phone: "+91 98765 43210", location: "Delhi NCR", gender: "male", linkedin: "linkedin.com/in/vijay-sharma" },
          cv: { fileName: "Vijay_Sharma_CV.pdf", sizeBytes: 862_000, url: "" },
          matchScore: score,
          eligible: true,
          breakdown: SAMPLE_BREAKDOWN,
          highlights: ["3 years in field operations and family support", "Coordinated vendors, documents and schedules", "Clear communication in Hindi and English"],
          supportEmail: vars.support_email,
        },
        copy,
      );
    case "careers.hr-forward": {
      const logo = getEmailLogo();
      const mail = renderHrForwardEmail(
        {
          applicationId: vars.application_id,
          forwardedBy: vars.forwarded_by,
          forwardedAt: new Date(),
          note: "Strong field experience; please review this week.",
          share: ["Application Form Details", "AI Analysis Result"],
          candidate: {
            name: vars.candidate_name,
            email: "vijay.sharma@example.com",
            phone: "+91 98765 43210",
            location: "Delhi NCR",
            linkedin: "linkedin.com/in/vijay-sharma",
            totalExperience: "3 years",
            currentCompany: "ABC Logistics",
            currentDesignation: "Field Executive",
            currentCtc: "3.6 LPA",
            expectedCtc: "4.5 LPA",
            noticePeriod: "30 days",
            willingToRelocate: "Yes",
            skills: ["Coordination", "Documentation", "Communication"],
          },
          job: { title: vars.job_title, department: "Operations", screeningQuestions: [] },
          analysis: { score, result: "Eligible", summary: "The CV matches the role's main requirements.", strengths: ["Field operations"], gaps: [] },
          whyInterested: "",
          cvFileName: "Vijay_Sharma_CV.pdf",
          cvShared: true,
          hasLogo: Boolean(logo),
        },
        copy,
      );
      return { ...mail, text: mail.text ?? "", attachments: logo ? [{ filename: "logo.png", content: logo, cid: LOGO_CID, contentType: "image/png", contentDisposition: "inline" }] : [] };
    }
    case "website.email-otp":
      return { ...buildOtpEmail(vars.otp ?? "482917", vars.name ?? "", copy), attachments: [] };
    default:
      return { ...buildSimpleEmail(copy, vars), attachments: [] };
  }
}

const MIME: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp" };

/** The email's HTML with its attached pictures inlined as data: URLs, for showing in a browser */
export function inlineImages(mail: RenderedEmail): string {
  let html = mail.html;
  for (const a of mail.attachments) {
    if (!a.cid) continue;
    let data: Buffer | null = null;
    try {
      data = a.content ?? (a.path ? fs.readFileSync(a.path) : null);
    } catch {
      data = null;
    }
    if (!data) continue;
    const type = a.contentType ?? MIME[path.extname(a.filename || a.path || "").toLowerCase()] ?? "image/png";
    html = html.split(`cid:${a.cid}`).join(`data:${type};base64,${data.toString("base64")}`);
  }
  return html;
}
