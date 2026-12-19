import { Component, type ReactNode } from 'react';

interface LazyErrorBoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface LazyErrorBoundaryState {
  failed: boolean;
}

/**
 * Limite d'erreur partagée par les composants chargés à la demande : un échec
 * réseau du chunk dynamique n'efface pas l'écran, il affiche le repli fourni.
 */
export class LazyErrorBoundary extends Component<LazyErrorBoundaryProps, LazyErrorBoundaryState> {
  override state: LazyErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): LazyErrorBoundaryState {
    return { failed: true };
  }

  override render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
