import fs from "fs";
import path from "path";
import { esc, formatSubmittedAt, type EmailAttachment } from "../../services/templates/candidateApplicationEmail";
import { serviceTitle, visitorRows, type VisitorRegistrationData } from "../../services/templates/visitorRegistrationEmail";
import { VISITOR_SAMPLES, type VisitorKind } from "./messageTemplates.definitions";
import { renderHtml, renderPlain, type TemplateVars } from "./messageTemplates.render";

/**
 * The website registration emails with the admin's wording (admin: Message Templates → Website): the same design as
 * services/templates/visitorRegistrationEmail.ts (to the team) and visitorConfirmationEmail.ts (to the visitor), which it
 * follows line for line, with every text taken from the template. Used by the admin's Preview and Send Test; the live emails
 * are still sent by those two files with their built-in wording.
 */

/** Design px (the artwork is 978 wide inside its frame) → email px (700 wide) */
const K = 700 / 978;
const f = (n: number) => Math.round(n * K * 2) / 2;

const INK = "#081855";
const BLUE = "#0b0bb0";
const BLUE_SOFT = "#1212a4";
const GREEN = "#12875f";
const FRAME = "#a6abbd";
const FONT = "'Poppins','Helvetica Neue',Helvetica,Arial,sans-serif";

const ASSET_DIRS = [
  path.resolve(process.cwd(), "assets/email/visitor"),
  path.resolve(__dirname, "../../../assets/email/visitor"),
  path.resolve(__dirname, "../../../../assets/email/visitor"),
];
const assetDir = () => ASSET_DIRS.find((p) => fs.existsSync(p)) ?? ASSET_DIRS[0];

/** The photo beside the heading: one whole picture (the built-in hero-m.jpg is 584 × 270), the heading in the white beside it */
const PHOTO_W = 398;
const PHOTO_H = Math.round((PHOTO_W * 270) / 584);
const TEXT_W = 700 - 2 - PHOTO_W;
/** Uploaded pictures (Cloudinary) cut to the built-in picture's shape at twice the size, so any photo fits the design */
const PHOTO_FIT = `c_fill,g_auto,w_${PHOTO_W * 2},h_${PHOTO_H * 2},q_auto:good,f_jpg`;
const HEADER_FIT = "c_fill,g_auto,w_1400,h_252,q_auto:good,f_jpg";
const fitCloudinary = (url: string, transform: string) =>
  transform && /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//i.test(url) ? url.replace(/\/image\/upload\//i, `/image/upload/${transform}/`) : url;

/** The rows of the details card whose label is part of the template (the others are the form's own questions) */
const LABEL_KEYS: Record<string, string> = {
  "Registration Number": "labelNumber",
  "Visitor Name": "labelName",
  "Mobile Number": "labelPhone",
  "Email Address": "labelEmail",
  "Additional Details": "labelDetails",
};

/**
 * The details card of the sample registration exactly as the email builds it (the same visitorRows() as the sender, in its
 * order), for the admin's editor: `labelKey` marks a row whose label is a template field; the other rows are the form's own.
 */
export const sampleTable = (kind: VisitorKind, service?: string) => {
  const d = { ...VISITOR_SAMPLES[kind], ...(service ? { service } : {}) };
  return {
    received: formatSubmittedAt(d.submittedAt),
    rows: visitorRows(d).map((r) => ({ label: r.label, value: r.value, labelKey: LABEL_KEYS[r.label] ?? null, accent: Boolean(r.green) })),
  };
};

const contactOf = (d: VisitorRegistrationData) => ({
  phone: d.contact?.phone ?? process.env.CONTACT_PHONE ?? "+91 9220147229",
  email: d.contact?.email ?? process.env.CONTACT_EMAIL ?? "info@mokshavoyage.in",
  website: d.contact?.website ?? process.env.CONTACT_WEBSITE ?? "www.mokshavoyage.in",
});

export const visitorVars = (d: VisitorRegistrationData): TemplateVars => {
  const contact = contactOf(d);
  return {
    registration_number: d.registrationNumber,
    visitor_name: d.name,
    visitor_first_name: d.name.trim().split(/\s+/)[0] || d.name,
    visitor_phone: d.phone,
    visitor_email: d.email ?? "",
    service_name: serviceTitle(d.service),
    site_phone: contact.phone,
    site_email: contact.email,
    site_website: contact.website,
  };
};

export function buildVisitorEmail(kind: VisitorKind, audience: "team" | "visitor", data: VisitorRegistrationData, copy: Record<string, string>) {
  const vars = visitorVars(data);
  // a new line in a text is the design's laptop-only line break (phones wrap by themselves)
  const t = (key: string) => renderHtml(copy[key] ?? "", vars, { br: ` <br class="d-br">` });
  const p = (key: string) => renderPlain(copy[key] ?? "", vars);
  const dir = assetDir();
  const used = new Map<string, string>();
  const img = (cid: string, file: string, width: number, alt = "", style = "") => {
    used.set(cid, file);
    return `<img src="cid:${cid}" width="${width}" alt="${esc(alt)}" style="display:block;border:0;outline:none;text-decoration:none;width:${width}px;height:auto;${style}">`;
  };
  const text = (size: number, color: string, weight = 400, extra = "") =>
    `font-family:${FONT};font-size:${f(size)}px;font-weight:${weight};color:${color};line-height:1.25;${extra}`;
  const gap = (h: number) => `<tr><td height="${f(h)}" style="height:${f(h)}px;line-height:${f(h)}px;font-size:1px">&nbsp;</td></tr>`;

  // Pictures: the admin's upload (Message Templates) when there is one, otherwise the built-in picture
  const picture = (key: string, cid: string, file: string, width: number, alt: string, style: string, transform = "") => {
    const url = (copy[key] ?? "").trim();
    if (!/^https:\/\/\S+$/i.test(url)) return img(cid, file, width, alt, style);
    return `<img src="${esc(fitCloudinary(url, transform))}" width="${width}" alt="${esc(alt)}" style="display:block;border:0;outline:none;text-decoration:none;width:${width}px;height:auto;${style}">`;
  };
  const photo = (width: number) =>
    picture("picturePhoto", "v-hero-m", "hero-m.jpg", width, "Our team assisting a family", `width:100%;max-width:${width}px;margin-left:auto;`, PHOTO_FIT);

  /** The heading and greeting beside one whole photo (laptop); on a phone the photo sits between them */
  const hero = (heading: string, greeting: string, padTop: number) => `
      <tr><td class="d-only" style="padding:0">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td valign="top" width="${TEXT_W}" style="width:${TEXT_W}px;padding:0 0 0 ${f(37.2)}px">
              <table role="presentation" width="100%" height="${PHOTO_H + f(10)}" cellpadding="0" cellspacing="0" border="0" style="height:${PHOTO_H + f(10)}px">
                <tr><td valign="top" style="padding:${f(padTop)}px 0 0 0">${heading}</td></tr>
                <tr><td valign="bottom" style="padding:0">${greeting}</td></tr>
              </table>
            </td>
            <td valign="top" width="${PHOTO_W}" style="width:${PHOTO_W}px;padding:${f(10)}px 0 0 0;line-height:0;font-size:0">${photo(PHOTO_W)}</td>
          </tr>
        </table>
      </td></tr>
      <tr><td class="m-only" style="display:none;max-height:0;overflow:hidden;mso-hide:all;padding:0">
        <div class="side-m" style="padding:${f(30)}px ${f(38)}px 0 ${f(37.2)}px">${heading}</div>
        <div style="padding:${f(14)}px 0 0 0;line-height:0;font-size:0">${photo(f(584))}</div>
        <div class="side-m" style="padding:0 ${f(38)}px 0 ${f(37.2)}px">${greeting}</div>
      </td></tr>`;

  const team = audience === "team";
  const isContact = kind === "contact";
  const contact = contactOf(data);
  const received = formatSubmittedAt(data.submittedAt);
  const rows = visitorRows(data);
  const label = (r: { label: string }) => (LABEL_KEYS[r.label] ? t(LABEL_KEYS[r.label]) : esc(r.label));
  const labelPlain = (r: { label: string }) => (LABEL_KEYS[r.label] ? p(LABEL_KEYS[r.label]) : r.label);

  // ---- details table
  const detailRow = (r: { label: string; value: string; green?: boolean }, i: number) => {
    const line = i < rows.length - 1 ? `border-bottom:1px solid #d9dfec;` : "";
    const isLong = r.value.length > 44 || r.value.includes("\n");
    const vAlign = isLong ? "top" : "middle";
    const padTopBottom = isLong ? f(6) : f(3.2);
    const valueHtml = esc(r.value).replace(/\r\n|\r|\n/g, "<br>");
    return `
      <tr>
        <td class="stack lab" width="${f(295)}" valign="${vAlign}" style="width:${f(295)}px;padding:${padTopBottom}px 0 ${f(isLong ? 8 : 3.2)}px ${f(25.6)}px;${line}${text(20.6, BLUE, 600)}">${label(r)}</td>
        <td class="hide-m" width="${f(55)}" valign="${vAlign}" style="width:${f(55)}px;padding:${padTopBottom}px 0 0 ${f(6)}px;${line}${text(21, BLUE, 700)}">:</td>
        <td class="stack val" valign="${vAlign}" style="padding:${padTopBottom}px ${f(20)}px ${padTopBottom}px 0;${line}${
          r.green ? text(21, "#12905f", 600) : text(19.5, "#111111", 400, `line-height:${isLong ? "1.35" : "1.2"};`)
        }word-break:break-word">${valueHtml}</td>
      </tr>`;
  };
  const detailsCard = (titleSize: number) => `
      <tr><td class="side-m" style="padding:0 ${f(38)}px 0 ${f(37.2)}px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #aab6d2;border-radius:${f(8)}px;border-collapse:separate;background:#edf2fa">
          <tr><td style="padding:${f(8)}px ${f(20)}px ${f(6)}px ${f(18)}px;background:#dee6f3;border-radius:${f(8)}px ${f(8)}px 0 0">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
              <td valign="middle" style="${text(titleSize, BLUE, 600, `line-height:${f(34)}px;`)}">${t("detailsTitle")}</td>
              <td class="hide-m" align="right" valign="middle" style="${text(17.5, "#0a0a14", 400, "white-space:nowrap;")}">${esc(received)}</td>
            </tr></table>
          </td></tr>
          <tr><td style="padding:${f(2)}px 0 ${f(2)}px 0">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.map(detailRow).join("")}</table>
          </td></tr>
        </table>
      </td></tr>`;

  const footer = (bg: string, padTop: number, padBottom: number) => `
    <tr><td bgcolor="${bg}" align="center" style="background:${bg};padding:${f(padTop)}px ${f(10)}px ${f(padBottom)}px ${f(10)}px">
      <div style="${text(18.3, "#ffffff", 400, `line-height:${f(28)}px;`)}">
        <a class="foot-i" href="tel:${esc(contact.phone.replace(/[^\d+]/g, ""))}" style="color:#ffffff;text-decoration:none">${esc(contact.phone)}</a>
        <span class="foot-s" style="padding:0 ${f(18)}px">&nbsp;|&nbsp;</span>
        <a class="foot-i" href="mailto:${esc(contact.email)}" style="color:#ffffff;text-decoration:none">${esc(contact.email)}</a>
        <span class="foot-s" style="padding:0 ${f(18)}px">&nbsp;|&nbsp;</span>
        <a class="foot-i" href="https://${esc(contact.website.replace(/^https?:\/\//i, ""))}" style="color:#ffffff;text-decoration:none">${esc(contact.website)}</a>
      </div>
      <div style="${text(18.3, "#ffffff", 400, `line-height:${f(26)}px;margin-top:${f(6)}px;`)}">${t("footerTagline")}</div>
    </td></tr>`;

  let body: string;
  let plainBody: string[];

  if (team) {
    const isPreBooking = kind === "prebooking";
    const hasSchedule = kind === "service" && rows.some((r) => /preferred service (date|time)/i.test(r.label)) && Boolean((copy.note ?? "").trim());
    const phoneDigits = data.phone.replace(/[^\d+]/g, "");
    const crmUrl =
      data.crmUrl ??
      `${(process.env.ADMIN_URL || "https://admin.mokshavoyage.in").replace(/\/+$/, "")}/${isPreBooking ? "pre-booking-messages" : isContact ? "contact-us" : "services-enquiry"}`;

    const eyebrow = `<div style="${text(18.8, GREEN, 700, `line-height:${f(22)}px;letter-spacing:0;`)}"><span class="nowrap-d" style="white-space:nowrap">${t("eyebrow")}</span></div>`;
    const title = `<div style="${text(32.4, INK, 700, `line-height:${f(46)}px;margin-top:${f(31)}px;`)}"><span class="nowrap-d" style="white-space:nowrap">${t("title")}</span></div>`;
    const serviceLine = `<div style="${text(17.7, INK, 600, `line-height:${f(28)}px;margin-top:${f(7)}px;`)}">${t("subtitle")}</div>`;
    const dear = (mt: number) => `<div style="${text(27.1, INK, 700, `line-height:${f(37.2)}px;margin-top:${f(mt)}px;`)}">${t("greeting")}</div>`;
    // Buttons: the colour sits on the table cell (Outlook ignores a background on a link), the link fills the cell
    const callBtn = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="#019364" style="background:#019364;border-radius:${f(8)}px;"><a href="tel:${esc(phoneDigits)}" style="display:block;text-align:center;text-decoration:none;${text(26.8, "#ffffff", 600, `line-height:${f(57)}px;`)}">${t("callButton")}</a></td></tr></table>`;
    const emailBtn = data.email
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="#ffffff" style="background:#ffffff;border:2px solid #1a2780;border-radius:${f(8)}px;"><a href="mailto:${esc(data.email)}?subject=${encodeURIComponent(`Regarding your ${isContact ? "enquiry" : "registration"} ${data.registrationNumber} – Moksha Voyage`)}" style="display:block;text-align:center;text-decoration:none;${text(26, "#00063a", 700, `line-height:${f(53)}px;`)}">${t("emailButton")}</a></td></tr></table>`
      : "";

    body = `${hero(eyebrow + title + serviceLine, dear(0), 33.5)}

      <tr><td class="side-m" style="padding:${f(4)}px ${f(12)}px 0 ${f(37.2)}px">
        <div style="${text(19.2, "#000000", 400, `line-height:${f(27)}px;`)}">${t("intro")}</div>
      </td></tr>
      ${gap(30)}
      ${detailsCard(26.3)}
      ${gap(24)}

      <tr><td class="side-m" style="padding:0 ${f(27)}px 0 ${f(27)}px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:#dcf5f1;border-radius:${f(12)}px"><tr>
          <td width="${f(18)}" style="width:${f(18)}px">&nbsp;</td>
          <td width="${f(7)}" valign="middle" style="width:${f(7)}px;padding:0;font-size:1px;line-height:1px"><div style="width:${f(7)}px;height:${f(60)}px;background:#08a475;border-radius:${f(4)}px;font-size:1px;line-height:1px">&nbsp;</div></td>
          <td style="padding:${f(9)}px ${f(14)}px ${f(14)}px ${f(18)}px">
            <div style="${text(29.4, "#108860", 600, `line-height:${f(38)}px;`)}">${t("actionTitle")}</div>
            <div style="${text(20.5, "#111111", 400, `line-height:${f(28)}px;margin-top:${f(3)}px;`)}">${t("actionText")}</div>
          </td>
        </tr></table>
      </td></tr>
      ${gap(37)}

      <tr><td class="side-m" align="center" style="padding:0 ${f(38)}px">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" class="btns"><tr>
          <td class="stack btn-cell" width="${f(322)}" style="width:${f(322)}px">${callBtn}</td>
          ${emailBtn ? `<td class="hide-m" width="${f(29)}" style="width:${f(29)}px;font-size:1px">&nbsp;</td><td class="stack btn-cell" width="${f(322)}" style="width:${f(322)}px">${emailBtn}</td>` : ""}
        </tr></table>
      </td></tr>
      ${gap(23)}
      <tr><td align="center" style="padding:0 ${f(38)}px">
        <a href="${esc(crmUrl)}" style="${text(22.6, "#12129e", 500, "text-decoration:underline;")}">${t("crmLink")}</a>
      </td></tr>
      ${gap(26)}
      ${
        hasSchedule
          ? `<tr><td class="side-m" style="padding:0 ${f(38)}px 0 ${f(37.2)}px">
        <div style="background:#dee5f5;border-radius:${f(8)}px;padding:${f(9)}px ${f(10)}px;text-align:center;${text(18.2, BLUE_SOFT, 400, `line-height:${f(22)}px;`)}">${t("note")}</div>
      </td></tr>
      ${gap(18)}`
          : ""
      }
      <tr><td align="center" class="side-m" style="padding:0 ${f(38)}px">
        <div style="${text(19.2, "#1212a4", 400, `line-height:${f(24)}px;`)}">${t("footerNote")}</div>
      </td></tr>
      ${gap(30)}`;

    plainBody = [
      p("title"),
      p("subtitle"),
      "",
      p("greeting"),
      p("intro"),
      "",
      ...rows.map((r) => `${labelPlain(r)}: ${r.value}`),
      `Received: ${received}`,
      "",
      p("actionTitle").toUpperCase(),
      p("actionText"),
      `${p("crmLink")}: ${crmUrl}`,
      ...(hasSchedule ? ["", p("note")] : []),
      "",
      p("footerNote").replace(/\s*•\s*/g, " - "),
    ];
  } else {
    const service = serviceTitle(data.service);
    const phoneDigits = contact.phone.replace(/[^\d+]/g, "");
    const eyebrow = `<div style="${text(22.9, GREEN, 700, `line-height:${f(28)}px;`)}">${t("eyebrow")}</div>`;
    // The service as the heading: lines of about 21 letters at most, each kept whole ("Family Assistance &" / "Coordination Service")
    let titleHtml = t("title");
    if ((copy.title ?? "").trim() === "{{service_name}}") {
      const lines: string[] = [];
      for (const word of service.split(/\s+/).filter(Boolean)) {
        const last = lines[lines.length - 1];
        if (last !== undefined && (last + " " + word).length <= 21) lines[lines.length - 1] = `${last} ${word}`;
        else lines.push(word);
      }
      titleHtml = lines.map((l) => `<span style="white-space:nowrap">${esc(l)}</span>`).join("<br>");
    }
    const title = (mt: number) => `<div style="${text(35.4, INK, 700, `line-height:${f(45.5)}px;margin-top:${f(mt)}px;`)}">${titleHtml}</div>`;
    const dear = (mt: number) => `<div style="${text(28.4, INK, 700, `line-height:${f(37.2)}px;margin-top:${f(mt)}px;`)}">${t("greeting")}</div>`;
    const step = (n: string, key: string, last = false) => `
    <tr><td style="padding:0 ${f(18)}px ${last ? 0 : f(5)}px ${f(32)}px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:#f8fcfd;border-radius:${f(10)}px"><tr>
        <td width="${f(63)}" height="${f(44)}" align="center" valign="middle" bgcolor="#c4eee2" style="width:${f(63)}px;height:${f(44)}px;background:#c4eee2;border-radius:${f(10)}px;${text(25.3, "#108962", 700, "line-height:1;")}">${n}</td>
        <td valign="middle" style="padding:0 ${f(10)}px 0 ${f(13.6)}px;${text(19.9, "#111111", 400, "line-height:1.2;")}">${t(key)}</td>
      </tr></table>
    </td></tr>`;

    body = `${hero(eyebrow + title(27.5), dear(10), 34)}

      <tr><td class="side-m" style="padding:${f(3.5)}px ${f(38)}px 0 ${f(37.2)}px">
        <div style="${text(19.4, "#000000", 400, `line-height:${f(27)}px;`)}">${t("intro")}</div>
      </td></tr>
      ${gap(32)}
      ${detailsCard(26.8)}
      ${gap(23)}

      <tr><td class="side-m" style="padding:0 ${f(27)}px 0 ${f(27)}px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:#e1f6f1;border-radius:${f(12)}px">
          <tr>
            <td style="padding:${f(10)}px 0 ${f(10)}px ${f(18)}px">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
                <td width="${f(7)}" valign="top" style="width:${f(7)}px;padding:${f(2)}px 0 0 0;font-size:1px;line-height:1px"><div style="width:${f(7)}px;height:${f(80)}px;background:#04a071;border-radius:${f(4)}px;font-size:1px;line-height:1px">&nbsp;</div></td>
                <td valign="top" style="padding:0">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                    <tr><td style="padding:0 0 ${f(11)}px ${f(20)}px;${text(27.9, "#10885f", 600, `line-height:${f(34)}px;`)}">${t("nextTitle")}</td></tr>
                    ${step("01", "step1")}
                    ${step("02", "step2", true)}
                  </table>
                </td>
              </tr></table>
            </td>
          </tr>
        </table>
      </td></tr>
      ${gap(34)}

      <tr><td class="side-m" align="center" style="padding:0 ${f(38)}px">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" class="btns"><tr>
          <td class="stack btn-cell" width="${f(449)}" align="center" bgcolor="#019064" style="width:${f(449)}px;background:#019064;border-radius:${f(8)}px"><a href="tel:${esc(phoneDigits)}" style="display:block;text-align:center;text-decoration:none;${text(24.8, "#ffffff", 600, `line-height:${f(50)}px;`)}">${t("button")}</a></td>
        </tr></table>
      </td></tr>
      ${gap(18)}

      <tr><td align="center" class="side-m" style="padding:0 ${f(38)}px">
        <div style="${text(16.7, "#5b5b60", 400, `line-height:${f(24.5)}px;font-style:italic;`)}">${t("disclaimer")}</div>
      </td></tr>
      ${gap(21)}

      <tr><td class="side-m" style="padding:0 ${f(38)}px 0 ${f(37.2)}px">
        <div style="${text(18.6, "#000000", 400, `line-height:${f(24)}px;`)}">${t("regards")}</div>
        <div style="${text(20.4, INK, 700, `line-height:${f(28)}px;margin-top:${f(3)}px;`)}">${t("signature")}</div>
      </td></tr>
      ${gap(22)}`;

    plainBody = [
      p("eyebrow").toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()),
      renderPlain(copy.title ?? "", vars),
      "",
      p("greeting"),
      p("intro"),
      "",
      p("detailsTitle").toUpperCase(),
      ...rows.map((r) => `${labelPlain(r)}: ${r.value}`),
      "",
      p("nextTitle").toUpperCase(),
      `01 ${p("step1")}`,
      `02 ${p("step2")}`,
      "",
      `${p("button")}: ${contact.phone}`,
      "",
      p("disclaimer"),
      "",
      p("regards"),
      p("signature"),
    ];
  }

  const rawHtml = `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="color-scheme" content="light only">
  <meta name="supported-color-schemes" content="light only">
  <title>${esc(p("title"))} – Moksha Voyage</title>
  <link href="https://fonts.googleapis.com/css2?family=Poppins:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap" rel="stylesheet">
  <!--[if mso]><xml><o:OfficeDocumentSettings><o:AllowPNG/><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
  <style>
    body{margin:0;padding:0;width:100% !important;background:#ffffff;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
    table{border-collapse:collapse;mso-table-lspace:0;mso-table-rspace:0}
    img{-ms-interpolation-mode:bicubic}
    a{color:inherit}
    @media only screen and (max-width:620px){
      .wrap{width:100% !important;min-width:0 !important}
      br.d-br{display:none !important}${team ? "\n      .nowrap-d{white-space:normal !important}" : ""}
      /*MOBILE_FONTS*/
      .d-only{display:none !important}
      .m-only{display:block !important;max-height:none !important;overflow:visible !important}
      .stack{display:block !important;width:100% !important;box-sizing:border-box}
      .hide-m{display:none !important}
      .side-m{padding-left:14px !important;padding-right:14px !important}
      .lab{padding:10px 14px 0 14px !important;border-bottom:0 !important}
      .val{padding:2px 14px 10px 14px !important}
      ${
        team
          ? `.btn-cell{padding:0 0 10px 0 !important}
      .btn-cell a{padding:12px 0 !important}
      .btns,.btns tbody,.btns tr{display:block !important;width:100% !important}`
          : `.btn-cell a{padding:12px 6px !important;font-size:19px !important}`
      }
      .foot-i{display:block !important;padding:4px 0 !important}
      .foot-s{display:none !important}
    }
  </style>
</head>
<body style="margin:0;padding:0;background:#ffffff">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all">${esc(p("preheader"))}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff"><tr><td align="center" style="padding:0">
  <!--[if mso]><table role="presentation" width="700" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
  <table role="presentation" class="wrap" width="700" cellpadding="0" cellspacing="0" border="0" style="width:700px;max-width:100%;background:#ffffff;font-family:${FONT};color:${INK}">
    <tr><td style="padding:0;line-height:0;font-size:0">${picture("pictureHeader", "v-header", "header.jpg", 700, "Moksha Voyage", "width:100%;max-width:700px;", HEADER_FIT)}</td></tr>
    <tr><td style="padding:0;border-left:1px solid ${FRAME};border-right:1px solid ${FRAME}">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      ${body}
    </table>
    </td></tr>
    ${team ? footer("#002657", 18, 17) : footer("#012758", 14, 15)}
  </table>
  <!--[if mso]></td></tr></table><![endif]-->
  </td></tr></table>
</body>
</html>`;

  // Phones: every font size gets a larger phone size (a class per size)
  const sizes = new Set<number>();
  const html = rawHtml
    .replace(/<([a-z][a-z0-9]*)\b([^>]*)>/gi, (tag, _name: string, attrs: string) => {
      const m = /style="[^"]*?font-size:([\d.]+)px/i.exec(attrs);
      if (!m || /data-fixed/.test(attrs)) return tag;
      const key = Math.round(parseFloat(m[1]) * 10);
      sizes.add(key);
      const cls = `fs${key}`;
      return /\bclass="/i.test(attrs) ? tag.replace(/\bclass="/i, `class="${cls} `) : tag.replace(/^<([a-z][a-z0-9]*)/i, `<$1 class="${cls}"`);
    })
    .replace(
      "/*MOBILE_FONTS*/",
      [...sizes].map((k) => `.fs${k}{font-size:${Math.round(Math.min(26, Math.max(14, (k / 10) * 1.3)) * 2) / 2}px !important;line-height:1.3 !important}`).join("\n      "),
    );

  const plain = [...plainBody, ...(team ? [] : [""]), `${contact.phone} | ${contact.email} | ${contact.website}`, p("footerTagline")].join("\n");

  const attachments: EmailAttachment[] = [...used.entries()].map(([cid, file]) => ({
    filename: path.basename(file),
    path: path.join(dir, file),
    cid,
    contentDisposition: "inline",
  }));

  return { subject: p("subject"), html, text: plain, attachments };
}
