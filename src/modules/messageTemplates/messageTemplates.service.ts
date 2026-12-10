import { templateDef, type WhatsAppTemplateDef } from "./messageTemplates.definitions";
import { variablesIn } from "./messageTemplates.render";

/** A WhatsApp template as the sender uses it */
export interface WhatsAppTemplate {
  enabled: boolean;
  campaignName: string;
  recipient: string;
  params: string[];
  body: string;
  /** plain-text wording sent when no AiSensy campaign is set */
  opusBody: string;
}

const whatsappOf = (def: WhatsAppTemplateDef): WhatsAppTemplate => {
  const body = def.body || "";
  return {
    enabled: true,
    campaignName: (process.env[def.campaignEnv] || "").trim(),
    recipient: ((def.recipientEnv ? process.env[def.recipientEnv] : "") || "").trim(),
    params: def.body ? variablesIn(body) : def.defaultParams,
    body,
    opusBody: def.opusBody || body,
  };
};

/** The WhatsApp template for `key` */
export async function getWhatsAppTemplate(key: string): Promise<WhatsAppTemplate> {
  const def = templateDef(key);
  if (!def) throw new Error(`Unknown WhatsApp template "${key}"`);
  return whatsappOf(def);
}
