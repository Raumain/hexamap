# Ecosystem

```mermaid
flowchart LR
  Human([Human])
  Agent([Agent])
  App([App])
  GitHub["GitHub · vcs.md"]
  Docker["Docker / Compose · deployment.md"]
  PostgreSQL["PostgreSQL · database.md"]
  Stripe["Stripe · integration.md"]
  WebPush["Web Push VAPID (optionnel, sortant uniquement) · integration.md"]
  Umami["Umami · integration.md"]
  Dokploy["Dokploy · deployment.md"]

  Agent -- "cli (gh)" --> GitHub
  Human -- cli --> Docker
  Agent -- "cli (bun run gate)" --> Docker
  App -- http --> PostgreSQL
  App -- http --> Stripe
  App -- "http (optionnel, sortant uniquement)" --> WebPush
  App -- http --> Umami
  Human -- "web (human only)" --> Dokploy

  GitHub -- "push sur main / merge de PR sur main" --> Dokploy
```
