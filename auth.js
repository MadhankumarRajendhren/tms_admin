/**
 * auth.js — Authentication guards and helpers
 * ─────────────────────────────────────────────
 * Import this at the top of any protected page.
 * Call requireAuth() to redirect unauthenticated visitors to login.html
 */

import { supabase } from './supabase.js';

/** Redirect to login if not authenticated. Returns session if valid. */
export async function requireAuth() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    window.location.href = 'login.html';
    return null;
  }
  return session;
}

/** Sign in with email + password. Returns { session, error }. */
export async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  return { session: data?.session ?? null, error };
}

/** Sign out and redirect to login. */
export async function signOut() {
  await supabase.auth.signOut();
  window.location.href = 'login.html';
}

/** Get the currently signed-in user object, or null. */
export async function getCurrentUser() {
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}
