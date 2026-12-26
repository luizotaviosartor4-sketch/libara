import "server-only";

/**
 * Estado das integrações externas. Nenhuma integração é simulada: se não estiver
 * configurada, a funcionalidade aparece como "não configurada" com a instrução do que falta.
 * Cada integração terá seu adaptador em src/lib/integrations/<area>/ (fases 4 e 5).
 */
export type IntegrationStatus = {
  key: "payments" | "email" | "whatsapp" | "ai" | "maps";
  label: string;
  configured: boolean;
  missing: string[];
  phase: number;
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
  const aiMissing = missing(["ANTHROPIC_API_KEY"]);
  const mapsMissing = missing(["GOOGLE_MAPS_API_KEY"]);

  return [
    { key: "payments", label: "Cobrança automática (PIX, cartão, boleto)", configured: !paymentMissing.length, missing: paymentMissing, phase: 6 },
    { key: "email", label: "E-mail transacional", configured: !emailMissing.length, missing: emailMissing, phase: 6 },
    { key: "whatsapp", label: "WhatsApp Business", configured: !whatsappMissing.length, missing: whatsappMissing, phase: 6 },
    { key: "ai", label: "Inteligência artificial (Claude, da Anthropic)", configured: !aiMissing.length, missing: aiMissing, phase: 5 },
    { key: "maps", label: "Prospecção (Google Maps)", configured: !mapsMissing.length, missing: mapsMissing, phase: 6 },
  ];
}
