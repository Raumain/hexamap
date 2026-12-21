// État partagé des mocks du client d'authentification pour les specs DOM.
//
// Bun partage `mock.module` entre les fichiers d'une même exécution : le premier
// fichier qui mocke `lib/auth` impose son objet à tous les suivants. Ce module
// fournit un mock complet (signUp, resetPassword, requestPasswordReset) dont
// chaque spec pilote les implémentations et remet l'état à zéro après son test.

interface DomAuthError {
  status?: number;
  statusText?: string;
  code?: string;
  message?: string;
}

interface DomAuthResult {
  error?: DomAuthError | null;
}

interface DomSignUpInput {
  email: string;
  password: string;
  name: string;
  pseudo: string;
}

interface DomResetPasswordInput {
  newPassword: string;
  token: string;
}

interface DomRequestPasswordResetInput {
  email: string;
  redirectTo: string;
}

type DomAuthHandler<T> = (input: T) => Promise<DomAuthResult>;

export const domAuthMock: {
  signUpImpl: DomAuthHandler<DomSignUpInput>;
  signUpCalls: DomSignUpInput[];
  resetPasswordImpl: DomAuthHandler<DomResetPasswordInput>;
  requestPasswordResetImpl: DomAuthHandler<DomRequestPasswordResetInput>;
} = {
  signUpImpl: async () => ({ error: null }),
  signUpCalls: [],
  resetPasswordImpl: async () => ({ error: null }),
  requestPasswordResetImpl: async () => ({ error: null }),
};

export const domAuthModule = {
  signUp: {
    email: (input: DomSignUpInput): Promise<DomAuthResult> => {
      domAuthMock.signUpCalls.push(input);
      return domAuthMock.signUpImpl(input);
    },
  },
  resetPassword: (input: DomResetPasswordInput): Promise<DomAuthResult> =>
    domAuthMock.resetPasswordImpl(input),
  requestPasswordReset: (input: DomRequestPasswordResetInput): Promise<DomAuthResult> =>
    domAuthMock.requestPasswordResetImpl(input),
};
