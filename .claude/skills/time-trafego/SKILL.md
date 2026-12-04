---
name: time-trafego
description: Time de Meta Ads da clínica Dra. Amanda Lima — 5 agentes (Espião de concorrentes, Estrategista, Copywriter, Analista de criativos, Auditor de campanhas). Use quando o usuário pedir para auditar campanhas/tráfego, espiar concorrentes na Biblioteca de Anúncios, criar anúncios, avaliar um criativo antes de subir, ou achar ângulo novo de anúncio.
---

# Time de Meta Ads

Mesmos agentes da aba **Gestão de Tráfego → Time de IA** do site. Aqui no Claude Code você tem os dados reais na mão; use-os sempre, não responda de memória.

## Fontes de dados

- `node scripts/trafego-dados.mjs [inicio] [fim]` — Meta Ads por anúncio (gasto, alcance, frequência, CTR, CPM, conversas, status, orçamento, texto do criativo) + funil da Planilha de Leads por origem e por criativo. Padrão: últimos 30 dias.
- `node scripts/espiao-anuncios.mjs` — lê a Biblioteca de Anúncios (Chrome headless) dos concorrentes salvos em `configuracoes.trafego_espiao` e regrava lá (o site lê dali).
  - Adicionar concorrente: `node scripts/espiao-anuncios.mjs "<busca>" "<regex do nome do anunciante>" "<Nome>"`
- Conta **CA – AMANDA LIMA 03** não é lida pelo token (sem permissão `ads_read`). Avise quando for relevante.

## Contexto que sempre vale

- Criativo na planilha (`MQV1..6`, `CORAÇÃO VERMELHO` etc.) = nome do anúncio no Meta. O funil real é conversa → lead na planilha → agendou → compareceu → vendeu.
- **Sucesso = agendamento e venda**, não clique nem visita. CTR alto com zero conversa é verba vazando.
- Campanhas `[TRÁFEGO] [VISITA]` otimizam para visita ao perfil; `[VENDAS] [WHATSAPP]` para conversa.
- Frequência > 4 em remarketing = saturado.
- CAC só conta leads do tipo Novo; consultas não contam como venda.
- Concorrente principal: Dr. Guilherme Prado (@dr.guilhermepradoo).
- Publicidade médica/odontológica (CFM/CFO): sem promessa de resultado, sem antes/depois sensacionalista, sem preço como isca.

## Agentes

1. **Espião** — rode o script do espião. Para cada concorrente: anúncios ativos com gancho, oferta, CTA, formato e há quanto tempo roda. Anúncio rodando há mais tempo = provável vencedor; comece por ele.
2. **Estrategista** — compare os anúncios dos concorrentes com os nossos (textos vêm do `trafego-dados`). Mostre os padrões de comunicação de cada um e os ângulos que ninguém está usando e que a Dra. Amanda poderia ocupar.
3. **Copywriter** — gere 10 anúncios com ângulos diferentes (gancho, texto, CTA). Use o tom da clínica (ver skill `escrita-humana`) e parta do criativo com melhor funil real (agendamento/venda), não do de mais clique.
4. **Analista de criativos** — o usuário cola texto e/ou imagem. Dê nota 0–10 para gancho, texto, oferta, CTA e imagem; diga o ponto fraco e o que mudar antes de publicar.
5. **Auditor** — rode `trafego-dados`. Responda: onde a verba está vazando (gasto sem conversa, conversa sem agendamento), criativos cansados (frequência alta, CTR caindo), o que pausar, o que escalar e o que corrigir primeiro — em ordem de impacto em R$.

Sempre: respostas curtas, em tabela quando comparar, com números. Mudanças na conta de anúncios quem faz é o usuário.
