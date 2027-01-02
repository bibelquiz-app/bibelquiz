import { SUPABASE_KEY, SUPABASE_URL } from './config.js';
import { createClient } from './vendor/supabase.js';

/** Adresse der App ohne Raute, z. B. https://name.github.io/bibelquiz/ */
export const BASE = location.origin + location.pathname;

// Woher kommt der Aufruf? Muss vor createClient gelesen werden, denn das räumt die Adresse auf.
const arrival = new URLSearchParams(location.hash.slice(1));
export const arrivedWith = arrival.get('error_code') || arrival.get('error') ? 'error' : arrival.get('type');

const { auth, rpc: call } = (() => {
  const client = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { flowType: 'implicit' } });
  return { auth: client.auth, rpc: (name, args) => client.rpc(name, args) };
})();

const MESSAGES = {
  invalid_credentials: 'E-Mail-Adresse oder Passwort stimmt nicht.',
  email_not_confirmed: 'Bitte bestätige zuerst deine E-Mail-Adresse über den Link, den wir dir geschickt haben.',
  user_already_exists: 'Zu dieser E-Mail-Adresse gibt es schon ein Konto.',
  email_exists: 'Zu dieser E-Mail-Adresse gibt es schon ein Konto.',
  email_address_invalid: 'Bitte gib eine gültige E-Mail-Adresse ein.',
  validation_failed: 'Bitte gib eine gültige E-Mail-Adresse ein.',
  email_address_not_authorized: 'An diese Adresse können wir noch keine E-Mails schicken.',
  over_email_send_rate_limit: 'Gerade können keine weiteren E-Mails verschickt werden. Bitte versuche es in einer Stunde noch einmal.',
  over_request_rate_limit: 'Zu viele Versuche. Bitte warte ein paar Minuten.',
  weak_password: 'Dieses Passwort ist zu unsicher. Bitte wähle ein längeres.',
  same_password: 'Das ist dein bisheriges Passwort. Bitte wähle ein neues.',
  signup_disabled: 'Neue Anmeldungen sind gerade nicht möglich.',
};
// Safari nennt es „Load failed“, Chrome „Failed to fetch“, Firefox „NetworkError“.
const isOffline = (error) => !error.status && (error.name === 'AuthRetryableFetchError' || /fetch|load failed|network/i.test(error.message ?? ''));
function check({ data, error }) {
  if (!error) return data;
  // Die Bibliothek meldet auch Serverfehler (Status 5xx) als "RetryableFetchError"; nur ohne Status fehlt wirklich die Verbindung.
  const offline = isOffline(error);
  const mailFailed = error.status === 504 || /sending .*email/i.test(error.message ?? '');
  const text = error.code === 'P0001' ? error.message : MESSAGES[error.code]
    ?? (offline ? 'Keine Verbindung. Bitte prüfe dein Internet.'
      : mailFailed ? 'Die E-Mail konnte nicht verschickt werden. Bitte versuche es später noch einmal.'
        : 'Da ist etwas schiefgelaufen. Bitte versuche es noch einmal.');
  if (error.code !== 'P0001' && !MESSAGES[error.code]) console.error(error);
  throw Object.assign(new Error(text), { code: error.code, login: error.hint === 'login' || error.code === 'PGRST301' || error.code === 'PGRST303' });
}

/** Ruft eine Funktion der Datenbank auf (siehe supabase/datenbank.sql, Abschnitt "Schnittstelle"). */
export const rpc = async (name, args) => {
  const start = performance.now();
  const result = await call(name, args);
  if (name !== 'count_use') watch.call?.(name, start, result.error && (isOffline(result.error) ? 'keine Verbindung' : result.error.code));
  return check(result);
};
/** Hier hängt sich zaehlen.js ein, um Fehler und Wartezeiten zu zählen. */
export const watch = {};

/** Ist auf diesem Gerät jemand angemeldet? */
export const signedIn = async () => !!(await auth.getSession()).data.session;
/** Angemeldeter Spieler oder null. */
export async function loadUser() {
  const { data } = await auth.getSession();
  if (!data.session) return null;
  try {
    return { ...await rpc('get_me'), email: data.session.user.email, hasApp: data.session.user.user_metadata?.app === true };
  } catch (e) {
    if (!e.login) throw e;
    await auth.signOut({ scope: 'local' });
    return null;
  }
}
/** Liefert true, wenn man sofort angemeldet ist, und false, wenn erst die E-Mail bestätigt werden muss. */
export async function register({ name, email, password }) {
  name = name.trim().normalize('NFC');
  if (!/^[\p{L}\p{N}._-]{3,20}$/u.test(name)) throw new Error('Der Name braucht 3 bis 20 Zeichen: Buchstaben, Ziffern, Punkt, Binde- oder Unterstrich.');
  if (!await rpc('name_available', { p_name: name })) throw new Error('Dieser Name ist schon vergeben oder enthält ungewöhnliche Zeichen.');
  const { user, session } = check(await auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: BASE } }));
  if (!session && user?.identities?.length === 0) throw new Error(MESSAGES.user_already_exists);
  return !!session;
}
export const login = async ({ email, password }) => { check(await auth.signInWithPassword({ email, password })); };
export const logout = () => auth.signOut({ scope: 'local' });
export const resend = async (email) => { check(await auth.resend({ type: 'signup', email, options: { emailRedirectTo: BASE } })); };
export const forgot = async ({ email }) => { check(await auth.resetPasswordForEmail(email, { redirectTo: BASE })); };
/** Merkt im Konto, dass die App auf einem Startbildschirm liegt. Im Browser lässt sich das sonst nicht erkennen. */
export const rememberApp = async () => { check(await auth.updateUser({ data: { app: true } })); };
export const setPassword = async (password) => { check(await auth.updateUser({ password })); };
export async function changeEmail(oldEmail, { email, password }) {
  await login({ email: oldEmail, password });
  check(await auth.updateUser({ email }, { emailRedirectTo: BASE }));
}
export async function deleteAccount(email, { password }) {
  await login({ email, password });
  await rpc('delete_account');
  await logout();
}
