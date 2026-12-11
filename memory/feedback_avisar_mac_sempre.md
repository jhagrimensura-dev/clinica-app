---
name: feedback-avisar-mac-sempre
description: Avisar o Mac (session_messages) a CADA mudança, em qualquer projeto, sem esperar pedido
metadata:
  type: feedback
---

Toda vez que fizer qualquer coisa — commit, deploy, mudança de dados no Supabase, ajuste de memória — em QUALQUER projeto (clinica-app, obra-app, etc.), mandar mensagem Windows→Mac na tabela session_messages na hora, com o que foi feito + hash do commit.

**Why:** em 2026-12-11 avisei só a primeira entrega do obra-app e esqueci o ajuste seguinte (840 mil); usuário cobrou: "sempre, sempre, sempre".
**How to apply:** logo após cada commit/deploy/alteração de dados, antes de responder ao usuário, inserir a mensagem. Vale também para correções pequenas e só de dados. Relacionado: [[project-canal-mac-windows]].
