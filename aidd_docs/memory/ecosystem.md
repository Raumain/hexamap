# Écosystème

```mermaid
flowchart LR
  Human([Human])
  Agent([Agent])
  App([App])
  Github["GitHub (VCS + Actions CI) · vcs.md"]
  Stripe["Stripe · integration.md"]
  Push["Web Push · integration.md"]
  Dokploy["Dokploy + Traefik · deployment.md · human only"]
  OpenData["Open Data · data.md"]

  Agent -- cli --> Github
  Agent -- cli --> OpenData
  Human -- web --> Dokploy
  App -- http --> Stripe
  App -- http --> Push
  Github -- "push main → déploiement auto" --> Dokploy
  Stripe -- "webhook /api/v1/shop/webhook → crédite les écus" --> App
```
