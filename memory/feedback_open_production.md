---
name: feedback_open_production
description: "sempre abrir o site de produção draamandaliima.com.br, não o localhost"
metadata: 
  node_type: memory
  type: feedback
  originSessionId: ddf998ea-5430-48aa-8d82-9d8f3f09258a
  modified: 2026-12-02T13:50:23.671Z
---

Sempre abrir https://draamandaliima.com.br ao testar ou mostrar o site, não o localhost.

**Why:** o usuário trabalha diretamente no site de produção e espera ver as mudanças lá.

**How to apply:** antes de mandar "abre o site", fazer deploy primeiro, e sempre usar a URL de produção. Abrir sempre pelo **Chrome** (login já salvo lá), nunca pelo navegador padrão/Edge — no Windows: `Start-Process chrome.exe <url>`. Vale para **qualquer link** (Ads Manager, etc.), não só o sistema.
