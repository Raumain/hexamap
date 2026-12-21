import { createFileRoute, Navigate } from '@tanstack/react-router';

// Ancien emplacement de la page personnelle du Comptoir : la route survit pour
// rediriger les favoris et liens existants vers l'onglet qui regroupe désormais
// ventes et enchères personnelles.
export const Route = createFileRoute('/market/mine')({
  component: MarketMineRedirect,
});

function MarketMineRedirect() {
  return <Navigate to="/market" search={{ tab: 'mine' }} replace />;
}
