# Start Now AI Studio implementation

## Delivery sequence

1. Trace merchant permissions, draft lifecycle, media ownership and the theme registry.
2. Implement the server-side provider adapter, structured output contract and deterministic compiler.
3. Connect discovery, logo palette extraction, tenant catalog selection and visual concepts to generation.
4. Persist and review jobs, reserve usage, apply checkpoints and validate expected draft revisions.
5. Connect Studio to onboarding, the dashboard, theme selection and the visual editor.
6. Exercise the flows with deterministic providers, run regression checks, then verify the configured real provider separately.

## Provider configuration

Set `AI_PROVIDER=gemini`, `AI_MODEL` to a supported generateContent model identifier, and `GEMINI_API_KEY` in the server environment. Choose a model that supports JSON output. Keep the key out of variables prefixed with NEXT_PUBLIC. Configure plan allowances, the approved model list and budget in the Super Admin console. Gemini is the initial adapter.

The transport uses Google's generateContent endpoint, JSON response mode and a response schema when supplied. It counts reported input, candidate and thinking tokens. [Gemini API reference](https://ai.google.dev/api/generate-content) · [Structured output](https://ai.google.dev/gemini-api/docs/structured-output)
