---
name: project-sessao-20261203
description: "Sessão 2026-12-03 — correção dos dados do Clinicorp, ficha do paciente, bônus Fernanda/Adriele; PENDENTE: regra da recorrência da Adriele"
metadata:
  type: project
---

**Feito em 2026-12-03 (tarde, PC Windows)**
- Os dados do Clinicorp foram corrigidos para ficarem iguais ao Clinicorp: cadastro, orçamentos e agenda. Ver [[project-migracao-clinicorp]]. Os 21 duplicados por telefone e os 220 pacientes que só existem no nosso sistema foram **mantidos** por decisão do usuário.
- Agendamento cancelado agora aparece como "Desmarcado", igual ao Clinicorp. A lista de Pacientes mostrava o nascimento 1 dia antes por erro de fuso; corrigido.
- A ficha do paciente tem tamanho fixo em todas as abas.
- Bônus da Fernanda: a conversão usa a taxa do Dashboard. O semanal e o mensal seguem o ritmo das metas da página Metas. Ver [[feedback-conversao-fernanda]]. Novembro/2026 deu R$ 4.230.
- A Adriele foi conferida: em nov/2026, R$ 2.200 de base + R$ 300 de mensal + R$ 580 de recorrência = R$ 3.080.

**PENDENTE — retomar com o usuário (ele pediu para falar disso depois)**
1. **Regra da taxa de recorrência da Adriele.** Hoje é agendados ÷ total, e conta "SIM", "AGENDOU MÊS ANTERIOR" e "AGENDOU PRÓXIMO MÊS". Em nov/2026 deu 42/171 = 24,6%. Decomposição: 20 SIM (agendou e fez em nov), 9 MÊS ANTERIOR (agendou em out e fez em nov) e 13 PRÓXIMO MÊS (agendou em nov para dez). 7 dos 9 "mês anterior" já estavam em outubro como "AGENDOU PRÓXIMO MÊS", então entram na taxa dos dois meses. Proposta: a taxa conta só os agendamentos feitos no próprio mês (SIM + PRÓXIMO MÊS). Em nov daria 33/171 = 19,3%, ainda na faixa de R$ 20 por procedimento. Os procedimentos feitos (SIM + MÊS ANTERIOR = 29) continuam contando no mês em que aconteceram. Aguarda a decisão do usuário.
2. **Roberta Teles.** Está em out/2026 como "SIM, vendeu" e em nov/2026 como "AGENDOU MÊS ANTERIOR, vendeu" (R$ 4.800). Pode ser o mesmo procedimento pago duas vezes. Se for, nov fica R$ 560 em vez de R$ 580. O usuário precisa confirmar se foram 1 ou 2 procedimentos.
3. **Aline Sandri.** Está em nov como "AGENDOU MÊS ANTERIOR", mas não aparece na planilha de outubro.
4. **Paciente Modelo no faturamento mensal.** O bônus mensal (Colaboradoras) soma todos os lançamentos, inclusive Paciente Modelo (R$ 200 em 30/11/2026). A página Metas e as semanas excluem esse tipo. Não mudou nenhum bônus de novembro. Perguntar se deve excluir também do mensal.

**Why:** o usuário quer decidir essas regras com calma. Elas mexem no pagamento das colaboradoras.
**How to apply:** na próxima conversa sobre Colaboradoras ou Adriele, retomar os itens 1 a 4 antes de mudar qualquer cálculo.
