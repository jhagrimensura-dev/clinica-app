---
name: project-sessao-20261204
description: Sessão 2026-12-04 (Windows) — Painel Orgânico de volta, rotina de stories e seguidores, quadro DRE na Gestão de Tráfego, funções Vercel unificadas
metadata:
  type: project
---

- Painel Orgânico voltou em Análises Instagram (tinha saído no commit 5891f45).
- Stories: tabela `instagram_stories` (SQL rodado no Supabase em 2026-12-04), seção Stories (picos por horário/dia) em Análises Instagram, cron a cada 4h.
- Seguidores: cron diário 11 UTC (8h BRT). Guarda novos seguidores por dia em `configuracoes.instagram_novos_seguidores_diario` e soma o mês → `instagram_organico_ANO_MES.novos_seguidores` (só salva se tiver o dia 01; API dá só 30 dias). Nov/2026 incompleto (1.080 de 5–30/11) — usuário digita 1237 à mão.
- Rotinas IG numa função só: `api/instagram-sync?tipo=seguidores|stories` (handlers em `api/_seguidores.js`, `api/_stories.js`).
- Quadro "Métricas de Eficiência e Conversão + Resumo Financeiro" (cópia do DRE da Lumynos, gestor de tráfego) em Gestão de Tráfego — `src/components/DRETrafego.jsx`; overrides manuais em `configuracoes.dre_trafego_ANO_MES`.
- Token IG reconectado pelo usuário em 2026-12-04 (o anterior expirou em 09/07/2026). Ele colou o token no chat — sugerido trocar depois.

**Why:** Vercel é Hobby (limite 12 funções). Com `api/time-trafego.js` (WIP Time de IA, ainda sem commit) fica exatamente 12. Usuário NÃO quer remover as funções zapi-*; avaliando Vercel Pro (US$ 20/mês).
**How to apply:** nova função em api/ exige juntar handlers (prefixo `_` não conta) ou plano Pro. Ao fazer deploy com o WIP do Time de IA não commitado, stash dele antes (`git stash push -u -- <arquivos>`).
