import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRouter, RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { NotFound } from './components/ui/not-found';
import { installAnalytics } from './lib/analytics';
import { registerPwa } from './lib/pwa';
import { parseSearch, stringifySearch } from './lib/search-params';
import { routeTree } from './routeTree.gen';
import './styles.css';

// La mesure n'existe que sur le domaine public ; ailleurs, elle ne charge rien.
installAnalytics();

const queryClient = new QueryClient();

const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  // La traversée d'une salle à l'autre est une View Transition opt-in : chaque
  // `<Link>` de salle du rail, de la barre basse et de la feuille porte
  // `viewTransition`. Aucune navigation d'état (recherche du Cadastre, niveau de
  // L'Atlas) ne la déclenche, sans quoi un simple clic figerait un snapshot.
  // Le routeur n'a aucun composant de repli par défaut en français : sans cette
  // ligne, `throw notFound()` rendait la page anglaise de TanStack Router.
  defaultNotFoundComponent: NotFound,
  stringifySearch,
  parseSearch,
  context: { queryClient },
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Élément #root introuvable');
}

// La traversée n'existe que si le navigateur sait capturer la page. La classe
// n'est posée que dans ce cas : sans elle, `.enter-salon` joue son mouvement et
// les liens de salle ne déclenchent rien de plus. `styles.css` éteint
// `.enter-salon` sous `.vt-enabled` pour ne pas doubler la transition.
if ('startViewTransition' in document) {
  document.documentElement.classList.add('vt-enabled');
}

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);

registerPwa();
