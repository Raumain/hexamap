import { existsSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import type { Plugin } from '@opencode-ai/plugin';

// Délais explicites : aucun processus lancé par ce plugin ne doit pouvoir
// bloquer une session. Le hook d'après-édition reste le seul à lancer quelque
// chose, et seulement Biome sur un fichier — jamais la gate complète, qui
// dépasserait largement le budget d'un aller-retour d'édition.
const TIMEOUTS = {
  biome: 10_000,
  gate: 120_000,
} as const;

// Outils dont le résultat est un fichier écrit sur disque.
const WRITE_TOOLS = new Set(['edit', 'write', 'patch', 'multiedit']);

// Extensions que Biome traite : inutile de lancer un processus pour le reste.
const LINTABLE = /\.[cm]?[jt]sx?$/;

type BiomeResult = {
  readonly ok: boolean;
  readonly report: string;
};

/**
 * Extrait le chemin édité d'arguments d'outil. Selon l'outil, le champ s'appelle
 * `filePath` (edit/write d'OpenCode) ou `path` (variantes). On refuse tout ce qui
 * n'est pas une chaîne non vide, plutôt que de deviner.
 */
function editedPath(args: unknown): string | null {
  if (typeof args !== 'object' || args === null) return null;
  const record = args as Record<string, unknown>;
  const candidate = record.filePath ?? record.path;
  return typeof candidate === 'string' && candidate.length > 0 ? candidate : null;
}

/**
 * Décide si un chemin mérite un `biome check`. Trois refus : hors du dépôt (la
 * gate ne le couvre pas), extension non traitée par Biome, et chemin existant qui
 * n'est pas un fichier. Un chemin **absent** reste candidat : c'est le cas d'un
 * renommage, et `biomeCheck` sait le tolérer.
 */
function candidateForLint(filePath: string, directory: string): boolean {
  if (relative(directory, filePath).startsWith('..')) return false;
  if (!LINTABLE.test(filePath)) return false;
  if (!existsSync(filePath)) return true;
  return statSync(filePath).isFile();
}

/**
 * Lance `biome check` sur un seul fichier, avec un délai dur. Rend `null` quand
 * le fichier a disparu ou que le binaire n'est pas là : ce hook ne doit jamais
 * bloquer une édition, ni signaler une panne d'outillage comme une erreur de code.
 */
async function biomeCheck(filePath: string, directory: string): Promise<BiomeResult | null> {
  // Le fichier a pu être renommé ou supprimé entre l'édition et ce hook.
  if (!existsSync(filePath)) return null;

  const binary = resolve(directory, 'node_modules/.bin/biome');
  if (!existsSync(binary)) return null;

  const proc = Bun.spawn({
    cmd: [binary, 'check', '--max-diagnostics=5', filePath],
    cwd: directory,
    stdout: 'pipe',
    stderr: 'pipe',
  });

  const timer = setTimeout(() => proc.kill(), TIMEOUTS.biome);

  try {
    const [code, stdout, stderr] = await Promise.all([
      proc.exited,
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
    ]);

    if (code === 0) return { ok: true, report: '' };

    const report = `${stdout}${stderr}`.trim();
    return { ok: false, report: report.length > 0 ? report : `biome check a rendu ${code}` };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Empreinte de l'état de travail Git. Sert uniquement à savoir si quelque chose
 * a changé depuis le dernier rappel — on ne relit jamais le contenu des fichiers.
 */
async function workingTreeSignature(directory: string): Promise<string> {
  const proc = Bun.spawn({
    cmd: ['git', 'status', '--porcelain'],
    cwd: directory,
    stdout: 'pipe',
    stderr: 'pipe',
  });

  const timer = setTimeout(() => proc.kill(), TIMEOUTS.biome);

  try {
    if ((await proc.exited) !== 0) return '';
    return (await new Response(proc.stdout).text()).trim();
  } finally {
    clearTimeout(timer);
  }
}

export const GatePlugin: Plugin = async ({ client, directory }) => {
  // Dernier état de travail pour lequel un rappel a déjà été affiché. Évite de
  // répéter le même message à chaque fin de tâche tant que rien ne change.
  let lastReminded = '';

  return {
    'tool.execute.after': async (input, output) => {
      if (!WRITE_TOOLS.has(input.tool)) return;

      const edited = editedPath(input.args);
      if (edited === null) return;

      const filePath = isAbsolute(edited) ? edited : resolve(directory, edited);
      if (!candidateForLint(filePath, directory)) return;

      let result: BiomeResult | null;
      try {
        result = await biomeCheck(filePath, directory);
      } catch {
        // Un hook de qualité ne doit jamais faire échouer une édition.
        return;
      }

      if (result === null || result.ok) return;

      // Le modèle doit voir l'erreur juste après son édition.
      output.output = `${output.output}\n\n[GATE: BIOME]\n${result.report}`;
    },

    event: async ({ event }) => {
      if (event.type !== 'session.idle') return;

      let signature: string;
      try {
        signature = await workingTreeSignature(directory);
      } catch {
        return;
      }

      // Arbre propre, ou rappel déjà donné pour exactement cet état : rien à dire.
      if (signature === '' || signature === lastReminded) return;
      lastReminded = signature;

      try {
        await client.tui.showToast({
          body: {
            title: 'Gate qualité',
            message: 'Des fichiers ont changé : lancez `bun run gate` avant de conclure.',
            variant: 'warning',
            duration: 12_000,
          },
        });
      } catch {
        // Le rappel est un confort : son échec ne doit pas remonter.
      }
    },
  };
};
