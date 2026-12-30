// Projets gardés dans le navigateur (localStorage).
import { normalizeProject } from './model.js';
const KEY = 'boucle:projet:', LAST = 'boucle:dernier';

export function saveProject(p) {
  localStorage.setItem(KEY + p.id, JSON.stringify({ ...p, savedAt: Date.now() }));
  localStorage.setItem(LAST, p.id);
}
export function loadProject(id) {
  try { return normalizeProject(JSON.parse(localStorage.getItem(KEY + id))); } catch { return null; }
}
export const loadLast = () => loadProject(localStorage.getItem(LAST));
export const deleteProject = (id) => localStorage.removeItem(KEY + id);
export function listProjects() {
  return Object.keys(localStorage).filter((k) => k.startsWith(KEY)).map((k) => {
    try { const { id, name, savedAt } = JSON.parse(localStorage.getItem(k)); return { id, name: String(name), savedAt: savedAt || 0 }; } catch { return null; }
  }).filter((p) => p?.id).sort((a, b) => b.savedAt - a.savedAt);
}
