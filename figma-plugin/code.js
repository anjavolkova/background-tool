// Backdrop Figma plugin: receives PNG or MP4 bytes from the UI and places them
// as an image or video fill on the selected layers, or on a new frame.
figma.showUI(__html__, { width: 1040, height: 720, themeColors: false });

const FILLABLE = new Set(['RECTANGLE', 'FRAME', 'ELLIPSE', 'POLYGON', 'STAR', 'VECTOR', 'COMPONENT', 'INSTANCE', 'SECTION']);

function fillableSelection() {
  return figma.currentPage.selection.filter(n => FILLABLE.has(n.type) && 'fills' in n);
}

function postSelection() {
  const sel = fillableSelection();
  const first = sel[0];
  let design = null;
  try { const raw = first && first.getPluginData('backdrop'); if (raw) design = JSON.parse(raw); } catch (e) { design = null; }
  figma.ui.postMessage({
    type: 'selection',
    count: sel.length,
    width: first ? first.width : 0,
    height: first ? first.height : 0,
    name: first ? first.name : '',
    design,
  });
}

// Remember the last design, saved looks and size between runs (per user, on this computer)
async function sendStorage() {
  let data = {};
  try { data = (await figma.clientStorage.getAsync('backdrop')) || {}; } catch (e) { data = {}; }
  figma.ui.postMessage({ type: 'storage', data });
  postSelection();
}
figma.on('selectionchange', postSelection);
postSelection();

figma.ui.onmessage = async (msg) => {
  if (msg.type === 'ready') { sendStorage(); sendSwatches(); return; }
  if (msg.type === 'storage-set') { try { await figma.clientStorage.setAsync('backdrop', msg.data || {}); } catch (e) { /* storage full or unavailable */ } return; }
  if (msg.type === 'refresh-swatches') { sendSwatches(); return; }
  if (msg.type === 'load-library') { loadLibrary(msg.key); return; }
  try {
    if (msg.type !== 'image' && msg.type !== 'video') return;
    let paint;
    if (msg.type === 'image') {
      const image = figma.createImage(msg.bytes);
      paint = { type: 'IMAGE', imageHash: image.hash, scaleMode: 'FILL' };
    } else {
      const video = await figma.createVideoAsync(msg.bytes);
      paint = { type: 'VIDEO', videoHash: video.hash, scaleMode: 'FILL' };
    }
    let targets = fillableSelection();
    if (!targets.length) {
      const frame = figma.createFrame();
      frame.name = msg.name || 'Backdrop';
      frame.resize(msg.width, msg.height);
      const c = figma.viewport.center;
      frame.x = Math.round(c.x - msg.width / 2);
      frame.y = Math.round(c.y - msg.height / 2);
      figma.currentPage.appendChild(frame);
      figma.currentPage.selection = [frame];
      figma.viewport.scrollAndZoomIntoView([frame]);
      targets = [frame];
    }
    for (const node of targets) {
      node.fills = [paint];
      // keep the settings on the layer so the design can be reopened and edited later
      if (msg.settings) { try { node.setPluginData('backdrop', JSON.stringify(msg.settings)); } catch (e) { /* ignore */ } }
    }
    postSelection();
    figma.ui.postMessage({ type: 'done', message: (msg.type === 'video' ? 'Video' : 'Image') + ' placed on ' + targets.length + ' layer' + (targets.length > 1 ? 's' : '') });
  } catch (e) {
    const text = String(e && e.message || e);
    const hint = msg.type === 'video' ? ' (video fills need a paid Figma plan)' : '';
    figma.ui.postMessage({ type: 'error', message: 'Figma refused it: ' + text + hint });
  }
};

// ---------- Swatches: colour variables, paint styles, selection colours, library variables ----------
const hex2 = v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0');
const toHex = c => '#' + hex2(c.r) + hex2(c.g) + hex2(c.b);

async function resolveColor(variable, modeId, depth = 0) {
  if (!variable || depth > 6) return null;
  let value = variable.valuesByMode[modeId];
  if (value === undefined) {
    const col = await figma.variables.getVariableCollectionByIdAsync(variable.variableCollectionId);
    value = col ? variable.valuesByMode[col.defaultModeId] : undefined;
    if (value === undefined) value = Object.values(variable.valuesByMode)[0];
  }
  if (value && value.type === 'VARIABLE_ALIAS') {
    const next = await figma.variables.getVariableByIdAsync(value.id);
    if (!next) return null;
    const col = await figma.variables.getVariableCollectionByIdAsync(next.variableCollectionId);
    return resolveColor(next, col ? col.defaultModeId : modeId, depth + 1);
  }
  return value && typeof value.r === 'number' ? toHex(value) : null;
}

async function localVariableGroups() {
  const groups = [];
  const collections = await figma.variables.getLocalVariableCollectionsAsync();
  const vars = await figma.variables.getLocalVariablesAsync('COLOR');
  for (const col of collections) {
    const items = [];
    for (const v of vars.filter(x => x.variableCollectionId === col.id)) {
      const hex = await resolveColor(v, col.defaultModeId);
      if (hex) items.push({ name: v.name, hex });
    }
    if (items.length) groups.push({ id: 'var:' + col.id, kind: 'Variables', name: col.name, items });
  }
  return groups;
}

async function styleGroup() {
  const styles = await figma.getLocalPaintStylesAsync();
  const items = [];
  for (const st of styles) {
    const p = st.paints.find(x => x.type === 'SOLID' && x.visible !== false);
    if (p) items.push({ name: st.name, hex: toHex(p.color) });
  }
  return items.length ? [{ id: 'styles', kind: 'Styles', name: 'Color styles', items }] : [];
}

function selectionGroup() {
  const seen = new Map();
  let budget = 400;
  const walk = (node, depth) => {
    if (budget-- <= 0) return;
    for (const prop of ['fills', 'strokes']) {
      const paints = node[prop];
      if (Array.isArray(paints)) for (const p of paints) {
        if (p.type === 'SOLID' && p.visible !== false) { const h = toHex(p.color); if (!seen.has(h)) seen.set(h, node.name); }
        if (p.type && p.type.startsWith('GRADIENT') && p.gradientStops) for (const s of p.gradientStops) { const h = toHex(s.color); if (!seen.has(h)) seen.set(h, node.name + ' gradient'); }
      }
    }
    if (depth < 4 && 'children' in node) for (const c of node.children) walk(c, depth + 1);
  };
  figma.currentPage.selection.forEach(n => walk(n, 0));
  const items = [...seen].slice(0, 48).map(([hex, name]) => ({ name, hex }));
  return items.length ? [{ id: 'selection', kind: 'Selection', name: 'Colors in selection', items }] : [];
}

async function libraryStubs() {
  try {
    const cols = await figma.teamLibrary.getAvailableLibraryVariableCollectionsAsync();
    return cols.map(c => ({ id: 'lib:' + c.key, kind: 'Library', name: c.libraryName + ' / ' + c.name, key: c.key, items: null }));
  } catch (e) { return []; }
}

async function sendSwatches() {
  const groups = [];
  const safe = async (fn) => { try { groups.push(...await fn()); } catch (e) { /* keep going */ } };
  await safe(localVariableGroups);
  await safe(styleGroup);
  await safe(async () => selectionGroup());
  await safe(libraryStubs);
  figma.ui.postMessage({ type: 'swatches', groups });
}

async function loadLibrary(key) {
  try {
    const vars = (await figma.teamLibrary.getVariablesInLibraryCollectionAsync(key)).filter(v => v.resolvedType === 'COLOR').slice(0, 64);
    const items = [];
    for (const lv of vars) {
      const v = await figma.variables.importVariableByKeyAsync(lv.key);
      const col = await figma.variables.getVariableCollectionByIdAsync(v.variableCollectionId);
      const hex = await resolveColor(v, col ? col.defaultModeId : Object.keys(v.valuesByMode)[0]);
      if (hex) items.push({ name: lv.name, hex });
    }
    figma.ui.postMessage({ type: 'library', key, items });
  } catch (e) {
    figma.ui.postMessage({ type: 'library', key, items: [], error: String(e && e.message || e) });
  }
}

figma.on('selectionchange', () => { sendSwatches(); });
sendSwatches();
