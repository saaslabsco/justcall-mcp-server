---
"@justcall/mcp-server": patch
---

Fix Sales Dialer custom_fields writes so MCP sends REST `{ id, value }` payloads. Accept `key` as an alias for `id`.
