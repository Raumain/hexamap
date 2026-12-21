import { PASSWORD_MIN_LENGTH } from '@hexamap/shared';

/**
 * Les libellés des écrans « Mot de passe oublié » et « Réinitialisation ».
 * Les clés sont anglaises, les valeurs françaises, et aucune phrase n’est
 * écrite dans les composants.
 */
export const PASSWORD_RESET = {
  forgot: {
    eyebrow: 'SALLE XI · LE SEUIL',
    title: 'Mot de passe oublié',
    description:
      'Indiquez l’adresse de votre compte : si elle correspond à un compte, un lien de réinitialisation vous sera envoyé.',
    emailLabel: 'Adresse e-mail',
    emailPlaceholder: 'prenom@exemple.fr',
    emailRequired: 'Adresse e-mail requise.',
    emailInvalid: 'Adresse e-mail invalide.',
    submit: 'Envoyer le lien de réinitialisation',
    linkLabel: 'Mot de passe oublié ?',
    success:
      'Si un compte correspond à cette adresse, un courriel contenant un lien de réinitialisation vient d’être envoyé.',
    disabled:
      'La réinitialisation du mot de passe est momentanément indisponible : aucun courriel ne peut être envoyé pour le moment. Réessayez plus tard.',
    genericError: 'La demande n’a pas pu aboutir. Réessayez plus tard.',
    backToLogin: 'Retour à la connexion',
  },
  reset: {
    eyebrow: 'SALLE XI · LE SEUIL',
    title: 'Nouveau mot de passe',
    description: 'Choisissez un nouveau mot de passe pour votre compte.',
    newLabel: 'Nouveau mot de passe',
    confirmLabel: 'Confirmation du nouveau mot de passe',
    tooShort: `Le mot de passe doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères.`,
    mismatch: 'Les deux saisies ne correspondent pas.',
    submit: 'Réinitialiser le mot de passe',
    success: 'Votre mot de passe a été réinitialisé. Vous pouvez maintenant vous connecter.',
    invalidTitle: 'Lien invalide ou expiré',
    invalidDescription:
      'Ce lien de réinitialisation est invalide ou a expiré. Demandez-en un nouveau.',
    genericError: 'La réinitialisation n’a pas pu aboutir. Réessayez plus tard.',
    requestNew: 'Demander un nouveau lien',
    loginLink: 'Se connecter',
    backToLogin: 'Retour à la connexion',
  },
} as const;
