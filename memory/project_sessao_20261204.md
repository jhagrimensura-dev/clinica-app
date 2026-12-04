---
name: project-sessao-20261204
description: Sessão 2026-12-04 (Windows) — Painel Orgânico de volta, rotina de stories e seguidores, quadro DRE na Gestão de Tráfego, funções Vercel unificadas
metadata:
  type: project
---

- Painel Orgânico voltou em Análises Instagram (tinha saído no commit 5891f45).
- Stories: tabela `instagram_stories` (SQL rodado no Supabase em 2026-12-04), seção Stories (picos por horário/dia) em Análises Instagram, cron a cada 1h (era 4h no Hobby).
- Seguidores: cron diário 11 UTC (8h BRT). Guarda novos seguidores por dia em `configuracoes.instagram_novos_seguidores_diario` e soma o mês → `instagram_organico_ANO_MES.novos_seguidores` (só salva se tiver o dia 01; API dá só 30 dias). Nov/2026 incompleto (1.080 de 5–30/11) — usuário digita 1237 à mão.
- Rotinas IG numa função só: `api/instagram-sync?tipo=seguidores|stories` (handlers em `api/_seguidores.js`, `api/_stories.js`).
- Quadro "Métricas de Eficiência e Conversão + Resumo Financeiro" (cópia do DRE da Lumynos, gestor de tráfego) em Gestão de Tráfego — `src/components/DRETrafego.jsx`; overrides manuais em `configuracoes.dre_trafego_ANO_MES`.
- Token IG reconectado pelo usuário em 2026-12-04 (o anterior expirou em 09/07/2026). Ele colou o token no chat — sugerido trocar depois.

**Why:** Vercel virou Pro em 2026-12-04 (antes Hobby, limite 12 funções) — crons de hora em hora liberados; stories rodam a cada 1h. Usuário NÃO quer remover as funções zapi-*.
**How to apply:** não precisa mais juntar funções em api/. Ao fazer deploy com o WIP do Time de IA não commitado, stash dele antes (`git stash push -u -- <arquivos>`).

- Histórico de stories: 376 stories de 04/11–03/12 importados do CSV do Business Suite (Insights → Exportar dados → Instagram → Stories), via SQL Editor. Horários do CSV vêm em horário do Pacífico (PST = UTC−8). Tabela com 380 stories em 2026-12-04. Usuário quer os stories guardados para sempre (não apagar).

- **Assistente IA** (menu lateral, só admin; `src/pages/assistenteIA.jsx` + `api/assistente.js`): chat com Claude Opus 5.5 via SDK `@anthropic-ai/sdk` (tool use manual, fallbacks "default"), só leitura. Ferramentas: buscar_stories, ver_imagens_stories (imagens do Storage em base64), seguidores_instagram, leads_planilha, vendas, anuncios_meta. Conversa fica no localStorage. Backend confere JWT e bloqueia `funcao = Funcionário`.
- Stories agora guardam imagem (foto ou capa do vídeo) no bucket privado `stories` do Supabase Storage (`imagem_path`), a partir de 04/12/2026. Colunas `legenda` e `imagem_path` adicionadas (supabase/instagram_stories_v2.sql). 181 dos 376 stories antigos ganharam legenda do CSV; antigos não têm imagem.
