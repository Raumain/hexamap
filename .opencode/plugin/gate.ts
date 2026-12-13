import { existsSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';

// Plugin V2 : le chargeur exige un export par défaut portant un `id` et une
// fonction `setup(ctx)`. La forme V1 (`export const X: Plugin = async () => ({
// hooks })`) ne charge plus, et V2 n'appelle jamais un objet `server()` : seul
// `setup` s'exécute. Les deux comportements sont donc enregistrés sur le
// contexte V2 :
//   'tool.execute.after' → ctx.tool.hook('execute.after', …)
//   'event'              → ctx.event.subscribe(…)
//   `directory`          → ctx.location.directory
//   client.tui.showToast → ctx.tui.showToast(…)
//
// Délais explicites : aucun processus lancé par ce plugin ne doit pouvoir
// bloquer une session. Le hook d'après-édition reste le seul à lancer quelque
// chose, et seulement Biome sur un fichier — jamais la gate complète, qui
// dépasserait largement le budget d'un aller-retour d'édition.
const TIMEOUTS = {
  biome: 10_000,
  git: 5_000,
} as const;

// Outils dont le résultat est un fichier écrit sur disque.
const WRITE_TOOLS = new Set(['edit', 'write', 'patch', 'multiedit']);

// Extensions que Biome traite : inutile de lancer un processus pour le reste.
const LINTABLE = /\.[cm]?[jt]sx?$/;

const GATE_MARKER = '[GATE: BIOME]';

type BiomeResult = {
  readonly ok: boolean;
  readonly report: string;
};

/**
 * Événement V2 de `execute.after`. Le runtime ne recopie que `result` vers le
 * résultat réel ; tout le reste est en lecture seule de fait.
 */
type ToolAfterEvent = {
  readonly tool: string;
  readonly input: unknown;
  readonly status: 'completed' | 'error';
  result?: unknown;
};

type ToastInput = {
  readonly title?: string;
  readonly message?: string;
  readonly variant?: 'info' | 'success' | 'warning' | 'error';
  readonly duration?: number;
};

/**
 * Sous-ensemble du contexte V2 réellement utilisé ici. Déclaré localement :
 * les types publiés par `@opencode-ai/plugin@1.18.29` décrivent encore l'API V1.
 */
type GateContext = {
  readonly location: { readonly directory: string };
  readonly tool: {
    hook(
      name: 'execute.after',
      callback: (event: ToolAfterEvent) => Promise<void> | void,
    ): Promise<unknown>;
  };
  readonly event: {
    subscribe(options: { signal: AbortSignal }): AsyncIterable<{ type: string }>;
  };
  readonly tui?: {
    showToast(input: ToastInput): Promise<unknown>;
  };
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

  const timer = setTimeout(() => proc.kill(), TIMEOUTS.git);

  try {
    if ((await proc.exited) !== 0) return '';
    return (await new Response(proc.stdout).text()).trim();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Ajoute le rapport Biome au résultat visible par le modèle. `content` est la
 * surface que lit le modèle ; `output` n'existe que pour certains outils. On ne
 * remplace jamais le résultat par un objet d'une autre forme : on le recopie.
 */
function withBiomeReport(result: unknown, report: string): unknown {
  if (typeof result !== 'object' || result === null) return result;

  const record = result as Record<string, unknown>;
  const block = `${GATE_MARKER}\n${report}`;

  if (typeof record.content === 'string') {
    return { ...record, content: `${record.content}\n\n${block}` };
  }
  if (Array.isArray(record.content)) {
    return { ...record, content: [...record.content, { type: 'text', text: block }] };
  }
  if (typeof record.output === 'string') {
    return { ...record, output: `${record.output}\n\n${block}` };
  }
  return result;
}

/** Fin de travail : `session.idle` (doc) ou les événements d'exécution observés. */
function isIdleEvent(type: string): boolean {
  return (
    type === 'session.idle' ||
    type === 'session.execution.succeeded' ||
    type === 'session.execution.failed' ||
    type === 'session.execution.interrupted'
  );
}

export default {
  id: 'gate',

  async setup(ctx: GateContext): Promise<() => void> {
    const directory = ctx.location.directory;

    // Dernier état de travail pour lequel un rappel a déjà été affiché. Évite de
    // répéter le même message à chaque fin de tâche tant que rien ne change.
    let lastReminded = '';

    await ctx.tool.hook('execute.after', async (event) => {
      if (event.status !== 'completed') return;
      if (!WRITE_TOOLS.has(event.tool)) return;

      const edited = editedPath(event.input);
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
      event.result = withBiomeReport(event.result, result.report);
    });

    /**
     * Fin de tâche : rappelle la gate seulement si l'arbre de travail a changé
     * depuis le dernier rappel affiché. Toute panne reste silencieuse — le
     * rappel est un confort, jamais une condition de fonctionnement.
     */
    async function remindOnIdle(): Promise<void> {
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
        await ctx.tui?.showToast({
          title: 'Gate qualité',
          message: 'Des fichiers ont changé : lancez `bun run gate` avant de conclure.',
          variant: 'warning',
          duration: 12_000,
        });
      } catch {
        // Le rappel est un confort : son échec ne doit pas remonter.
      }
    }

    const controller = new AbortController();

    // La souscription vit jusqu'au cleanup. L'attendre ici bloquerait le chargement.
    void (async () => {
      try {
        for await (const event of ctx.event.subscribe({ signal: controller.signal })) {
          if (controller.signal.aborted) break;
          if (!isIdleEvent(event.type)) continue;
          await remindOnIdle();
        }
      } catch {
        // Les pannes de flux et l'annulation ne doivent pas rejeter dans l'hôte.
        controller.abort();
      }
    })();

    return () => controller.abort();
  },
};
