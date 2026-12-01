import { skills, stages, tracks } from './curriculum.mjs';
import { byId, restore, routeTo, statusOf, themes } from './model.mjs';
import { diagramCaption, drawDiagram } from './diagrams.mjs';

const $ = id => document.getElementById(id);
const root = document.documentElement;
const map = $('map');
const world = $('map-world');
const space = $('map-space');
const nodes = $('nodes');
const canvas = $('connections');
const detail = $('detail');
const storageKey = 'learning-atlas-v1';
const sorted = [...skills].sort((a, b) => a.tier - b.tier || a.title.localeCompare(b.title));
const labels = { mastered: 'Mastered', ready: 'Ready to learn', locked: 'Prerequisites ahead' };
const headlines = {
  quest: 'Chart your own course.',
  stars: 'Connect the stars.',
  metro: 'Find your next stop.',
};
const dependents = Object.fromEntries(skills.map(skill =>
  [skill.id, sorted.filter(next => next.requires.some(([id]) => id === skill.id))]));
let rawSave;
try {
  rawSave = localStorage.getItem(storageKey);
} catch {
  rawSave = null;
}
const saved = restore(rawSave);
const completed = new Set(saved.completed);
let theme = saved.theme;
let selected = completed.size ? sorted.find(skill => statusOf(skill.id, completed) === 'ready')?.id ?? 'numbers' : 'numbers';
let filter = 'all';
let query = '';
let goal = '';
let zoom = 1;
let geometry;
let route = [];
let drag = null;
let routeExpanded = false;

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ theme, completed: [...completed] }));
  } catch {
    document.querySelector('footer span').textContent = 'Progress can be used for this session only.';
  }
}

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function button(text, className, handler) {
  const element = make('button', className, text);
  element.type = 'button';
  element.addEventListener('click', handler);
  return element;
}

function palette(name) {
  return getComputedStyle(root).getPropertyValue('--' + name).trim();
}

function layout() {
  const step = theme === 'metro' ? 197 : 192;
  const left = 30;
  const bands = [40, 235, 425, 588];
  const positions = {};
  const headings = [];
  for (const [i, track] of Object.keys(tracks).entries()) {
    const band = bands[i];
    headings.push({ title: tracks[track].name, track, x: left, y: band });
    for (let tier = 0; tier < stages.length; tier++) {
      const group = skills.filter(skill => skill.track === track && skill.tier === tier);
      group.forEach((skill, index) => {
        const x = left + tier * step + (theme === 'stars' ? ((tier * 7 + i * 11) % 23) : 0);
        const y = band + 31 + index * 51 + (theme === 'stars' ? (tier + i) % 2 * 9 : 0);
        positions[skill.id] = { x, y };
      });
    }
  }
  stages.forEach((title, i) => headings.push({ title, x: left + i * step, y: 7 }));
  return { positions, headings, bands, width: left + stages.length * step + 10, height: 690 };
}

function visible(skill) {
  const matchesTrack = filter === 'all' || skill.track === filter;
  const matchesQuery = !query || (skill.title + ' ' + tracks[skill.track].name + ' ' + skill.summary).toLowerCase().includes(query);
  return matchesTrack && matchesQuery;
}

const nodeButtons = new Map();
for (const skill of sorted) {
  const item = button('', 'skill-node track-' + skill.track, () => selectSkill(skill.id, { revealDetail: true }));
  item.append(make('span', 'node-mark'), make('span', '', skill.title));
  item.firstChild.setAttribute('aria-hidden', 'true');
  item.dataset.id = skill.id;
  nodes.append(item);
  nodeButtons.set(skill.id, item);
}

function buildMap() {
  geometry = layout();
  world.style.width = geometry.width + 'px';
  world.style.height = geometry.height + 'px';
  $('map-labels').replaceChildren(...geometry.headings.map(({ title, track, x, y }) => {
    const label = make('div', 'map-label' + (track ? ' lane-tag track-' + track : ''), title);
    label.style.left = x + 'px';
    label.style.top = y + 'px';
    return label;
  }));
  for (const [id, item] of nodeButtons) {
    const { x, y } = geometry.positions[id];
    item.style.left = x + 'px';
    item.style.top = y + 'px';
  }
  resizeMap(zoom, false);
}

function relatedTo() {
  return new Set([...byId[selected].requires.map(([id]) => id), ...dependents[selected].map(skill => skill.id)]);
}

function drawConnections(routeSet) {
  const { width, height, positions, bands } = geometry;
  const density = Math.min(devicePixelRatio || 1, 2);
  canvas.width = width * density;
  canvas.height = height * density;
  canvas.style.width = width + 'px';
  canvas.style.height = height + 'px';
  const ctx = canvas.getContext('2d');
  ctx.scale(density, density);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.strokeStyle = palette('border') + '85';
  for (const band of bands.slice(1)) {
    ctx.beginPath();
    ctx.moveTo(18, band - 8);
    ctx.lineTo(width - 18, band - 8);
    ctx.stroke();
  }

  const accent = palette('accent');
  const colors = Object.fromEntries(Object.keys(tracks).map(track => [track, palette(track)]));
  const edges = [];
  for (const skill of skills) {
    if (!visible(skill)) continue;
    for (const [id] of skill.requires) {
      const from = byId[id];
      if (!visible(from)) continue;
      const focused = skill.id === selected || id === selected;
      const onRoute = routeSet.has(skill.id) && routeSet.has(id);
      edges.push({ from, skill, focused, onRoute });
    }
  }
  edges.sort((a, b) => Number(a.focused || a.onRoute) - Number(b.focused || b.onRoute));
  for (const { from, skill, focused, onRoute } of edges) {
    const a = positions[from.id];
    const b = positions[skill.id];
    const x = a.x + 147;
    const y = a.y + 24;
    const x2 = b.x - 4;
    const y2 = b.y + 24;
    const bridge = from.track !== skill.track;
    const highlight = focused || onRoute;
    const mid = x + Math.min(25, (x2 - x) / 2);
    ctx.strokeStyle = onRoute ? accent : bridge ? accent : colors[skill.track];
    ctx.fillStyle = ctx.strokeStyle;
    ctx.globalAlpha = highlight ? .96 : theme === 'metro' ? .57 : .36;
    ctx.lineWidth = theme === 'metro' ? (highlight ? 4 : 2.8) : (highlight ? 2.6 : 1.5);
    ctx.setLineDash(bridge ? [5, 5] : []);
    ctx.beginPath();
    ctx.moveTo(x, y);
    if (theme === 'quest') {
      ctx.bezierCurveTo(mid + 15, y, mid - 10, y2, x2, y2);
    } else if (theme === 'metro') {
      const diagonal = Math.min(Math.abs(y2 - y), x2 - x - 15);
      ctx.lineTo(mid - 7, y);
      ctx.lineTo(mid - 7 + diagonal, y + Math.sign(y2 - y) * diagonal);
      ctx.lineTo(mid - 7 + diagonal, y2);
      ctx.lineTo(x2, y2);
    } else {
      ctx.lineTo(x2, y2);
    }
    ctx.stroke();
    if (highlight) {
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(x2 + 3, y2);
      ctx.lineTo(x2 - 4, y2 - 4);
      ctx.lineTo(x2 - 4, y2 + 4);
      ctx.fill();
    }
  }
}

function refreshMap() {
  const related = relatedTo();
  const routeSet = new Set(route);
  let count = 0;
  for (const skill of sorted) {
    const item = nodeButtons.get(skill.id);
    const status = statusOf(skill.id, completed);
    item.hidden = !visible(skill);
    if (!item.hidden) count++;
    item.classList.toggle('selected', skill.id === selected);
    item.classList.toggle('related', related.has(skill.id));
    item.classList.toggle('on-route', routeSet.has(skill.id));
    item.classList.toggle('dim', Boolean(goal) && !routeSet.has(skill.id) && skill.id !== selected);
    item.classList.toggle('mastered', status === 'mastered');
    item.classList.toggle('locked', status === 'locked');
    item.firstChild.textContent = status === 'mastered' ? '✓' : theme === 'metro' ? '' : tracks[skill.track].symbol;
    item.setAttribute('aria-label', skill.title + ', ' + tracks[skill.track].name + ', ' + labels[status]);
    item.setAttribute('aria-pressed', String(skill.id === selected));
  }
  $('empty-map').hidden = count > 0;
  drawConnections(routeSet);
}

function resizeMap(value, keepCenter = true) {
  const centerX = (map.scrollLeft + map.clientWidth / 2) / zoom;
  const centerY = (map.scrollTop + map.clientHeight / 2) / zoom;
  zoom = Math.max(.22, Math.min(1.55, value));
  world.style.transform = 'scale(' + zoom + ')';
  space.style.width = Math.ceil(geometry.width * zoom) + 'px';
  space.style.height = Math.ceil(geometry.height * zoom) + 'px';
  if (keepCenter) map.scrollTo(centerX * zoom - map.clientWidth / 2, centerY * zoom - map.clientHeight / 2);
  $('zoom-out').disabled = zoom <= .22;
  $('zoom-in').disabled = zoom >= 1.55;
}

function centerSkill(id) {
  const { x, y } = geometry.positions[id];
  map.scrollTo((x + 73) * zoom - map.clientWidth / 2, (y + 24) * zoom - map.clientHeight / 2);
}

function skillLink(id) {
  return button(byId[id].title, 'text-button track-' + byId[id].track, () => {
    selectSkill(id, { center: true });
    detail.querySelector('h3').focus({ preventScroll: true });
  });
}

function relations(heading, items, emptyMessage) {
  const section = make('section', 'relations');
  section.append(make('h4', '', heading));
  if (!items.length) {
    section.append(make('p', '', emptyMessage));
    return section;
  }
  const list = make('ul');
  for (const [id, reason] of items) {
    const entry = make('li');
    entry.append(skillLink(id), make('p', '', reason));
    list.append(entry);
  }
  section.append(list);
  return section;
}

function renderDetail() {
  const skill = byId[selected];
  const status = statusOf(skill.id, completed);
  const top = make('div', 'detail-meta');
  top.append(make('span', 'subject track-' + skill.track, tracks[skill.track].symbol + '  ' + tracks[skill.track].name),
    make('span', 'status-label', labels[status]));
  const title = make('h3', '', skill.title);
  title.tabIndex = -1;
  const summary = make('p', 'summary', skill.summary);
  const visual = make('figure', 'visual');
  const image = make('canvas');
  image.width = 560;
  image.height = 200;
  image.setAttribute('aria-hidden', 'true');
  visual.append(image, make('figcaption', '', diagramCaption(skill.visual)));

  const video = make('a', 'resource');
  video.href = skill.video.url;
  video.target = '_blank';
  video.rel = 'noopener noreferrer';
  const play = make('span', 'resource-icon', '▶');
  play.setAttribute('aria-hidden', 'true');
  const resourceText = make('span', '', skill.video.title);
  resourceText.append(make('small', '', skill.video.source + ' · Video lesson'));
  video.append(play, resourceText);

  const practice = make('section', 'practice');
  practice.append(make('h4', '', 'Try it'), make('p', '', skill.practice));
  const actions = make('div', 'detail-actions');
  const mastery = button(status === 'mastered' ? 'Undo mastery' : 'Mark as mastered', 'primary', () => {
    if (completed.has(skill.id)) completed.delete(skill.id);
    else completed.add(skill.id);
    save();
    update();
    detail.querySelector('.primary').focus({ preventScroll: true });
    $('announcement').textContent = skill.title + (completed.has(skill.id) ? ' marked as mastered.' : ' removed from mastered skills.');
  });
  actions.append(mastery, button('Route here', 'secondary', () => {
    setGoal(skill.id);
    detail.querySelector('.route-box summary')?.focus({ preventScroll: true });
  }));

  detail.replaceChildren();
  if (goal) {
    const box = make('details', 'route-box');
    box.open = routeExpanded;
    box.addEventListener('toggle', () => {
      if (box.isConnected) routeExpanded = box.open;
    });
    box.append(make('summary', '', 'Route to ' + byId[goal].title));
    if (route.length) {
      const list = make('ol', 'route-list');
      for (const id of route) {
        const item = make('li');
        item.append(skillLink(id));
        list.append(item);
      }
      box.append(list);
    } else {
      box.append(make('p', 'summary', 'You’ve already mastered this goal.'));
    }
    detail.append(box);
  }
  detail.append(top, title, summary, visual, video, practice, actions,
    relations('Prerequisites', skill.requires, 'Start here. No prerequisites.'),
    relations('Unlocks', dependents[skill.id].map(next => [next.id, next.requires.find(([id]) => id === skill.id)[1]]),
      'This is the end of its current track.'));
  drawDiagram(image, skill.visual, palette('ink'), palette(skill.track));
}

function update() {
  route = goal ? routeTo(goal, completed) : [];
  $('progress').max = skills.length;
  $('progress').value = completed.size;
  $('progress-text').textContent = completed.size + ' / ' + skills.length + ' mastered';
  $('route-status').textContent = !goal ? '' : route.length ? route.length + ' skills left on this route' : 'Goal mastered';
  $('clear-goal').hidden = !goal;
  refreshMap();
  renderDetail();
}

function selectSkill(id, { center = false, revealDetail = false } = {}) {
  selected = id;
  if (center && !visible(byId[id])) {
    filter = 'all';
    query = '';
    $('search').value = '';
    syncFilters();
  }
  update();
  if (center) centerSkill(id);
  if (revealDetail && matchMedia('(max-width: 850px)').matches) {
    detail.querySelector('h3').focus({ preventScroll: true });
    detail.scrollIntoView({ block: 'start' });
  }
}

function setGoal(id) {
  goal = id;
  $('goal').value = id;
  routeExpanded = Boolean(id);
  if (id) {
    filter = 'all';
    query = '';
    $('search').value = '';
    syncFilters();
    selectSkill(id, { center: true });
  } else {
    update();
  }
}

function setTheme() {
  root.dataset.theme = theme;
  $('theme').value = theme;
  $('theme-name').textContent = themes[theme];
  $('hero-title').textContent = headlines[theme];
  buildMap();
  update();
}

function syncFilters() {
  for (const item of $('filters').children) item.setAttribute('aria-pressed', String(item.value === filter));
}

for (const [value, track] of [['all', { name: 'All skills', symbol: '' }], ...Object.entries(tracks)]) {
  const item = button('', 'track-' + value, () => {
    filter = value;
    syncFilters();
    refreshMap();
    const first = sorted.find(visible);
    if (first) centerSkill(visible(byId[selected]) ? selected : first.id);
  });
  item.value = value;
  if (track.symbol) {
    const mark = make('span', 'filter-mark', track.symbol);
    mark.setAttribute('aria-hidden', 'true');
    item.append(mark);
  }
  item.append(track.name);
  $('filters').append(item);
}

for (const [key, track] of Object.entries(tracks)) {
  const group = make('optgroup');
  group.label = track.name;
  for (const skill of sorted.filter(item => item.track === key)) {
    const option = make('option', '', skill.title);
    option.value = skill.id;
    group.append(option);
  }
  $('goal').append(group);
}
$('goal').addEventListener('change', event => setGoal(event.target.value));
$('clear-goal').addEventListener('click', () => {
  setGoal('');
  $('goal').focus();
});
$('theme').addEventListener('change', event => {
  theme = event.target.value;
  save();
  setTheme();
});
$('search').addEventListener('input', event => {
  query = event.target.value.trim().toLowerCase();
  refreshMap();
  const first = sorted.find(visible);
  if (first) centerSkill(first.id);
});
$('search').addEventListener('keydown', event => {
  if (event.key !== 'Enter') return;
  const first = sorted.find(visible);
  if (first) {
    selectSkill(first.id, { center: true, revealDetail: true });
    if (!matchMedia('(max-width: 850px)').matches) nodeButtons.get(first.id).focus();
  }
});
$('zoom-in').addEventListener('click', () => resizeMap(zoom + .15));
$('zoom-out').addEventListener('click', () => resizeMap(zoom - .15));
$('zoom-fit').addEventListener('click', () => {
  resizeMap(Math.min(map.clientWidth / geometry.width, map.clientHeight / geometry.height, 1), false);
  map.scrollTo(0, 0);
});

map.addEventListener('pointerdown', event => {
  if (event.button !== 0 || event.pointerType === 'touch' || event.target.closest('button')) return;
  drag = { id: event.pointerId, x: event.clientX + map.scrollLeft, y: event.clientY + map.scrollTop };
  map.setPointerCapture(event.pointerId);
  map.classList.add('dragging');
});
map.addEventListener('pointermove', event => {
  if (drag?.id === event.pointerId) map.scrollTo(drag.x - event.clientX, drag.y - event.clientY);
});
map.addEventListener('lostpointercapture', () => {
  drag = null;
  map.classList.remove('dragging');
});

syncFilters();
setTheme();
if (completed.size) centerSkill(selected);
