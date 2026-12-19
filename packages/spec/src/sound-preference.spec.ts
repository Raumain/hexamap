import { describe, expect, it } from 'bun:test';
import {
  LEGACY_SCRATCH_SOUND_KEY,
  parseStoredBoolean,
  REVEAL_SOUND_STORAGE_KEY,
  resolveSoundPreference,
  SOUND_PREFERENCE_KEY,
} from '@hexamap/shared';
import {
  type PreferenceStorage,
  readSoundPreference,
  writeSoundPreference,
} from '../../../apps/web/src/lib/preferences';

interface MemoryStorage extends PreferenceStorage {
  data: Map<string, string>;
  writes: string[];
  removals: string[];
}

function memoryStorage(initial: Record<string, string> = {}): MemoryStorage {
  const data = new Map(Object.entries(initial));
  const writes: string[] = [];
  const removals: string[] = [];
  return {
    data,
    writes,
    removals,
    getItem(key) {
      return data.get(key) ?? null;
    },
    setItem(key, value) {
      writes.push(key);
      data.set(key, value);
    },
    removeItem(key) {
      removals.push(key);
      data.delete(key);
    },
  };
}

describe('C24 — préférence sonore unifiée', () => {
  it('expose des clés stables, la clé unifiée et les deux anciennes', () => {
    expect(SOUND_PREFERENCE_KEY).toBe('hexamap.sound');
    expect(LEGACY_SCRATCH_SOUND_KEY).toBe('hexamap.scratch.sound');
    expect(REVEAL_SOUND_STORAGE_KEY).toBe('hexamap.reveal-sound');
  });

  it('parseStoredBoolean ne reconnaît que true et false', () => {
    expect(parseStoredBoolean('true')).toBe(true);
    expect(parseStoredBoolean('false')).toBe(false);
    expect(parseStoredBoolean(null)).toBeNull();
    expect(parseStoredBoolean(undefined)).toBeNull();
    expect(parseStoredBoolean('')).toBeNull();
    expect(parseStoredBoolean('1')).toBeNull();
    expect(parseStoredBoolean('TRUE')).toBeNull();
  });

  it('resolveSoundPreference : absent partout reste désactivé sans migration', () => {
    expect(resolveSoundPreference({ unified: null, scratch: null, reveal: null })).toEqual({
      enabled: false,
      migrate: false,
    });
  });

  it('resolveSoundPreference : la clé unifiée prime sur les anciennes clés', () => {
    expect(resolveSoundPreference({ unified: 'true', scratch: 'false', reveal: 'false' })).toEqual({
      enabled: true,
      migrate: false,
    });
    expect(resolveSoundPreference({ unified: 'false', scratch: 'true', reveal: 'true' })).toEqual({
      enabled: false,
      migrate: false,
    });
  });

  it('resolveSoundPreference : un true ancien est conservé à la migration', () => {
    expect(resolveSoundPreference({ unified: null, scratch: 'true', reveal: null })).toEqual({
      enabled: true,
      migrate: true,
    });
    expect(resolveSoundPreference({ unified: null, scratch: null, reveal: 'true' })).toEqual({
      enabled: true,
      migrate: true,
    });
    expect(resolveSoundPreference({ unified: null, scratch: 'false', reveal: 'true' })).toEqual({
      enabled: true,
      migrate: true,
    });
  });

  it('resolveSoundPreference : un false ancien migre vers false', () => {
    expect(resolveSoundPreference({ unified: null, scratch: 'false', reveal: null })).toEqual({
      enabled: false,
      migrate: true,
    });
  });
});

describe('C24 — lecture, écriture et migration locales', () => {
  it('défaut absent : désactivé et aucune écriture', () => {
    const storage = memoryStorage();
    expect(readSoundPreference(storage)).toBe(false);
    expect(storage.writes).toEqual([]);
    expect(storage.removals).toEqual([]);
    expect(storage.data.size).toBe(0);
  });

  it('la clé unifiée true/false prime sans migration', () => {
    const enabledStorage = memoryStorage({
      [SOUND_PREFERENCE_KEY]: 'true',
      [LEGACY_SCRATCH_SOUND_KEY]: 'false',
      [REVEAL_SOUND_STORAGE_KEY]: 'false',
    });
    expect(readSoundPreference(enabledStorage)).toBe(true);
    expect(enabledStorage.writes).toEqual([]);
    expect(enabledStorage.removals).toEqual([]);

    const disabledStorage = memoryStorage({
      [SOUND_PREFERENCE_KEY]: 'false',
      [LEGACY_SCRATCH_SOUND_KEY]: 'true',
      [REVEAL_SOUND_STORAGE_KEY]: 'true',
    });
    expect(readSoundPreference(disabledStorage)).toBe(false);
    expect(disabledStorage.writes).toEqual([]);
    expect(disabledStorage.removals).toEqual([]);
  });

  it('migre hexamap.scratch.sound=true vers la clé unifiée et supprime les anciennes', () => {
    const storage = memoryStorage({ [LEGACY_SCRATCH_SOUND_KEY]: 'true' });
    expect(readSoundPreference(storage)).toBe(true);
    expect(storage.data.get(SOUND_PREFERENCE_KEY)).toBe('true');
    expect(storage.data.has(LEGACY_SCRATCH_SOUND_KEY)).toBe(false);
    expect(storage.data.has(REVEAL_SOUND_STORAGE_KEY)).toBe(false);
  });

  it('migre hexamap.reveal-sound=true de la même façon', () => {
    const storage = memoryStorage({ [REVEAL_SOUND_STORAGE_KEY]: 'true' });
    expect(readSoundPreference(storage)).toBe(true);
    expect(storage.data.get(SOUND_PREFERENCE_KEY)).toBe('true');
    expect(storage.data.has(LEGACY_SCRATCH_SOUND_KEY)).toBe(false);
    expect(storage.data.has(REVEAL_SOUND_STORAGE_KEY)).toBe(false);
  });

  it('scratch=false et reveal=true : le true opt-in l’emporte', () => {
    const storage = memoryStorage({
      [LEGACY_SCRATCH_SOUND_KEY]: 'false',
      [REVEAL_SOUND_STORAGE_KEY]: 'true',
    });
    expect(readSoundPreference(storage)).toBe(true);
    expect(storage.data.get(SOUND_PREFERENCE_KEY)).toBe('true');
    expect(storage.data.has(LEGACY_SCRATCH_SOUND_KEY)).toBe(false);
    expect(storage.data.has(REVEAL_SOUND_STORAGE_KEY)).toBe(false);
  });

  it('anciennes clés seulement false : false migré vers la clé unifiée', () => {
    const storage = memoryStorage({ [LEGACY_SCRATCH_SOUND_KEY]: 'false' });
    expect(readSoundPreference(storage)).toBe(false);
    expect(storage.data.get(SOUND_PREFERENCE_KEY)).toBe('false');
    expect(storage.data.has(LEGACY_SCRATCH_SOUND_KEY)).toBe(false);
  });

  it('writeSoundPreference écrit la clé unifiée et supprime les anciennes', () => {
    const storage = memoryStorage({
      [LEGACY_SCRATCH_SOUND_KEY]: 'false',
      [REVEAL_SOUND_STORAGE_KEY]: 'false',
    });
    writeSoundPreference(true, storage);
    expect(storage.data.get(SOUND_PREFERENCE_KEY)).toBe('true');
    expect(storage.data.has(LEGACY_SCRATCH_SOUND_KEY)).toBe(false);
    expect(storage.data.has(REVEAL_SOUND_STORAGE_KEY)).toBe(false);
    expect(storage.writes).toEqual([SOUND_PREFERENCE_KEY]);

    writeSoundPreference(false, storage);
    expect(storage.data.get(SOUND_PREFERENCE_KEY)).toBe('false');
  });

  it('un stockage qui lève rend false sans lever à la lecture ou à l’écriture', () => {
    const throwing: PreferenceStorage = {
      getItem() {
        throw new Error('refusé');
      },
      setItem() {
        throw new Error('refusé');
      },
      removeItem() {
        throw new Error('refusé');
      },
    };
    expect(readSoundPreference(throwing)).toBe(false);
    expect(() => writeSoundPreference(true, throwing)).not.toThrow();
    expect(readSoundPreference(null)).toBe(false);
    expect(() => writeSoundPreference(true, null)).not.toThrow();
  });

  it('une écriture de migration refusée laisse la lecture réussir', () => {
    const base = memoryStorage({ [LEGACY_SCRATCH_SOUND_KEY]: 'true' });
    const partial: PreferenceStorage = {
      getItem: (key) => base.getItem(key),
      setItem() {
        throw new Error('quota épuisé');
      },
      removeItem: (key) => base.removeItem(key),
    };
    expect(readSoundPreference(partial)).toBe(true);
  });
});
