# Integrações externas

Regra geral: **nada é simulado.** Cada integração só funciona depois que as credenciais forem
configuradas. Enquanto isso, o painel (Visão geral → Integrações) mostra "Não configurada" e lista as
variáveis que faltam.

| Integração | Etapa | Variáveis | Sem configuração |
|---|---|---|---|
| Supabase | 1 ✔ | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | O site mostra `/configuracao-pendente` |
| Pagamentos (PIX, cartão, boleto) | 3 | `PAYMENT_PROVIDER`, `PAYMENT_API_KEY`, `PAYMENT_WEBHOOK_SECRET` | O pedido fica "Aguardando pagamento" e a baixa é manual, feita pelo financeiro |
| Transferência bancária | 3 | `BANK_TRANSFER_INFO` | Opção oculta no checkout |
| E-mail transacional | 6 | `EMAIL_PROVIDER` + `RESEND_API_KEY` ou `SMTP_*`, `EMAIL_FROM` | As notificações ficam só no sistema; a fila marca os itens como `skipped` |
| WhatsApp Business (Meta Cloud API) | 6 | `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN` | Idem |
| Claude (Anthropic) — assistente do CRM | CRM | `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | A tela Assistente IA do CRM mostra "não configurado". Envia à Anthropic só um resumo comercial (sem e-mails, telefones nem documentos) |
| OpenAI | 7 | `OPENAI_API_KEY`, `OPENAI_MODEL` | O assistente de IA mostra "não configurado" |
| Frete | 3 | definido na Etapa 3 (tabela própria ou API como Melhor Envio) | Frete "a combinar" |
| CEP (ViaCEP) | 1 ✔ | — (serviço público) | Endereço digitado manualmente |

## Pagamentos: como vai funcionar (Etapa 3)

- A interface `PaymentProvider` define `createCharge(order, method)`, `getCharge(id)` e
  `parseWebhook(request)`. Haverá uma implementação para cada gateway (Mercado Pago, Pagar.me ou Asaas).
- O webhook `/api/webhooks/payments` valida a assinatura com `PAYMENT_WEBHOOK_SECRET`, registra o
  evento em `payment_webhook_events` (o que impede processamento duplicado) e só então muda o
  pedido para "Pagamento aprovado".
- Escolha do gateway: me informe qual a LIBARA vai usar. Os três atendem PIX, boleto e cartão no Brasil.
