/**
 * app.js — Dashboard application logic
 * ──────────────────────────────────────
 * Handles: stats, project CRUD, search/filter, image upload UI,
 * edit modal, delete confirm, toast notifications.
 *
 * Loaded as type="module" from dashboard.html
 */

import { requireAuth, signOut, getCurrentUser } from './auth.js';
import { fetchProjects, insertProject, updateProject, deleteProject } from './supabase.js';
import { uploadMultiple } from './cloudinary.js';

// ─── STATE ──────────────────────────────────────────────────────────────────
let allProjects = [];        // master list, always in sync with DB
let editingId   = null;      // uuid of project being edited, or null for add
let pendingFiles = [];       // File[] selected but not yet uploaded (edit mode)
let existingImgUrls = [];    // Cloudinary URLs already on the project (edit mode)

// ─── BOOT ────────────────────────────────────────────────────────────────────
async function init() {
  // Guard: redirect to login if not authenticated
  const session = await requireAuth();
  if (!session) return;

  // Show user email in sidebar
  const user = await getCurrentUser();
  document.getElementById('user-email').textContent = user?.email ?? 'Admin';
  document.getElementById('user-avatar').textContent = (user?.email?.[0] ?? 'A').toUpperCase();

  // Wire static UI
  document.getElementById('btn-sign-out').addEventListener('click', signOut);
  document.getElementById('btn-add-project').addEventListener('click', openAddModal);
  document.getElementById('btn-add-project-empty').addEventListener?.('click', openAddModal);
  document.getElementById('project-form').addEventListener('submit', handleFormSubmit);
  document.getElementById('btn-cancel-form').addEventListener('click', closeModal);
  document.getElementById('modal-overlay').addEventListener('click', closeModal);
  document.getElementById('search-input').addEventListener('input', applyFilters);
  document.getElementById('filter-category').addEventListener('change', applyFilters);
  document.getElementById('filter-status').addEventListener('change', applyFilters);
  document.getElementById('filter-featured').addEventListener('change', applyFilters);
  document.getElementById('file-input').addEventListener('change', handleFileSelect);
  document.getElementById('drop-zone').addEventListener('dragover', onDragOver);
  document.getElementById('drop-zone').addEventListener('dragleave', onDragLeave);
  document.getElementById('drop-zone').addEventListener('drop', onDrop);
  document.getElementById('drop-zone').addEventListener('click', () => document.getElementById('file-input').click());
  document.getElementById('btn-confirm-delete').addEventListener('click', confirmDeleteAction);
  document.getElementById('btn-cancel-delete').addEventListener('click', closeDeleteConfirm);
  document.getElementById('delete-overlay').addEventListener('click', closeDeleteConfirm);

  // Sidebar nav links
  document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', () => {
      const view = link.dataset.view;
      switchView(view);
    });
  });

  // Mobile sidebar toggle
  document.getElementById('btn-sidebar-toggle')?.addEventListener('click', toggleSidebar);

  // Load data
  await loadProjects();
}

// ─── DATA LAYER ──────────────────────────────────────────────────────────────
async function loadProjects() {
  showLoading(true);
  try {
    allProjects = await fetchProjects();
    renderStats();
    renderTable(allProjects);
  } catch (err) {
    showToast('Failed to load projects: ' + err.message, 'error');
  } finally {
    showLoading(false);
  }
}

// ─── STATS CARDS ─────────────────────────────────────────────────────────────
function renderStats() {
  const total     = allProjects.length;
  const ongoing   = allProjects.filter(p => p.status === 'Ongoing').length;
  const completed = allProjects.filter(p => p.status === 'Completed').length;
  const featured  = allProjects.filter(p => p.featured).length;

  animateCount('stat-total',     total);
  animateCount('stat-ongoing',   ongoing);
  animateCount('stat-completed', completed);
  animateCount('stat-featured',  featured);
}

function animateCount(id, target) {
  const el = document.getElementById(id);
  if (!el) return;
  let cur = 0;
  const step = Math.max(1, Math.ceil(target / 30));
  const t = setInterval(() => {
    cur = Math.min(cur + step, target);
    el.textContent = cur;
    if (cur >= target) clearInterval(t);
  }, 25);
}

// ─── TABLE ───────────────────────────────────────────────────────────────────
function renderTable(projects) {
  const tbody = document.getElementById('projects-tbody');
  const empty = document.getElementById('empty-state');

  if (!projects.length) {
    tbody.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');
  tbody.innerHTML = projects.map(p => tableRow(p)).join('');

  // Wire edit/delete buttons
  tbody.querySelectorAll('.btn-edit').forEach(btn => {
    btn.addEventListener('click', () => openEditModal(btn.dataset.id));
  });
  tbody.querySelectorAll('.btn-delete').forEach(btn => {
    btn.addEventListener('click', () => openDeleteConfirm(btn.dataset.id, btn.dataset.title));
  });
}

function tableRow(p) {
  const thumb = p.images?.[0]
    ? `<img src="${p.images[0]}" alt="${esc(p.title)}" class="w-12 h-12 object-cover rounded-lg">`
    : `<div class="w-12 h-12 rounded-lg bg-slate-700 flex items-center justify-center text-xl">🏗️</div>`;

  const statusClass = p.status === 'Completed'
    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
    : 'bg-amber-500/15 text-amber-400 border border-amber-500/30';

  const featuredBadge = p.featured
    ? `<span class="ml-1 text-xs bg-yellow-500/20 text-yellow-400 border border-yellow-500/30 px-1.5 py-0.5 rounded-full">★</span>`
    : '';

  const date = p.completion_date
    ? new Date(p.completion_date).toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' })
    : '—';

  return `
    <tr class="border-b border-slate-700/50 hover:bg-slate-700/30 transition-colors">
      <td class="px-4 py-3">${thumb}</td>
      <td class="px-4 py-3">
        <div class="font-semibold text-slate-100 text-sm">${esc(p.title)}${featuredBadge}</div>
        <div class="text-xs text-slate-400 mt-0.5">${esc(p.client_name || '—')}</div>
      </td>
      <td class="px-4 py-3 text-sm text-slate-300">${esc(p.category || '—')}</td>
      <td class="px-4 py-3 text-sm text-slate-300">${esc(p.location || '—')}</td>
      <td class="px-4 py-3">
        <span class="text-xs font-semibold px-2.5 py-1 rounded-full ${statusClass}">${esc(p.status)}</span>
      </td>
      <td class="px-4 py-3 text-sm text-slate-400">${date}</td>
      <td class="px-4 py-3">
        <div class="flex gap-2">
          <button class="btn-edit px-3 py-1.5 text-xs font-semibold bg-blue-500/20 text-blue-400 border border-blue-500/30 rounded-lg hover:bg-blue-500/30 transition-colors" data-id="${p.id}">✏️ Edit</button>
          <button class="btn-delete px-3 py-1.5 text-xs font-semibold bg-red-500/20 text-red-400 border border-red-500/30 rounded-lg hover:bg-red-500/30 transition-colors" data-id="${p.id}" data-title="${esc(p.title)}">🗑️ Delete</button>
        </div>
      </td>
    </tr>`;
}

// ─── SEARCH & FILTER ─────────────────────────────────────────────────────────
function applyFilters() {
  const q        = document.getElementById('search-input').value.toLowerCase();
  const category = document.getElementById('filter-category').value;
  const status   = document.getElementById('filter-status').value;
  const featured = document.getElementById('filter-featured').value;

  const filtered = allProjects.filter(p => {
    const matchQ = !q || [p.title, p.location, p.category, p.status]
      .some(f => (f || '').toLowerCase().includes(q));
    const matchCat  = !category || p.category === category;
    const matchStat = !status   || p.status   === status;
    const matchFeat = featured === '' || String(p.featured) === featured;
    return matchQ && matchCat && matchStat && matchFeat;
  });

  renderTable(filtered);
}

// ─── MODAL: ADD / EDIT ───────────────────────────────────────────────────────
function openAddModal() {
  editingId = null;
  existingImgUrls = [];
  pendingFiles = [];
  document.getElementById('project-form').reset();
  document.getElementById('modal-title').textContent = 'Add New Project';
  document.getElementById('btn-submit-form').textContent = 'Save Project';
  renderImagePreviews();
  openModal();
}

function openEditModal(id) {
  const p = allProjects.find(x => x.id === id);
  if (!p) return;
  editingId = id;
  existingImgUrls = [...(p.images || [])];
  pendingFiles = [];

  document.getElementById('modal-title').textContent = 'Edit Project';
  document.getElementById('btn-submit-form').textContent = 'Update Project';

  // Populate fields
  const f = document.getElementById('project-form');
  f.title.value           = p.title          || '';
  f.category.value        = p.category       || '';
  f.location.value        = p.location       || '';
  f.description.value     = p.description    || '';
  f.status.value          = p.status         || 'Ongoing';
  f.client_name.value     = p.client_name    || '';
  f.completion_date.value = p.completion_date || '';
  f.featured.value        = String(p.featured ?? false);

  renderImagePreviews();
  openModal();
}

function openModal() {
  document.getElementById('project-modal').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  document.getElementById('project-modal').classList.add('hidden');
  document.body.style.overflow = '';
  editingId = null;
  pendingFiles = [];
  existingImgUrls = [];
}

// ─── FORM SUBMIT ─────────────────────────────────────────────────────────────
async function handleFormSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('btn-submit-form');
  btn.disabled = true;
  btn.textContent = 'Saving…';

  try {
    // 1. Upload new images if any
    let newUrls = [];
    if (pendingFiles.length) {
      showUploadProgress(true);
      newUrls = await uploadMultiple(
        pendingFiles,
        (pct) => setProgressBar(pct),
        (i, url) => { /* per-file done */ }
      );
      showUploadProgress(false);
    }

    const allImages = [...existingImgUrls, ...newUrls];

    // 2. Build payload from form
    const f = document.getElementById('project-form');
    const payload = {
      title:           f.title.value.trim(),
      category:        f.category.value,
      location:        f.location.value.trim(),
      description:     f.description.value.trim(),
      status:          f.status.value,
      client_name:     f.client_name.value.trim(),
      completion_date: f.completion_date.value || null,
      featured:        f.featured.value === 'true',
      images:          allImages,
    };

    // 3. Validate
    if (!payload.title) { showToast('Project title is required.', 'error'); return; }

    // 4. Save
    if (editingId) {
      await updateProject(editingId, payload);
      showToast('Project updated successfully! ✅', 'success');
    } else {
      await insertProject(payload);
      showToast('Project added successfully! ✅', 'success');
    }

    closeModal();
    await loadProjects();

  } catch (err) {
    showToast('Error: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = editingId ? 'Update Project' : 'Save Project';
  }
}

// ─── IMAGE HANDLING ──────────────────────────────────────────────────────────
function handleFileSelect(e) {
  addFiles(Array.from(e.target.files));
  e.target.value = ''; // reset so same file can be re-selected
}

function onDragOver(e) { e.preventDefault(); document.getElementById('drop-zone').classList.add('border-blue-500','bg-blue-500/5'); }
function onDragLeave()  { document.getElementById('drop-zone').classList.remove('border-blue-500','bg-blue-500/5'); }
function onDrop(e) {
  e.preventDefault();
  onDragLeave();
  addFiles(Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('image/')));
}

function addFiles(files) {
  files.filter(f => f.type.startsWith('image/')).forEach(f => pendingFiles.push(f));
  renderImagePreviews();
}

function renderImagePreviews() {
  const grid = document.getElementById('image-preview-grid');
  const existing = existingImgUrls.map((url, i) => `
    <div class="relative group aspect-square">
      <img src="${url}" class="w-full h-full object-cover rounded-xl" alt="Project photo">
      <button type="button" onclick="removeExistingImage(${i})"
        class="absolute top-1.5 right-1.5 w-6 h-6 bg-red-500 rounded-full text-white text-xs flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg">✕</button>
      <div class="absolute bottom-0 left-0 right-0 text-center text-xs text-white bg-black/50 rounded-b-xl py-0.5">Uploaded</div>
    </div>`).join('');

  const pending = pendingFiles.map((f, i) => {
    const url = URL.createObjectURL(f);
    return `
      <div class="relative group aspect-square">
        <img src="${url}" class="w-full h-full object-cover rounded-xl" alt="">
        <button type="button" onclick="removePendingImage(${i})"
          class="absolute top-1.5 right-1.5 w-6 h-6 bg-red-500 rounded-full text-white text-xs flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg">✕</button>
        <div class="absolute bottom-0 left-0 right-0 text-center text-xs text-white bg-amber-600/80 rounded-b-xl py-0.5">Pending</div>
      </div>`;
  }).join('');

  grid.innerHTML = existing + pending;
}

window.removeExistingImage = (i) => { existingImgUrls.splice(i, 1); renderImagePreviews(); };
window.removePendingImage  = (i) => { pendingFiles.splice(i, 1); renderImagePreviews(); };

// ─── UPLOAD PROGRESS ─────────────────────────────────────────────────────────
function showUploadProgress(show) {
  document.getElementById('upload-progress-wrap').classList.toggle('hidden', !show);
}
function setProgressBar(pct) {
  document.getElementById('upload-progress-bar').style.width = pct + '%';
  document.getElementById('upload-progress-text').textContent = pct + '%';
}

// ─── DELETE CONFIRM ──────────────────────────────────────────────────────────
let pendingDeleteId = null;

function openDeleteConfirm(id, title) {
  pendingDeleteId = id;
  document.getElementById('delete-project-name').textContent = `"${title}"`;
  document.getElementById('delete-confirm-modal').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeDeleteConfirm() {
  pendingDeleteId = null;
  document.getElementById('delete-confirm-modal').classList.add('hidden');
  document.body.style.overflow = '';
}

async function confirmDeleteAction() {
  if (!pendingDeleteId) return;
  const btn = document.getElementById('btn-confirm-delete');
  btn.disabled = true;
  btn.textContent = 'Deleting…';
  try {
    await deleteProject(pendingDeleteId);
    showToast('Project deleted.', 'success');
    closeDeleteConfirm();
    await loadProjects();
  } catch (err) {
    showToast('Delete failed: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Delete';
  }
}

// ─── VIEW SWITCHING ──────────────────────────────────────────────────────────
function switchView(view) {
  document.querySelectorAll('.view-panel').forEach(el => el.classList.add('hidden'));
  document.querySelectorAll('.nav-link').forEach(el => el.classList.remove('nav-active'));

  const panel = document.getElementById('view-' + view);
  if (panel) panel.classList.remove('hidden');

  const link = document.querySelector(`.nav-link[data-view="${view}"]`);
  if (link) link.classList.add('nav-active');

  // Close sidebar on mobile after nav
  if (window.innerWidth < 1024) closeSidebar();
}

function toggleSidebar() {
  const sb = document.getElementById('sidebar');
  sb.classList.toggle('-translate-x-full');
}
function closeSidebar() {
  document.getElementById('sidebar').classList.add('-translate-x-full');
}

// ─── TOAST ───────────────────────────────────────────────────────────────────
function showToast(message, type = 'success') {
  const wrap = document.getElementById('toast-wrap');
  const t = document.createElement('div');
  const colors = {
    success: 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300',
    error:   'bg-red-500/20 border-red-500/40 text-red-300',
    info:    'bg-blue-500/20 border-blue-500/40 text-blue-300',
  };
  t.className = `flex items-center gap-3 px-4 py-3 rounded-xl border text-sm font-medium shadow-xl backdrop-blur-sm transition-all duration-300 translate-y-4 opacity-0 ${colors[type] || colors.info}`;
  t.innerHTML = `<span>${type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️'}</span><span>${esc(message)}</span>`;
  wrap.appendChild(t);
  requestAnimationFrame(() => { t.classList.remove('translate-y-4','opacity-0'); });
  setTimeout(() => {
    t.classList.add('translate-y-4','opacity-0');
    setTimeout(() => t.remove(), 300);
  }, 3800);
}

// ─── LOADING ─────────────────────────────────────────────────────────────────
function showLoading(show) {
  document.getElementById('table-loading').classList.toggle('hidden', !show);
  document.getElementById('projects-table-wrap').classList.toggle('hidden', show);
}

// ─── UTILITIES ───────────────────────────────────────────────────────────────
function esc(s) {
  if (s == null) return '';
  return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}

// ─── BOOT ────────────────────────────────────────────────────────────────────
init();
