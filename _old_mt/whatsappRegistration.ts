import { serviceTitle, visitorRows, type VisitorRegistrationData } from "../../services/templates/visitorRegistrationEmail";
import { sendWhatsAppTemplate } from "../../services/whatsapp.service";
import { logger } from "../../utils/logger";
import { getWhatsAppTemplate } from "./messageTemplates.service";
import { renderPlain } from "./messageTemplates.render";

/**
 * The values of the WhatsApp registration templates (admin: Message Templates → WhatsApp → Website), from a registration in
 * the shape the registration emails use (VisitorRegistrationData). The form's answers are read from the same rows the email's
 * details card shows (visitorRows), so WhatsApp and email always agree.
 *
 * WhatsApp refuses a template value that is empty or has a line break, a tab or more than four spaces in a row, so every value
 * is one tidy line and a missing answer is sent as "-".
 */
export function registrationWhatsAppVars(d: VisitorRegistrationData, crmUrl?: string): Record<string, string> {
  const rows = visitorRows(d);
  const row = (re: RegExp) => rows.find((r) => re.test(r.label))?.value ?? "";
  const date = row(/^preferred service date$/i);
  const time = row(/^preferred (service )?time|time to connect/i);
  const one = (value: string | undefined) => (value ?? "").replace(/\s+/g, " ").trim() || "-";
  // Indian numbers always as "+91 9876543210" (the forms save them as "+919…", "919…" or "9…")
  const mobile = (value: string | undefined) => {
    const digits = (value ?? "").replace(/\D/g, "");
    const ten = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits.length === 11 && digits.startsWith("0") ? digits.slice(1) : digits;
    return ten.length === 10 ? `+91 ${ten}` : one(value);
  };
  const crm =
    crmUrl ??
    d.crmUrl ??
    `${(process.env.ADMIN_URL || "https://admin.mokshavoyage.in").replace(/\/+$/, "")}/${/pre-booking/i.test(d.service) ? "pre-booking-messages" : /contact/i.test(d.service) ? "contact-us" : "services-enquiry"}`;
  return {
    Name: one(d.name),
    Registration_Number: one(d.registrationNumber),
    Service_Name: one(serviceTitle(d.service)),
    Service_Requirement: one(row(/^service requirement$/i)),
    City_Area: one(row(/^location/i)),
    Date_Time: one([date, time].filter(Boolean).join(", ")),
    Date: one(date),
    Time: one(time),
    Mobile: mobile(d.phone),
    Email: one(d.email),
    Additional_Details: one(d.details),
    CRM_Link: one(crm),
    // Contact Us
    Alternate_Number: mobile(row(/^alternate number$/i)),
    // Pre-Booking: who it is for, where, and when to call back
    Planning_For: one(row(/^planning for$/i)),
    Service_City: one(row(/^preferred service city$/i)),
    Preferred_Time: one(time),
  };
}

export type RegistrationKind = "service" | "contact" | "prebooking";

/** The WhatsApp templates of each website form (admin: Message Templates → WhatsApp → Website) */
const REGISTRATION_WHATSAPP: Record<RegistrationKind, { visitor: string; team: string }> = {
  service: { visitor: "website.whatsapp-registration-visitor", team: "website.whatsapp-registration-team" },
  contact: { visitor: "website.whatsapp-contact-visitor", team: "website.whatsapp-contact-team" },
  prebooking: { visitor: "website.whatsapp-prebooking-visitor", team: "website.whatsapp-prebooking-team" },
};

/**
 * WhatsApp for a website form (service booking form, Contact Us, Pre-Booking Registration), from the same data as its
 * emails: that form's acknowledgement to the visitor and its alert to the team's number(s). Each one goes as
 * its AiSensy campaign first and, when AiSensy cannot send it, as plain text through Opus (whatsapp.service.ts).
 * Templates switched off in the admin (Message Templates → WhatsApp → Website) are not sent. Never throws.
 */
export async function sendRegistrationWhatsApp(d: VisitorRegistrationData, kind: RegistrationKind): Promise<void> {
  try {
    const keys = REGISTRATION_WHATSAPP[kind];
    const [visitor, team] = await Promise.all([getWhatsAppTemplate(keys.visitor), getWhatsAppTemplate(keys.team)]);
    const vars = registrationWhatsAppVars(d);
    const paramsOf = (names: string[]) => names.map((n) => vars[n] ?? "-");
    const sends: Promise<boolean>[] = [];

    if (visitor.enabled && d.phone) {
      sends.push(
        sendWhatsAppTemplate({
          campaignName: visitor.campaignName,
          phone: d.phone,
          userName: vars.Name,
          templateParams: paramsOf(visitor.params),
          source: `website-${kind}`,
          opusText: renderPlain(visitor.opusBody, vars, true),
        }),
      );
    }

    // the team's number (admin, else ADMIN_WHATSAPP_NUMBER); several numbers may be given, separated by commas
    const teamNumbers = team.recipient.split(",").map((n) => n.trim()).filter(Boolean);
    if (team.enabled && !teamNumbers.length) logger.warn("Registration WhatsApp to the team skipped: no team number (Message Templates or ADMIN_WHATSAPP_NUMBER)");
    if (team.enabled) {
      for (const number of teamNumbers) {
        sends.push(
          sendWhatsAppTemplate({
            campaignName: team.campaignName,
            phone: number,
            userName: "Team",
            templateParams: paramsOf(team.params),
            source: `website-${kind}-team`,
            opusText: renderPlain(team.opusBody, vars, true),
          }),
        );
      }
    }
    await Promise.all(sends);
  } catch (error) {
    logger.warn(`Registration WhatsApp failed for ${d.registrationNumber}: ${(error as Error).message}`);
  }
}
