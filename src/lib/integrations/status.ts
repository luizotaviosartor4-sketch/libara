import "server-only";

/**
 * Estado das integrações externas. Nenhuma integração é simulada: se não estiver
 * configurada, a funcionalidade aparece como "não configurada" com a instrução do que falta.
 * Cada integração terá seu adaptador em src/lib/integrations/<area>/ (etapas 3, 6 e 7).
 */
export type IntegrationStatus = {
  key: "payments" | "email" | "whatsapp" | "claude" | "openai";
  label: string;
  configured: boolean;
  missing: string[];
  stage: number;
};

function missing(vars: string[]): string[] {
  return vars.filter((v) => !process.env[v]);
}

export function getIntegrationStatus(): IntegrationStatus[] {
  const paymentMissing = missing(["PAYMENT_PROVIDER", "PAYMENT_API_KEY", "PAYMENT_WEBHOOK_SECRET"]);
  const emailProvider = process.env.EMAIL_PROVIDER;
  const emailMissing =
    emailProvider === "resend"
      ? missing(["RESEND_API_KEY", "EMAIL_FROM"])
      : emailProvider === "smtp"
        ? missing(["SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD", "EMAIL_FROM"])
        : ["EMAIL_PROVIDER"];
  const whatsappMissing = missing(["WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_ACCESS_TOKEN"]);
  const claudeMissing = missing(["ANTHROPIC_API_KEY", "ANTHROPIC_MODEL"]);
  const openaiMissing = missing(["OPENAI_API_KEY"]);

  return [
    { key: "payments", label: "Pagamentos (PIX, cartão, boleto)", configured: !paymentMissing.length, missing: paymentMissing, stage: 3 },
    { key: "email", label: "E-mail transacional", configured: !emailMissing.length, missing: emailMissing, stage: 6 },
    { key: "whatsapp", label: "WhatsApp Business", configured: !whatsappMissing.length, missing: whatsappMissing, stage: 6 },
    { key: "claude", label: "Assistente comercial do CRM (Claude, da Anthropic)", configured: !claudeMissing.length, missing: claudeMissing, stage: 1 },
    { key: "openai", label: "Inteligência artificial (OpenAI)", configured: !openaiMissing.length, missing: openaiMissing, stage: 7 },
  ];
}
