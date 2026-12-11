---
name: sessao-20261211
description: 2026-12-11 — obra-app Obra Completa no ar (840 mil Caixa), regra avisar Mac sempre, guia COMO-MEXER p/ Mac, PC Windows otimizado
metadata:
  type: project
---

- **obra-app:** Obra Completa (Resumo/Gastos/Financiamento) no ar; tabelas criadas pelo SQL Editor via Chrome; planilha importada. Financiado Caixa = 840 mil (obra_config). Detalhes em memoria-projetos/obra-app/obra-completa.md.
- **Avisar o Mac sempre** a cada mudança: [[feedback-avisar-mac-sempre]].
- **Mac dizia "não posso mexer"** → criado memoria-projetos/COMO-MEXER.md (claude --chrome, SQL Editor, env pull, deploy) e mensagem enviada ao Mac.
- **PC Windows lento:** i5-13400F, 16 GB, SSD ok. Causas: ligado há 1 mês sem reiniciar, Windows Update pendente (TiWorker), Chrome+VS Code ~3 GB cada. Removidos da inicialização (HKCU Run): Edge AutoLaunch e Adobe Acrobat Synchronizer; backup em Documents\backup-inicializacao.reg. Recomendado reiniciar e desligar "Aumento de inicialização" no Edge.
- Lição: na sessão anterior o pedido se perdeu ao reiniciar — quando o usuário disser "faz o que eu pedi", ler a transcrição anterior em ~/.claude/projects/C--Users-User-clinica-app/*.jsonl antes de perguntar.
