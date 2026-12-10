import crypto from "crypto";
import { MessageTemplate } from "../../models/MessageTemplate.model";
import { logger } from "../../utils/logger";
import { SITE_PAGES } from "../sitePages/sitePages.registry";
import {
  fieldDefaults,
  MESSAGE_TEMPLATES,
  REGISTRATION_TEAM,
  REGISTRATION_VISITOR,
  templateDef,
  visitorEmailFields,
  visitorVariables,
  type EmailTemplateDef,
  type TemplateDef,
  type WhatsAppTemplateDef,
} from "./messageTemplates.definitions";
import { isRich, sanitizeRich, variablesIn } from "./messageTemplates.render";
import { sampleTable } from "./visitorEmail";

/** An email template as the senders use it: its wording with the admin's edits over the defaults */
export interface EmailTemplate {
  enabled: boolean;
  copy: Record<string, string>;
}

/** A WhatsApp template as the sender uses it */
export interface WhatsAppTemplate {
  enabled: boolean;
  campaignName: string;
  recipient: string;
  params: string[];
  /** the wording (templates whose wording is kept here; "" when it lives only in AiSensy) */
  body: string;
  /** the plain-text wording sent through Opus when AiSensy cannot send (opusBody, else the body; "" when there is none) */
  opusBody: string;
}

/** WhatsApp's limit for a template's text */
const WA_BODY_MAX = 1024;

// Senders read templates on every message; edits are rare, so saved templates are cached briefly (cleared on save).
const CACHE_MS = 60_000;
const cache = new Map<string, { at: number; doc: Record<string, any> | null }>();
const clearCache = () => cache.clear();

async function savedDoc(key: string): Promise<Record<string, any> | null> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.doc;
  try {
    const doc = (await MessageTemplate.findOne({ key }).lean()) as Record<string, any> | null;
    cache.set(key, { at: Date.now(), doc });
    return doc;
  } catch (error) {
    // A database hiccup must never stop an email: the defaults are sent instead
    logger.warn(`Message template "${key}" could not be read, using its defaults: ${(error as Error).message}`);
    return null;
  }
}

// ─── Services a registration template can be for ─────────────────────────────

export interface RegistrationService {
  path: string;
  label: string;
}

/** The website's service pages, from the site page registry (Contact Us and Pre-Booking have their own templates) */
export const registrationServices = (): RegistrationService[] =>
  SITE_PAGES.filter((p) => String(p.path).startsWith("/services/")).map((p) => ({
    path: String(p.path),
    label: String(p.title ?? p.key).replace(/^Service\s+[–-]\s+/, ""),
  }));

export const serviceLabel = (path: string | undefined) => registrationServices().find((s) => s.path === path)?.label ?? "";

// ─── Template definitions: built-in, or created in the admin ─────────────────

const customDef = (doc: Record<string, any>): EmailTemplateDef => {
  const audience = doc.audience === "visitor" ? "visitor" : "team";
  const service = serviceLabel(doc.servicePath) || doc.servicePath || "a service";
  return {
    key: doc.key,
    name: doc.name || "Untitled template",
    group: "Website",
    channel: "email",
    layout: "visitor",
    kind: "service",
    audience,
    servicePath: doc.servicePath,
    custom: true,
    trigger: `To the ${audience === "team" ? "team" : "visitor"} for ${service} registrations (instead of ${audience === "team" ? "New Visitor Registration" : "Registration Received"})`,
    live: true,
    editsLive: false,
    variables: visitorVariables("service"),
    fields: visitorEmailFields("service", audience),
  };
};

/** The definition of `key`: a built-in template, or one created in the admin */
async function resolveDef(key: string): Promise<TemplateDef | null> {
  const builtIn = templateDef(key);
  if (builtIn) return builtIn;
  if (!key.startsWith("custom.")) return null;
  const doc = await savedDoc(key);
  return doc?.custom ? customDef(doc) : null;
}

/** The fields the admin edits (the main wording and pictures); every other text of the design keeps its original wording */
export const editableFields = (def: EmailTemplateDef) => def.fields.filter((f) => f.essential !== false);

/** Fields whose value is plain text (an email subject cannot be formatted; the details table's labels keep the table's style) */
const PLAIN_KEYS = new Set(["subject", "preheader"]);
const isPlainField = (f: { key: string; type?: string }) => PLAIN_KEYS.has(f.key) || /^label[A-Z]/.test(f.key) || f.type === "image" || f.type === "emails";

/**
 * A table label (Registration Number, Visitor Name …) is the name of a row, so an email address or link there is a mistake,
 * usually the browser's autofill: refused, so the table always keeps its row names.
 */
export const labelProblem = (f: { key: string; label: string }, value: string) =>
  /^label[A-Z]/.test(f.key) && /@|:\/\/|\bwww\./i.test(value) ? `${f.label}: a table label is the name of a row, not an email address or link` : "";

const mergeCopy = (def: EmailTemplateDef, saved: Record<string, any> | null) => {
  const copy = fieldDefaults(def.fields);
  const values = (saved?.values ?? {}) as Record<string, unknown>;
  for (const f of editableFields(def)) {
    const value = values[f.key];
    // an emptied field falls back to its default, so a template can never lose a subject or a heading
    if (typeof value === "string" && value.trim()) copy[f.key] = value;
  }
  return copy;
};

const whatsappOf = (def: WhatsAppTemplateDef, saved: Record<string, any> | null): WhatsAppTemplate => {
  const savedBody = saved?.values?.body;
  const body = def.body ? (typeof savedBody === "string" && savedBody.trim() ? savedBody : def.body) : "";
  return {
    enabled: saved?.enabled !== false,
    campaignName: (saved?.campaignName || process.env[def.campaignEnv] || "").trim(),
    recipient: (saved?.recipient || (def.recipientEnv ? process.env[def.recipientEnv] : "") || "").trim(),
    // wording kept here: {{1}}, {{2}} … are its values in the order they appear; otherwise the order chosen in the admin
    params: def.body ? variablesIn(body) : Array.isArray(saved?.params) && saved.params.length ? saved.params : def.defaultParams,
    body,
    opusBody: def.opusBody || body,
  };
};

/** Checks a WhatsApp wording from the admin; returns the problem, or "" */
export const whatsappBodyProblem = (def: WhatsAppTemplateDef, body: string) => {
  if (!def.body) return "This message's wording is set in AiSensy";
  if (body.length > WA_BODY_MAX) return `The message can be at most ${WA_BODY_MAX} characters (WhatsApp's limit)`;
  const known = new Set(def.variables.map((x) => x.name));
  const unknown = variablesIn(body).filter((name) => !known.has(name));
  return unknown.length ? `The message uses unknown value(s): ${unknown.map((n) => `{{${n}}}`).join(", ")}` : "";
};

/** The email template for `key` (defaults when nothing is saved or the database is unreachable) */
export async function getEmailTemplate(key: string): Promise<EmailTemplate> {
  const def = await resolveDef(key);
  if (!def || def.channel !== "email") throw new Error(`Unknown email template "${key}"`);
  const saved = await savedDoc(key);
  return { enabled: def.required ? true : saved?.enabled !== false, copy: mergeCopy(def, saved) };
}

/** The WhatsApp template for `key` */
export async function getWhatsAppTemplate(key: string): Promise<WhatsAppTemplate> {
  const def = templateDef(key);
  if (!def || def.channel !== "whatsapp") throw new Error(`Unknown WhatsApp template "${key}"`);
  return whatsappOf(def, await savedDoc(key));
}

/**
 * The registration email for a submission from `servicePath`: the service's own template (created in the admin, switched on)
 * when there is one, otherwise the default registration template.
 */
export async function pickRegistrationTemplate(audience: "team" | "visitor", servicePath: string): Promise<EmailTemplate & { key: string }> {
  const fallback = audience === "team" ? REGISTRATION_TEAM : REGISTRATION_VISITOR;
  if (servicePath) {
    try {
      const own = (await MessageTemplate.findOne({ custom: true, audience, servicePath, enabled: { $ne: false } }).sort({ updatedAt: -1 }).select("key").lean()) as {
        key?: string;
      } | null;
      if (own?.key) return { key: own.key, ...(await getEmailTemplate(own.key)) };
    } catch (error) {
      logger.warn(`Service registration template could not be read, using the default: ${(error as Error).message}`);
    }
  }
  return { key: fallback, ...(await getEmailTemplate(fallback)) };
}

// ─── Admin ───────────────────────────────────────────────────────────────────

const describe = (def: TemplateDef, saved: Record<string, any> | null) => {
  const base = {
    key: def.key,
    name: def.name,
    group: def.group,
    channel: def.channel,
    trigger: def.trigger,
    live: def.live,
    required: Boolean(def.required),
    editsLive: def.editsLive !== false,
    variables: def.variables,
    enabled: def.required ? true : saved?.enabled !== false,
    edited: Boolean(saved && (Object.keys(saved.values ?? {}).length || saved.enabled === false || saved.campaignName || saved.recipient || saved.params?.length)),
    updatedAt: saved?.updatedAt ?? null,
    updatedBy: saved?.updatedBy ?? null,
  };
  if (def.channel === "email") {
    return {
      ...base,
      layout: def.layout,
      fields: editableFields(def).map((f) => ({ ...f, rich: !isPlainField(f) })),
      values: (() => {
        const copy = mergeCopy(def, saved);
        return Object.fromEntries(editableFields(def).map((f) => [f.key, copy[f.key]]));
      })(),
      audience: def.audience ?? null,
      custom: Boolean(def.custom),
      servicePath: def.servicePath ?? null,
      serviceLabel: def.servicePath ? serviceLabel(def.servicePath) : null,
      kind: def.kind ?? null,
      // the details card of a sample registration, built as the email builds it (labels of `labelKey` rows are editable)
      sampleTable: def.layout === "visitor" ? sampleTable(def.kind ?? "service", def.servicePath ? serviceLabel(def.servicePath) || undefined : undefined) : null,
    };
  }
  const wa = whatsappOf(def, saved);
  return {
    ...base,
    campaignName: wa.campaignName,
    campaignEnv: def.campaignEnv,
    recipient: wa.recipient,
    recipientEditable: Boolean(def.recipientEnv),
    params: wa.params,
    defaultParams: def.defaultParams,
    // wording kept here (edited in the admin); null: the wording lives only in AiSensy
    body: def.body ? wa.body : null,
    bodyDefault: def.body ?? null,
  };
};

export async function listTemplates() {
  const docs = (await MessageTemplate.find({}).sort({ createdAt: 1 }).lean()) as Record<string, any>[];
  const byKey = new Map(docs.map((d) => [d.key, d]));
  const builtIn = MESSAGE_TEMPLATES.map((def) => describe(def, byKey.get(def.key) ?? null));
  const custom = docs.filter((d) => d.custom).map((d) => describe(customDef(d), d));
  // the service templates right after New Visitor Registration / Registration Received
  return [...builtIn.slice(0, 2), ...custom, ...builtIn.slice(2)];
}

export async function getTemplate(key: string) {
  const def = await resolveDef(key);
  if (!def) return null;
  return describe(def, (await MessageTemplate.findOne({ key }).lean()) as Record<string, any> | null);
}

export class TemplateInputError extends Error {}

const EMAIL_RE = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/;

/** Saves an admin's edit; unknown fields and variables are refused so a typo can never reach a candidate */
export async function updateTemplate(key: string, input: Record<string, any>, adminName: string) {
  const def = await resolveDef(key);
  if (!def) return null;
  const known = new Set(def.variables.map((x) => x.name));
  const update: Record<string, any> = { updatedBy: adminName };
  if (typeof input.enabled === "boolean") {
    if (def.required && !input.enabled) throw new TemplateInputError(`${def.name} cannot be switched off: the feature that sends it does not work without it`);
    update.enabled = input.enabled;
  }
  if (def.channel === "email" && def.custom && input.name !== undefined) {
    const name = String(input.name).trim();
    if (name.length < 3 || name.length > 80) throw new TemplateInputError("The template name must be 3 to 80 characters");
    update.name = name;
  }

  if (def.channel === "email") {
    if (input.values !== undefined) {
      if (!input.values || typeof input.values !== "object") throw new TemplateInputError("values must be an object");
      // fields not sent keep their saved edit
      const current = ((await MessageTemplate.findOne({ key }).lean()) as Record<string, any> | null)?.values ?? {};
      const values: Record<string, string> = { ...current };
      for (const f of editableFields(def)) {
        const raw = input.values[f.key];
        if (raw === undefined) continue;
        delete values[f.key];
        if (typeof raw !== "string") throw new TemplateInputError(`${f.label} must be text`);
        let value = raw.replace(/\r\n/g, "\n");
        if (isPlainField(f)) {
          if (isRich(value)) throw new TemplateInputError(`${f.label} cannot be formatted`);
          if (value.length > (f.max ?? 300)) throw new TemplateInputError(`${f.label} can be at most ${f.max} characters`);
        } else {
          if (value.length > 8000) throw new TemplateInputError(`${f.label} is too long`);
          // only bold, italic, underline, colour, line breaks, lists and links are kept
          if (isRich(value)) value = sanitizeRich(value, def.layout === "simple" ? "blank" : "break");
        }
        if (f.type === "image" && value.trim() && !/^https:\/\/\S+$/i.test(value.trim())) throw new TemplateInputError(`${f.label}: use an https:// picture link (or upload one)`);
        const badLabel = labelProblem(f, value);
        if (badLabel) throw new TemplateInputError(badLabel);
        if (f.type === "emails" && value.trim()) {
          const bad = value.split(/[,;]/).map((e) => e.trim()).filter((e) => e && !EMAIL_RE.test(e));
          if (bad.length) throw new TemplateInputError(`${f.label}: not a valid email address: ${bad.join(", ")}`);
        }
        const unknown = variablesIn(value).filter((name) => !known.has(name));
        if (unknown.length) throw new TemplateInputError(`${f.label} uses unknown variable(s): ${unknown.map((n) => `{{${n}}}`).join(", ")}`);
        // the default is kept as "no edit", so later wording updates in code still reach unedited fields
        if (value.trim() && value !== f.default) values[f.key] = value;
      }
      const extra = Object.keys(input.values).filter((k) => !editableFields(def).some((f) => f.key === k));
      if (extra.length) throw new TemplateInputError(`Unknown field(s): ${extra.join(", ")}`);
      update.values = values;
    }
  } else {
    if (input.campaignName !== undefined) {
      const name = String(input.campaignName).trim();
      if (name.length > 120) throw new TemplateInputError("Campaign name can be at most 120 characters");
      update.campaignName = name;
    }
    if (input.recipient !== undefined) {
      if (!def.recipientEnv) throw new TemplateInputError("This message is sent to the visitor; it has no fixed recipient");
      const recipient = String(input.recipient).trim();
      const digits = recipient.replace(/\D/g, "");
      if (recipient && (digits.length < 10 || digits.length > 13)) throw new TemplateInputError("Enter a valid WhatsApp number (10 digits, with the country code if outside India)");
      update.recipient = recipient;
    }
    if (input.body !== undefined) {
      const body = String(input.body).replace(/\r\n/g, "\n");
      const problem = whatsappBodyProblem(def, body);
      if (problem) throw new TemplateInputError(problem);
      // the default is kept as "no edit"; an emptied message goes back to the default
      update.values = body.trim() && body !== def.body ? { body } : {};
    }
    // a wording kept here decides its own values; the order is only chosen for the others
    if (input.params !== undefined && !def.body) {
      if (!Array.isArray(input.params) || input.params.length > 10) throw new TemplateInputError("params must be a list of up to 10 variables");
      const params = input.params.map((p: unknown) => String(p).trim());
      const unknown = params.filter((p: string) => !known.has(p));
      if (unknown.length) throw new TemplateInputError(`Unknown variable(s): ${unknown.join(", ")}`);
      update.params = params;
    }
  }

  await MessageTemplate.updateOne({ key }, { $set: update, $setOnInsert: { key } }, { upsert: true });
  clearCache();
  return getTemplate(key);
}

/** Back to the default wording: a built-in template's saved edit is removed; a created template keeps its name and service */
export async function resetTemplate(key: string) {
  const def = await resolveDef(key);
  if (!def) return null;
  if (def.channel === "email" && def.custom) await MessageTemplate.updateOne({ key }, { $set: { values: {} } });
  else await MessageTemplate.deleteOne({ key });
  clearCache();
  return getTemplate(key);
}

/** A new registration email template (admin: Add New Template), for one service and one audience */
export async function createTemplate(input: Record<string, any>, adminName: string) {
  const name = String(input.name ?? "").trim();
  const audience = input.audience === "visitor" ? "visitor" : input.audience === "team" ? "team" : null;
  const servicePath = String(input.servicePath ?? "").trim();
  if (name.length < 3 || name.length > 80) throw new TemplateInputError("The template name must be 3 to 80 characters");
  if (!audience) throw new TemplateInputError("Choose who receives it: the team or the visitor");
  if (!registrationServices().some((s) => s.path === servicePath)) throw new TemplateInputError("Choose the service this template is for");
  const taken = await MessageTemplate.exists({ custom: true, audience, servicePath });
  if (taken) throw new TemplateInputError(`${serviceLabel(servicePath)} already has its own ${audience === "team" ? "team" : "visitor"} template; edit that one instead`);

  // starts from the default registration email's current wording (with the admin's edits)
  const from = await getEmailTemplate(audience === "team" ? REGISTRATION_TEAM : REGISTRATION_VISITOR);
  const defaults = fieldDefaults(visitorEmailFields("service", audience));
  const values = Object.fromEntries(Object.entries(from.copy).filter(([k, v]) => v !== defaults[k]));

  const key = `custom.registration-${audience}-${crypto.randomBytes(4).toString("hex")}`;
  await MessageTemplate.create({ key, custom: true, name, audience, servicePath, values, enabled: true, updatedBy: adminName });
  clearCache();
  return getTemplate(key);
}

/** Deletes a template created in the admin (built-in templates cannot be deleted) */
export async function deleteTemplate(key: string) {
  const def = await resolveDef(key);
  if (!def) return false;
  if (!(def.channel === "email" && def.custom)) throw new TemplateInputError("Only templates created in the admin can be deleted");
  await MessageTemplate.deleteOne({ key });
  clearCache();
  return true;
}

/** Sample values of a template's variables, for previews and test messages */
export const sampleVars = (def: TemplateDef) => Object.fromEntries(def.variables.map((x) => [x.name, x.sample]));

export { resolveDef };
