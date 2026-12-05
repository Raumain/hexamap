import { createFileRoute, redirect } from '@tanstack/react-router';

/**
 * `/home` est l'ancienne adresse de la vitrine publique. La présentation vit
 * désormais à la racine (`/`) ; cette route ne sert donc plus qu'à rediriger,
 * jamais à dupliquer le contenu. Le routeur saute le rendu via `beforeLoad`.
 */
export const Route = createFileRoute('/home')({
  beforeLoad: () => {
    throw redirect({ to: '/' });
  },
});
