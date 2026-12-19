# IA prueba

Development only. Railway builds this directory from the codex/ia-prueba branch. Keep one replica. Never point this service at production.

- Only account 1 and Test Number WhatsApp (inbox 4) are supported.
- Set AGENT_ID, OPENAI_API_KEY, BOT_TOKEN, WEBHOOK_SECRET and PORT in Railway dev. The OpenAI project key needs Agents read and Responses write access. Rotate it before expiry.
- Use https://ia-prueba-dev.up.railway.app/webhook as the agent bot URL. The conversation must be pending and assigned to that bot. Disconnect it in the inbox settings before stopping the service.
- GET /health checks the process. GET /ready checks variable presence only. Run node --test server.test.mjs locally with Node 24. For a manual smoke test, run node smoke.mjs inside the running container. It probes an absent conversation, submits a signed outgoing event locally and makes a billable synthetic agent request.
- The service reads the saved agent model and instructions on each request and calls Responses with storage disabled. It sends the current text and up to six previous exchanges from this conversation. Context expires after 30 minutes of inactivity, on bot handoff or on restart. It does not execute managed sessions or use tools. A newer message or a handoff suppresses stale replies. Unsupported input, requests for a human and model errors open the conversation for the team.
- This prototype acknowledges before generation. Pending work and the ten-minute duplicate filter are in memory and lost during restarts. Check the development inbox after a restart or delivery error. Never log raw events or credentials.
