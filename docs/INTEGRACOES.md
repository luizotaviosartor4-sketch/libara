# Integrações externas

Regra geral: **nada é simulado.** Cada integração só funciona depois que as credenciais forem
configuradas. Enquanto isso, o painel (Configurações → Integrações) mostra "Não configurada" e lista as
variáveis que faltam.

| Integração | Fase | Variáveis | Sem configuração |
|---|---|---|---|
| Supabase | 1 ✔ | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | O site mostra `/configuracao-pendente` |
| Cobrança automática (PIX, cartão, boleto) | 6 | `PAYMENT_PROVIDER`, `PAYMENT_API_KEY`, `PAYMENT_WEBHOOK_SECRET` | As parcelas são registradas no pedido e a baixa é manual, feita pelo financeiro |
| Transferência bancária | 6 | `BANK_TRANSFER_INFO` | Opção oculta no checkout |
| E-mail transacional | 6 | `EMAIL_PROVIDER` + `RESEND_API_KEY` ou `SMTP_*`, `EMAIL_FROM` | As notificações ficam só no sistema; a fila marca os itens como `skipped` |
| WhatsApp Business (Meta Cloud API) | 6 | `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN` | Idem |
| Claude (Anthropic) | 5 | `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | O assistente de IA mostra "Falta ligar a IA" |
| Google Maps (Places API New) | 6 | `GOOGLE_MAPS_API_KEY` | A tela Prospectar mostra "Falta ligar o Google Maps" |
| Frete | 6 | a definir (tabela própria ou API como Melhor Envio) | O valor do frete é digitado na proposta |
| CEP (ViaCEP) | 1 ✔ | — (serviço público) | Endereço digitado manualmente |

## Cobrança automática: como vai funcionar (ainda não existe)

- A interface `PaymentProvider` define `createCharge(order, method)`, `getCharge(id)` e
  `parseWebhook(request)`. Haverá uma implementação para cada gateway (Mercado Pago, Pagar.me ou Asaas).
- O webhook `/api/webhooks/payments` valida a assinatura com `PAYMENT_WEBHOOK_SECRET`, registra o
  evento em `payment_webhook_events` (o que impede processamento duplicado) e só então dá
  baixa na parcela.
- Escolha do gateway: me informe qual a LIBARA vai usar. Os três atendem PIX, boleto e cartão no Brasil.

## Prospecção pelo Google Maps

1. No Google Cloud, crie um projeto com faturamento e ative **Places API (New)**.
2. Crie uma chave de API e restrinja-a a essa API. Defina também uma cota diária e um alerta de orçamento.
3. Coloque a chave na Vercel como `GOOGLE_MAPS_API_KEY` (nunca com `NEXT_PUBLIC_`) e publique de novo.

Cada pesquisa é uma consulta (Text Search, com telefone e site) e traz até 20 lojas.

**Regras de uso:** a busca usa só a API oficial, sem copiar páginas do Google. Os termos do Google limitam guardar dados do Maps
(em geral, só o identificador do lugar pode ser guardado sem prazo). Antes de aprovar um lead, confirme nome, telefone e endereço
numa fonte da própria loja, e confira os termos vigentes antes de usar em volume.
