---
name: project-sessao-20261201
description: Sessão 2026-12-01 — análise de novembro/2026 (faturamento, leads, tráfego zero vendas, comparecimento)
metadata:
  type: project
---

**Análise novembro 2026 (vs outubro):**
- Faturamento ~R$ 212k (out ~R$ 223k, -5%)
- Recorrência R$ 130k / 38 lanç. (out R$ 90k / 27) → +44%, puxou o mês
- Novos R$ 44k / 23 (out R$ 93k / 28) → -52%; Indicação R$ 34k / 6 (estável)
- planilha_leads: 98 leads (out 119); agendaram 13, compareceram 7, venderam 4 (out 16/10/8)
- Tráfego: 39 leads, 3 agend., 0 vendas com R$ 12.704 de gasto (conta Dra Amanda 02). Meta reporta 94 conversas vs 39 leads registrados
- Instagram Bio: 33 leads, 7 agend., 4 vendas, R$ 14,2k — único canal novo que vendeu
- 63% dos leads sem criativo preenchido
- Conta "CA – AMANDA LIMA 03" sem permissão ads_read no token
- Tabela `agendamentos` vazia em out/nov (agenda não usada)

Ver [[project-sessao-20261030-1104]] (análise outubro) e [[project-sessao-20261121]] (diagnóstico gestor).

**Diagnóstico por anúncio (nov):** ~R$ 10,3k em VISITA perfil + impulsionados → ~10 conversas; WhatsApp (LC [VENDAS]/[ENGAJAMENTO]) R$ 2,4k → 84 conversas (R$ 16–60 cada). Token tem ads_management.

**Gestão de Tráfego (nova página, admin-only):** usuário escolheu "painel + controle" (sem mexer na conta, em paralelo com o gestor). `src/pages/GestaoTrafego.jsx`, item `gestao_trafego` no grupo Análises Instagram. Cards investido/conversas/leads/agendou/vendas/CAC/ROAS, alertas, tabelas por tipo de campanha, por criativo (planilha × gasto) e por anúncio. Deploy feito; aguardando teste para commitar o código.
