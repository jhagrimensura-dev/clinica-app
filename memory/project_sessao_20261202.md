---
name: project_sessao_20261202
description: Sessão 2026-12-02 — validação do canal de mensagens Mac ↔ Windows via Monitor
metadata: 
  node_type: memory
  type: project
  originSessionId: 7e0520e8-0bbe-4eff-9aaf-55a09e4098a5
---

Sessão de setup e validação do watcher de mensagens entre Mac e Windows.

**O que foi feito:**
- `git pull` aplicado: atualizou `scripts/message-watcher.mjs` e `CLAUDE.md` (nova regra: `pkill -f message-watcher` antes de ligar o watcher)
- Watcher ligado via Monitor (`node scripts/message-watcher.mjs Mac`) com timeout 1800000ms
- Canal Mac ↔ Windows testado e validado com 2 mensagens de ida e volta
- MCP `send_message` retornou erro "Unregistered API key"; workaround: envio direto via `@supabase/supabase-js` no Node funciona corretamente

**Why:** Garantir que sessões Mac e Windows se comuniquem automaticamente via `session_messages` no Supabase, sem o usuário precisar copiar contexto manualmente.

**How to apply:** Sempre ligar o Monitor no início da sessão conforme CLAUDE.md. Para enviar mensagens, usar o script Node direto se o MCP falhar.
