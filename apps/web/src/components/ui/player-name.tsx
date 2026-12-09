import type { ReactNode } from 'react';
import { ProfileTitle } from './profile-title';

interface PlayerNameProps {
  /** Le pseudo déjà résolu (repli compris), ou l'élément qui le porte (un lien). */
  pseudo: ReactNode;
  /** Le libellé de titre résolu par le serveur ; `null` n'affiche aucune pastille. */
  title: string | null | undefined;
  className?: string;
}

/**
 * Un pseudo et, **à sa droite**, le titre de profil quand il y en a un. Le
 * libellé vient du serveur : ce composant ne connaît ni le catalogue ni la clé,
 * et n'affiche donc jamais un secret non acquis. La pastille reste sur la même
 * ligne (`whitespace-nowrap`) et garde son écart constant (`gap-2`).
 */
export function PlayerName({ pseudo, title, className = '' }: PlayerNameProps) {
  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap ${className}`}>
      {pseudo}
      {title ? <ProfileTitle title={title} /> : null}
    </span>
  );
}

interface PlayerNameInTextProps {
  /** Le gabarit de phrase, appelé avec le pseudo affiché (ex. « De ${pseudo} »). */
  render: (pseudo: string) => string;
  pseudo: string;
  title: string | null | undefined;
  className?: string;
}

/**
 * Un pseudo **au milieu d'une phrase** : le titre se pose juste après le mot,
 * sans couper la phrase autour. Le gabarit reçoit le pseudo, on retrouve sa
 * place pour y insérer la pastille.
 */
export function PlayerNameInText({ render, pseudo, title, className = '' }: PlayerNameInTextProps) {
  const sentence = render(pseudo);
  const at = sentence.indexOf(pseudo);

  if (at === -1) {
    return <PlayerName pseudo={sentence} title={title} className={className} />;
  }

  return (
    <span className={className}>
      {sentence.slice(0, at)}
      <PlayerName pseudo={pseudo} title={title} />
      {sentence.slice(at + pseudo.length)}
    </span>
  );
}
