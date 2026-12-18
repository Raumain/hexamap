# Backlog

## Supports

| Support | Autorité pour | Rôle |
| --- | --- | --- |
| `scripts/agents/phases.tsv`, `scripts/idees/plan.tsv`, `scripts/retours/plan.tsv` | phases de campagne : colonnes exactes `wave phase slug branche migration statut` | pilotage des campagnes d'agents |
| `audits/ROADMAP.md` | roadmap de correction datée issue des rapports `audits/0*.md` : vagues A–D, fiches de tâches | plan de correction priorisé |
| Aucun tracker externe | GitHub Issues/Projects non utilisés | — |

## Structure

```mermaid
flowchart TB
    Audits["audits/0*.md"] --> Roadmap["audits/ROADMAP.md · vagues A–D"]
    Roadmap --> Vague["Vague de campagne · plan.tsv"]
    Vague --> Phase["Ligne phase · wave, phase, slug, branche, migration, statut"]
    Phase --> Runner["scripts/agents/run.sh · worktree, gate + e2e, PR si gh présent"]
```

## Représentation

| Artefact | Support | Représentation native |
| --- | --- | --- |
| Campagnes | TSV | 6 colonnes |
| Roadmap | Markdown | tableau de synthèse + fiches `####` : Réf. audit, Preuve, Ce qui est cassé, Correction attendue, Critère d'acceptation, Effort, Dépendances, Impact, Risque, Décision requise, Copie publiée |

## Flux de travail

| Support | Statut natif | Sens |
| --- | --- | --- |
| TSV | `blocked` | seule valeur spéciale, retire la ligne du jeu |
| TSV | `ready` ou vide | phase jouable |

## Planification

- Ordre : l'ordre des lignes est l'ordre de dépendance.
- Lots : une vague est un lot de phases disjointes, jouable avec `--parallel`.
- Contraintes : une seule migration par vague, un seul propriétaire de coquille par vague (en-tête des TSV).
- Roadmap : datée, à revérifier avant exécution.

## Relations

- Roadmap : une vague → ses fiches ; une fiche référence ses dépendances via le champ `Dépendances`.
- Campagnes : consommées par `scripts/{agents,idees,retours}/run.sh` ; `idees` et `retours` délèguent à `scripts/agents/run.sh`.
