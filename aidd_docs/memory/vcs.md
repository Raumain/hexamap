# VCS

Les conventions de versionnement du projet : branches, commits et plateforme.

## Setup

- Main branch: `main` (la branche `v2` n'est qu'un jalon historique, sans remote).
- Platform: GitHub ; l'agent accède au dépôt via la CLI `gh`.
- Tickets: aucun tracker d'issues nulle part ; les demandes viennent directement de l'utilisateur par prompt.
- Hooks: aucun hook Git versionné ni outil de hooks installé dans le dépôt ; la gate qualité est lancée manuellement ou par la CI.

## Branches

- Format: `feat/…` ; une phase se livre sur une branche dédiée, jamais sur sa branche de base.
- Types in use: `feat`, `fix`, `chore` (préfixes conventionnels).

## Commits

- Convention: commits atomiques, format conventionnel propre au projet.
- Format: `type(scope): impératif en français`.
- Rules: message à l'impératif en français, un commit par intention cohérente.

## Commit Strategy

AI should auto commit: `never`

- Ne jamais commiter sans demande explicite ; la livraison (branche, push, PR draft vers `main`) ne se fait que lorsqu'elle est demandée.
- Une fusion dans `main` fait office de release ; elle se demande explicitement, jamais automatiquement. Ne pas fusionner une PR sans demande.
