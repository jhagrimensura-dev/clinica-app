---
name: sessao-20261207
description: 2026-12-07 — funcionárias sem ver dados por user_metadata.clinica_id errado (corrigido via service key)
metadata:
  node_type: memory
  type: project
  originSessionId: 345a5d76-4936-4117-a76d-3dd4a0c4c7e3
  modified: 2026-12-07T13:41:12.874Z
---

**Problema:** funcionárias (consultorio, marketing, atendimento @draamandalima) não viam dados (ex.: Planilha Recorrentes). Não era permissão.

**Causa:** user_metadata.clinica_id delas = `85566d10-db9c-4958-baaa-1cd50fe666af` (ID inexistente, parecido com o user id da draamandabiomed). Desde o commit 804c9cb (04/12) o AuthContext usa `user_metadata.clinica_id` antes de consultar `clinica_master` → buscavam clínica vazia.

**Fix:** setado `clinica_id = 0154f340-c20f-402d-9dbf-db1b3099dc7a` (admin_id do clinica_master) nas 3 via `auth.admin.updateUserById` com SUPABASE_SERVICE_KEY. Nenhum dado gravado com ID errado. Sem commit/deploy. **Confirmado funcionando** após Adriele (consultoriodraamandalima) sair e entrar — só recarregar/refresh do token NÃO basta, porque o useEffect do clinicaId no AuthContext depende só de session.user.id.

**Why:** user_metadata.clinica_id agora tem prioridade — qualquer valor errado ali zera os dados do usuário.
**How to apply:** se algum usuário "não vê nada", primeiro listar usuários (auth.admin.listUsers) e checar user_metadata.clinica_id. Ao criar funcionária nova, garantir clinica_id = 0154f340-... Relacionado: [[sessao-20261204]].
