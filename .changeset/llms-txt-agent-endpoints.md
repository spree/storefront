---
"@spree/storefront": patch
---

Added an "AI agents" section to `/llms.txt` that links the storefront's MCP server (`/mcp`) and UCP profile (`/.well-known/ucp`). `buildLlmsTxt` lists it when `agentEndpoints` is `true`; pass `false` when the storefront does not serve those routes.
