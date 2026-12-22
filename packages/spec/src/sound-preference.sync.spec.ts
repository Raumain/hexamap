import { beforeEach, describe, expect, it, mock } from 'bun:test';

let preference = false;
let audioEnabled = false;
const audioCalls: boolean[] = [];

// Bun conserve `mock.module` entre les fichiers d'une même exécution : le mock
// étale les exports réels pour ne jamais masquer `primeScratchAudio`,
// `revealTone` ou les autres fonctions attendues par les specs suivantes.
const actualScratchAudio = await import('../../../apps/web/src/lib/scratch-audio');

mock.module('../../../apps/web/src/lib/scratch-audio.ts', () => ({
  ...actualScratchAudio,
  isSoundEnabled: () => preference,
  setScratchAudioEnabled: (next: boolean) => {
    audioEnabled = next;
    audioCalls.push(next);
  },
  setSoundEnabled: (next: boolean) => {
    preference = next;
    audioEnabled = next;
    audioCalls.push(next);
  },
  subscribeSoundPreference: () => () => undefined,
}));

const { syncSoundAudioPreference } = await import('../../../apps/web/src/lib/sound-preference');

beforeEach(() => {
  preference = false;
  audioEnabled = false;
  audioCalls.length = 0;
});

describe('C24 — synchronisation audio du hook de préférence sonore', () => {
  it('le cleanup ne coupe pas l’audio si la préférence persistée reste true', () => {
    preference = true;
    audioEnabled = true;

    const cleanup = syncSoundAudioPreference(true);
    cleanup();
    expect(audioEnabled).toBe(true);
    expect(audioCalls).toEqual([true]);
  });

  it('un état affiché false avant lecture de la préférence n’écrase pas un true persisté', () => {
    preference = true;
    audioEnabled = true;

    const cleanup = syncSoundAudioPreference(false);
    expect(audioEnabled).toBe(true);
    cleanup();
    expect(audioEnabled).toBe(true);
    expect(audioCalls).toEqual([]);
  });

  it('le cleanup coupe l’audio quand la préférence est réellement devenue false', () => {
    preference = true;
    const cleanup = syncSoundAudioPreference(true);
    preference = false;
    audioEnabled = true;

    cleanup();
    expect(audioEnabled).toBe(false);
    expect(audioCalls).toEqual([true, false]);
  });

  it('la synchronisation au montage active l’audio d’après la préférence persistée', () => {
    preference = true;

    const cleanup = syncSoundAudioPreference(true);
    expect(audioEnabled).toBe(true);
    cleanup();
    expect(audioEnabled).toBe(true);
  });
});
