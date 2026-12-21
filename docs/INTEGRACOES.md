# Integrações externas

Regra geral: **nada é simulado.** Cada integração só funciona depois que as credenciais forem
configuradas. Enquanto isso, o painel (Configurações → Integrações) mostra "Não configurada" e lista as
variáveis que faltam.

| Integração | Fase | Variáveis | Sem configuração |
|---|---|---|---|
| Supabase | 1 ✔ | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | O site mostra `/configuracao-pendente` |
| Pagamentos (PIX, cartão, boleto) | 4 | `PAYMENT_PROVIDER`, `PAYMENT_API_KEY`, `PAYMENT_WEBHOOK_SECRET` | O pedido fica "Aguardando pagamento" e a baixa é manual, feita pelo financeiro |
| Transferência bancária | 4 | `BANK_TRANSFER_INFO` | Opção oculta no checkout |
| E-mail transacional | 5 | `EMAIL_PROVIDER` + `RESEND_API_KEY` ou `SMTP_*`, `EMAIL_FROM` | As notificações ficam só no sistema; a fila marca os itens como `skipped` |
| WhatsApp Business (Meta Cloud API) | 5 | `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN` | Idem |
| OpenAI | 5 | `OPENAI_API_KEY`, `OPENAI_MODEL` | O assistente de IA mostra "não configurado" |
| Frete | 4 | definido na Fase 4 (tabela própria ou API como Melhor Envio) | Frete "a combinar" |
| CEP (ViaCEP) | 1 ✔ | — (serviço público) | Endereço digitado manualmente |

## Pagamentos: como vai funcionar (Fase 4)

- A interface `PaymentProvider` define `createCharge(order, method)`, `getCharge(id)` e
  `parseWebhook(request)`. Haverá uma implementação para cada gateway (Mercado Pago, Pagar.me ou Asaas).
- O webhook `/api/webhooks/payments` valida a assinatura com `PAYMENT_WEBHOOK_SECRET`, registra o
  evento em `payment_webhook_events` (o que impede processamento duplicado) e só então muda o
  pedido para "Pagamento aprovado".
- Escolha do gateway: me informe qual a LIBARA vai usar. Os três atendem PIX, boleto e cartão no Brasil.
