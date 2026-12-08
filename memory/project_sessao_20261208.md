---
name: project-sessao-20261208
description: "Sessão 2026-12-08 — fix inbox erro 'export default' (Z-API offline), diagnóstico histórico de conversas WhatsApp"
metadata:
  type: project
---

**Feito em 2026-12-08**

## Fix inbox WhatsApp — erro "export default async function handler"

**Causa:** `Promise.all` em `fetchConversas` incluía a chamada Z-API sem `.catch()`. Quando o Z-API fica offline, a promise rejeitava e jogava fora também o histórico do Supabase.

**Fix aplicado em `src/pages/InboxWhatsApp.jsx` (linha ~826):** wrapper `.catch(e => ({ _erro: e.message }))` no zapiFetch. Agora o inbox sempre carrega do Supabase mesmo com Z-API offline. Se Z-API cair, mostra banner "WhatsApp offline: ..." mas as mensagens continuam visíveis.

**Commit:** `0530d35` — "fix: inbox carrega histórico do Supabase mesmo quando Z-API está offline"

**Rota do inbox:** é SPA com hash routing — `draamandaliima.com.br/#/inbox` (não `/inbox`).

---

## Diagnóstico: por que a Fernanda não vê suas mensagens enviadas no Leads Novos

**Situação:**
- Recorrente: 47% das mensagens são `de_mim=true` (enviadas da Fernanda) → aparece corretamente
- Leads Novos: 38% de_mim=true → 229 contacts têm mensagens recebidas SEM enviadas salvas
- Total no banco: 28.041 mensagens, 12.472 `de_mim=true`

**Causa raiz:** contatos com `@lid` (hash do WhatsApp novo) em vez de telefone real. Quando a Fernanda manda primeiro para um contato @lid, o webhook tenta resolver o telefone real via histórico de mensagens recebidas. Se não achou nenhuma (porque a Fernanda foi a primeira a mandar), o webhook **descarta** a mensagem (line 146 de webhook-whatsapp.js).

**Para os 120 contacts que funcionam:** o lead respondeu antes ou o @lid foi resolvido via chatName.

**PENDENTE:** corrigir o fallback no webhook para usar o mapa de contatos `whatsapp_contacts_leads-novos` (que tem os @lid → nome mapeados no Supabase > configuracoes). Assim mesmo sem mensagem prévia do lead, a Fernanda consegue salvar as enviadas com o telefone correto.

**Why:** o usuário quer ver o histórico completo da conversa no inbox dos Leads Novos, igual ao Recorrente.
**How to apply:** ao resolver o bug do @lid, consultar a tabela configuracoes onde chave = `whatsapp_contacts_leads-novos` para mapear @lid → nome, e depois buscar o telefone real pelo nome em mensagens anteriores.

---

## Luminos CRM — contexto

O gestor de tráfego usa o Luminos para ver os leads chegando. A Fernanda tem que duplicar o trabalho (Luminos + nosso sistema). O usuário quer centralizar no nosso sistema. Próximo passo: dar acesso ao gestor de tráfego ao nosso sistema para ele abandonar o Luminos.

Luminos tem: Chat (WhatsApp integrado), Funil de Clientes (Kanban), Campanhas, Agenda, Orçamentos, Pacientes. A Fernanda usa principalmente o Chat + Funil. No nosso sistema, o equivalente é Inbox + Leads Novos.

---

## Instâncias Z-API

| Nome | instanceId | token |
|------|-----------|-------|
| Leads Novos | 3F5713DCC3678182D606A2A9D1155ED1 | 66E447BF63D3F5EE14867C1E |
| Recorrente | 3F4668F0862E81E85DC762320ED209A4 | 90EFB98C1B2907C6803196E5 |

clientToken (ambas): F59f1ce20c11d4d459897d2ebe4898667S

Z-API webhook para mensagens enviadas: `PUT /instances/{id}/token/{t}/update-webhook-delivery` retorna `{"value":true}` mas pode ser só delivery receipt, não o payload da mensagem em si. Testar se está chegando.
