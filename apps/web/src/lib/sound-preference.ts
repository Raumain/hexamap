import { SOUND_PREFERENCE_KEY } from '@hexamap/shared';
import { useEffect, useState } from 'react';
import {
  isSoundEnabled,
  setScratchAudioEnabled,
  setSoundEnabled,
  subscribeSoundPreference,
} from './scratch-audio';

/**
 * Synchronise l'état audio global avec l'état affiché du hook, uniquement quand
 * il correspond à la préférence persistée. Le nettoyage ne coupe l'audio que si
 * la préférence est réellement désactivée : il ne doit pas écraser l'état d'une
 * autre instance ni un `true` persisté.
 */
export function syncSoundAudioPreference(enabled: boolean): () => void {
  if (enabled !== isSoundEnabled()) return () => undefined;
  setScratchAudioEnabled(enabled);
  return () => {
    if (!isSoundEnabled()) setScratchAudioEnabled(false);
  };
}

/**
 * Préférence « Retours sonores » : un seul hook par écran. L'état initial est
 * silencieux pour éviter tout écart de rendu, puis la valeur stockée est lue au
 * montage et suivie par les abonnés et l'événement `storage`.
 */
export function useSoundPreference(): {
  enabled: boolean;
  setEnabled: (next: boolean) => void;
} {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    setEnabled(isSoundEnabled());
    const unsubscribe = subscribeSoundPreference(() => setEnabled(isSoundEnabled()));
    const onStorage = (event: StorageEvent) => {
      if (event.key !== SOUND_PREFERENCE_KEY && event.key !== null) return;
      setEnabled(isSoundEnabled());
    };
    window.addEventListener('storage', onStorage);
    return () => {
      unsubscribe();
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => syncSoundAudioPreference(enabled), [enabled]);

  return { enabled, setEnabled: setSoundEnabled };
}
