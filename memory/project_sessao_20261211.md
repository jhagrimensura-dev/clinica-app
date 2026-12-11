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
- **Checagem PC (tarde):** sem vírus (Kaspersky ativo), tudo ok. AnyDesk: atalho removido do Startup comum; serviço AnyDesk segue automático (usuário quis manter).
- **Checagem clínica:** site/deploys/WhatsApp/planilha ok. **Token Instagram expirou 06/12** → stories/seguidores parados; usuário precisa reconectar em Configurações. RESOLVIDO: trocado por token de Usuário do Sistema "PainelClinica" (Business Amanda Lima Silva, app Clínica Amanda, validade Nunca; ativos: Página Amanda Lima + IG dra.amandaliima com Conteúdo+Insights, 3 contas de anúncio). Colado pelo usuário em Análises Instagram → Sincronizar → Reconectar agora. Sync ok (18 stories, 27604 seguidores). Se der erro de token de novo: checar se alguém clicou "Anular tokens" no PainelClinica.
- **db_max_rows = 5000** aplicado no Supabase da clínica (antes 1000).
- **Supabase CLI logado no PC Windows** (login interativo feito pelo usuário numa janela PowerShell própria; `!` não serve, não é TTY). Rodar SQL sem Chrome: `npx supabase db query --remote=cojduxlqjwskfqqfximo --read-only "..."` (xau-journal = iuadvcoecedoelbymsli). Escrita exige `--yes` → confirmar com o usuário antes.
- Chrome extension às vezes presa a outra sessão Claude; conecta após usuário clicar no ícone do Claude no Chrome.
- **Galeria de stories** em Análises Instagram (StoriesInstagram.jsx → Galeria): só stories com imagem salva, agrupados por dia, ordenar por data/alcance/respostas, modal com vídeo/imagem + métricas. Bucket `stories` privado → createSignedUrls (6h); policy "Stories leitura autenticados" (select authenticated). Vídeos agora salvos como `<id>.mp4` (coluna video_path, supabase/instagram_stories_v3.sql). Imagens só existem desde 04/12; vídeos desde 11/12.
- **Destaque do dia na galeria:** contorno verde quando resp+compart+visitas+seguidores >= 2x média do dia (mín. 2). Galeria/tabela com rolagem interna.
- **Contas a Pagar estilo Clinicorp + histórico importado** (5156 contas, 31 recorrentes) — detalhes em [[project-migracao-clinicorp]]. Arquivo-fonte: Downloads/clinicorp-contas-pagar.json.
