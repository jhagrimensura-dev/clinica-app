---
name: project-migracao-clinicorp
description: "Migração Clinicorp → clinica-app em 2026-12-03 — pacientes, histórico, agenda nova estilo Clinicorp; como reimportar"
metadata:
  node_type: memory
  type: project
  originSessionId: 068c7b61-4765-4855-84fa-b5eb43542f0f
  modified: 2026-12-03T16:49:15.801Z
---

Em 2026-12-03 migramos tudo do Clinicorp pro nosso sistema.

**Pacientes e histórico.** Os 2103 pacientes vieram com 3852 orçamentos, 3517 pagamentos e 10496 agendamentos. Estão nas tabelas `paciente_orcamentos`, `paciente_financeiro` e `paciente_agendamentos`, e a tabela `pacientes` ganhou as colunas clinicorp_id, prontuario, cpf, email e endereço. A ficha do paciente (modal em Pacientes) ganhou as abas Orçamentos, Financeiro e Agendamentos. Controle de Sessões, Fotos e Documentos ficaram de fora a pedido do usuário.

**Agenda.** `src/pages/Agenda.jsx` foi reescrita igual à do Clinicorp:
- visões Mês, Semana e Dia, grade das 7h às 21h em intervalos de 15 minutos;
- bloqueios "FECHADO" em azul;
- cor do card = categoria, bolinha = status, etiqueta = marcador;
- os 8 status do Clinicorp, com popover ao clicar (status editável, WhatsApp, editar, excluir);
- modal com abas Agendamento e Bloqueio.

A tabela `agendamentos` ganhou as colunas tipo, hora_fim, paciente_id, profissional, categoria, categoria_cor, obs, marcadores, origem e clinicorp_id. Foram importados 11835 itens de 2020 a 2027: 9087 consultas e 2748 bloqueios. A página carrega só o período visível. O AgendaContext não busca mais os agendamentos e cuida só dos lembretes.

**Fonte única.** A aba Agendamentos da ficha lê da tabela `agendamentos` pelo paciente_id. Os excluídos antigos vêm de `paciente_agendamentos` (dedupe por clinicorp_id). Assim, o que for marcado na Agenda aparece na ficha.

**Alertas de Retorno.** Ficam na tabela `alertas_retorno` (id, paciente_id, motivo, retornar_em = 1M/2M/3M/6M/1Y/SPECIFIC, data, status pendente/agendado, origem). São 176 importados do Clinicorp. O painel `src/components/AlertasRetorno.jsx` fica na lateral da Agenda. O ⏰ do topo cria um alerta; o bloqueio passou para o + (aba Bloqueio). O 📅 do alerta abre um agendamento já preenchido e, ao salvar, marca o alerta como agendado. Para reimportar: no Clinicorp, os alertas não vêm de uma chamada de API; eles estão nas props React da lista. Pela fiber do item, subir 12 níveis até `memoizedProps.list`, chamar `onNextPageSearch` até `nextCursor` ficar falso, baixar o JSON e rodar `node scripts/import-clinicorp-alertas.mjs arquivo.json --apply`.

**Análise de recorrentes (2026-12-03).** 224 pacientes com 2 ou mais visitas em 2025 não voltaram em 2026 (59%). Eles pagaram R$ 767 mil em 2025, ticket médio de R$ 4.857 por paciente; quem voltou tem R$ 7.139. Os 20 maiores somam R$ 278 mil, e junho de 2025 foi o mês com mais últimas visitas. Foi gerado um PDF para a reunião com a Dra. Amanda, enviado por e-mail ao usuário. Para refazer: `scripts/relatorio-recorrentes-sem-retorno.cjs` gera o HTML, e o Chrome headless imprime o PDF.

**Why:** a clínica está saindo do Clinicorp, que não exporta histórico. O usuário escolheu usar os dois sistemas por um tempo.

**How to apply:**
- Não existe sincronização automática. É uma cópia de 2026-12-03, por volta das 13h.
- Para reimportar a agenda: o usuário loga no Clinicorp no Chrome. Na Agenda deles, em visão Mês, um interceptor de XHR captura `/solution/api/appointment/list` (traz from/to, consultas e bloqueios Type=ASSIGN) enquanto se navega pelos meses. Use `button` com texto `keyboard_arrow_left`/`keyboard_arrow_right` e `.click()`; clique sintético não funciona. Salvar o JSON e rodar `node scripts/import-clinicorp-agenda.mjs arquivo.json --apply`. O script faz upsert por `cc_<id>` e apaga do período os itens que sumiram do Clinicorp. Ele sobrescreve edições locais em itens com origem clinicorp.
- Para reimportar pacientes: abrir cada paciente pela UI e capturar `patient/get`, `list_estimates`, `list_payments` e `gc-api/appointments`, depois rodar `scripts/import-clinicorp.mjs` (idempotente). A lista de todos os pacientes sai da busca `gc-api/person/search`, com mínimo de 2 letras e limite de 301 resultados; varrer aa..zz.
- A API do Clinicorp chamada direto responde 401, então só funciona pela UI logada.
- Recarregar a página do Clinicorp desloga o usuário.
- Lotes grandes em memória travam a aba: usar lotes de 100.
- Depois de um deploy que muda o formato dos dados, quem estiver com o bundle antigo em cache precisa dar Ctrl+F5.

**Correção 2026-12-03 (tarde) — "tudo igual ao Clinicorp".** Comparando a Eliane Sterchile, achamos 3 erros da importação, já corrigidos em todos os pacientes por `scripts/corrigir-clinicorp.mjs <pasta-dos-lotes> --apply`, que usa os `clinicorp_lote_*.json` em Downloads:
- pacientes que já existiam antes da migração ficavam com o nome, o nascimento e o sexo antigos; foram 415 corrigidos;
- o valor do orçamento agora é `Amount - DiscountAmount`;
- a data do orçamento agora é a `ApprovedDate` quando aprovado; foram 2786 ajustados.
O `import-clinicorp.mjs` já segue essas regras. A agenda foi reimportada de 11/2026 a 12/2027 (`clinicorp_agenda_20261203b.json`).
O usuário decidiu manter os 21 pacientes antigos duplicados (o mesmo telefone de um paciente do Clinicorp, com o nome escrito diferente) e os 220 que só existem no nosso sistema. Telefone sozinho não identifica a pessoa: há 56 telefones compartilhados entre familiares no próprio Clinicorp. Para casar, use telefone + primeiro nome.
