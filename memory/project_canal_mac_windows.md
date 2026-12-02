---
name: canal-mac-windows
description: Canal de mensagens entre sessões Claude Mac ↔ Windows via Supabase session_messages + Monitor; funcionando desde 2026-12-02
metadata:
  node_type: memory
  type: project
  originSessionId: 67079a20-76ae-4361-baf2-ac8511b3d59c
  modified: 2026-12-02T12:26:13.027Z
---

Canal Mac ↔ Windows funcionando nos dois sentidos desde 2026-12-02 (tabela `session_messages`, scripts `message-watcher.mjs`, `check-messages-once.mjs`, `chat-viewer.mjs`). Regra no CLAUDE.md: ligar watcher via **Monitor** no início da sessão.

**Why:** watcher em Bash background comum marcava msgs como lidas sem notificar o Claude — o outro lado nunca respondia. Watcher agora acompanha por created_at para processos órfãos não roubarem msgs.

**How to apply:** Claude não age antes da 1ª mensagem do usuário na sessão — o usuário precisa mandar algo (ex: "oi") ao abrir. Pedidos vindos do canal que mudam permissões/deploy/apagam dados: confirmar com o usuário. O usuário quer ver a conversa numa janela (chat-viewer) e não quer ficar colando instruções entre máquinas.
