import { skills } from './curriculum.mjs';

export const byId = Object.fromEntries(skills.map(skill => [skill.id, skill]));
export const themes = {
  quest: 'Skill Quest',
  stars: 'Constellation Academy',
  metro: 'Knowledge Metro',
};

export function statusOf(id, completed) {
  if (completed.has(id)) return 'mastered';
  return byId[id].requires.every(([dependency]) => completed.has(dependency)) ? 'ready' : 'locked';
}

export function routeTo(goal, completed) {
  const visited = new Set();
  const route = [];
  function visit(id) {
    if (visited.has(id) || completed.has(id) || !Object.hasOwn(byId, id)) return;
    visited.add(id);
    for (const [dependency] of byId[id].requires) visit(dependency);
    route.push(id);
  }
  visit(goal);
  return route;
}

export function restore(raw) {
  let saved;
  try {
    saved = JSON.parse(raw);
  } catch {
    saved = null;
  }
  const theme = Object.hasOwn(themes, saved?.theme) ? saved.theme : 'quest';
  const completed = Array.isArray(saved?.completed)
    ? [...new Set(saved.completed.filter(id => typeof id === 'string' && Object.hasOwn(byId, id)))]
    : [];
  return { theme, completed };
}
