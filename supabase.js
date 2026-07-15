/**
 * supabase.js — Supabase client initialisation
 * ─────────────────────────────────────────────
 * Replace YOUR_SUPABASE_URL and YOUR_SUPABASE_ANON_KEY with the
 * values from: Supabase Dashboard → Settings → API
 *
 * SQL to run once in Supabase SQL Editor:
 *
 *   create table projects (
 *     id            uuid primary key default gen_random_uuid(),
 *     title         text not null,
 *     category      text,
 *     location      text,
 *     description   text,
 *     status        text default 'Ongoing',
 *     client_name   text,
 *     completion_date date,
 *     featured      boolean default false,
 *     images        text[] default '{}',
 *     created_at    timestamptz default now()
 *   );
 *
 *   -- Enable Row Level Security then allow public read + auth write
 *   alter table projects enable row level security;
 *   create policy "Public read" on projects for select using (true);
 *   create policy "Auth write" on projects for all using (auth.role() = 'authenticated');
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// ─── 🔧 PASTE YOUR VALUES HERE ───────────────────────────────────────────────
const SUPABASE_URL  = 'https://puajhldunbhivfxegdvv.supabase.co/rest/v1/';
const SUPABASE_ANON = 'sb_publishable_ur8nZ6E45m5bJySXJ_SKdA_vUBMj0YH';
// ─────────────────────────────────────────────────────────────────────────────

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON);

/** Fetch all projects, newest first */
export async function fetchProjects() {
  const { data, error } = await supabase
    .from('projects')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

/** Fetch projects filtered (used by public site) */
export async function fetchProjectsBy({ status, featured } = {}) {
  let q = supabase.from('projects').select('*').order('created_at', { ascending: false });
  if (status)   q = q.eq('status', status);
  if (featured !== undefined) q = q.eq('featured', featured);
  const { data, error } = await q;
  if (error) throw error;
  return data;
}

/** Insert a new project */
export async function insertProject(payload) {
  const { data, error } = await supabase.from('projects').insert([payload]).select().single();
  if (error) throw error;
  return data;
}

/** Update an existing project */
export async function updateProject(id, payload) {
  const { data, error } = await supabase.from('projects').update(payload).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

/** Delete a project by id */
export async function deleteProject(id) {
  const { error } = await supabase.from('projects').delete().eq('id', id);
  if (error) throw error;
}
