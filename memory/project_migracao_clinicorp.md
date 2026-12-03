---
name: project-migracao-clinicorp
description: "Migração Clinicorp → clinica-app concluída em 2026-12-03 (2103 pacientes + orçamentos, financeiro, agendamentos)"
metadata:
  node_type: memory
  type: project
  originSessionId: 068c7b61-4765-4855-84fa-b5eb43542f0f
  modified: 2026-12-03T16:02:43.609Z
---

Em 2026-12-03 todos os 2103 pacientes do Clinicorp foram migrados com histórico: 3852 orçamentos, 3517 pagamentos e 10496 agendamentos. Ficaram nas tabelas `paciente_orcamentos`, `paciente_financeiro` e `paciente_agendamentos`, e `pacientes` ganhou as colunas clinicorp_id, prontuario, cpf, email, endereço etc. A ficha do paciente (modal em Pacientes) ganhou abas para esses dados.

**Why:** a clínica está saindo do Clinicorp, e o sistema não exporta histórico. Controle de Sessões, Fotos e Documentos ficaram de fora a pedido do usuário.

**How to apply:**
- O método foi um interceptor de XHR na aba logada do Clinicorp: abria cada paciente pela UI e gravava as respostas da API (`patient/get`, `list_estimates`, `list_payments`, `gc-api/appointments`). Os lotes JSON foram importados com `scripts/import-clinicorp.mjs`, que é idempotente (upsert pelo id).
- Não chamar a API do Clinicorp direto: ela responde 401, porque o token é interno.
- Recarregar a página do Clinicorp desloga o usuário.
- Lotes grandes em memória travaram a aba. Usar lotes de 100 e revogar as blob URLs.
- 242 pacientes que só existiam no nosso sistema continuam sem clinicorp_id. Isso é normal.
