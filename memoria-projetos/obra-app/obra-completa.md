# obra-app — Obra Completa (2026-12-11)

- Site: obra-app-chi.vercel.app. Supabase: mesmo projeto da clínica (cojduxlqjwskfqqfximo).
- Chave no topo: **Cartões** (Controle Mensal, Lançamentos, Cartões — controle de cartões até a obra acabar em fev/2027) | **Obra Completa** (Resumo, Gastos, Financiamento). Usuário quer as duas áreas SEPARADAS.
- Tabelas: obra_gastos, obra_liberacoes, obra_parcelas_casa, obra_config (SQL em scripts/obra-completa.sql; seed em scripts/seed-obra-completa.mjs). Total importado R$ 1.521.324,96 (259 lançamentos).
- Boletos no Controle Mensal: uma linha por boleto com dia de vencimento. Cheque fica numa linha só (só 1 pessoa).
- Criar tabela: a service key não cria tabela → rodar SQL pelo SQL Editor do Supabase no Chrome (monaco setValue + Run).
- Commit ac97499. Próximo: usuário vai começar a lançar e ver se dá tudo certo.
- Financiamento Caixa: contrato total R$ 840.000 em obra_config.total_financiamento (commit 1da7248). Liberado 747.600 (etapas 1,3–13; etapa 2 não existe na planilha), falta 92.400 — confirmado pelo usuário.
