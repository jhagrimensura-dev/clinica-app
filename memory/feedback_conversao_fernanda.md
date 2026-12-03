---
name: feedback-conversao-fernanda
description: Bônus de conversão da Fernanda usa a taxa do Dashboard (Novos+Indicação % + Follow %), não uma taxa única
metadata:
  type: feedback
---

A taxa do bônus de conversão da Fernanda (Colaboradoras) é a mesma do card "Conversão Novos + Follow + Indicação" do Dashboard: a **soma** da taxa de Novos+Indicação com a taxa de Follow. Exemplo: em nov/2026, 15,5% + 6,3% = 21,8%, faixa de 20%. As duas telas calculam por `src/lib/conversaoComercial.js`.

**Why:** o usuário quer premiar a conversão de follow e indicação, que é mais difícil. Por isso preferiu a soma, mesmo sabendo que uma taxa única daria 17,1% (decidido em 2026-12-03).

**How to apply:** não "corrigir" a soma para uma taxa única. Qualquer mudança na fórmula vale para o Dashboard e para o bônus ao mesmo tempo. Ver [[project-sessao-20261013-15]].

**Bônus semanal da Fernanda (decidido em 2026-12-03, opção C).** As semanas e os dias de atendimento vêm da página Metas do mês selecionado (tabela `clinica_metas`). A meta de cada semana é Aceitável 45k / Ideal 50k / Super 55k para uma semana de 5 dias, proporcional aos dias da semana (meta × dias ÷ 5). O bônus mensal usa as metas da página Metas (Ideal → Aceitável, Meta → Ideal, Super → Super Meta).
