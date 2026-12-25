// Supabase's auth messages are in English: map its error codes to ours.
const MESSAGES: Record<string, string> = {
  invalid_credentials: "Email ou mot de passe incorrect.",
  email_not_confirmed: "Confirmez d'abord votre adresse avec le lien reçu par email.",
  user_already_exists: "Un compte existe déjà avec cet email. Connectez-vous.",
  email_exists: "Un compte existe déjà avec cet email. Connectez-vous.",
  weak_password: "Ce mot de passe est trop simple. Choisissez-en un plus long.",
  same_password: "Choisissez un mot de passe différent de l'ancien.",
  email_address_invalid: "Cette adresse email n'est pas valide.",
  over_email_send_rate_limit: "Trop d'emails envoyés. Réessayez dans quelques minutes.",
  over_request_rate_limit: "Trop de tentatives. Réessayez dans quelques minutes.",
};

export function authErrorMessage(error: { code?: string }): string {
  return (
    MESSAGES[error.code ?? ""] ?? "Une erreur est survenue. Réessayez dans quelques instants."
  );
}

// An expired or already used email link comes back with an error in the URL.
export function hasAuthError(url: string): boolean {
  const { search, hash } = new URL(url);
  return [search, hash.replace(/^#/, "?")].some((part) => new URLSearchParams(part).has("error"));
}
