---
name: abrir-links-chrome
description: "Sempre abrir links no Google Chrome, nunca no Edge (padrão do Windows abre Edge)"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 67079a20-76ae-4361-baf2-ac8511b3d59c
  modified: 2026-12-02T13:50:25.507Z
---

Sempre abrir links pelo Chrome, nunca pelo Edge.

**Why:** usuário pediu em 2026-12-02 (via Mac); `Start-Process <url>` no Windows abria no Edge, fora das sessões logadas dele.

**How to apply:** Windows: `Start-Process "C:\Program Files\Google\Chrome\Application\chrome.exe" <url>` (não `Start-Process <url>`). Mac: `open -a "Google Chrome" <url>`. Ver [[feedback-open-production]].
