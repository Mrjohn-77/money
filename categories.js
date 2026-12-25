// Categories, shared by both phones. The built-in ones can be renamed, reordered or hidden;
// changes are kept as a small patch per category, so edits made on two phones at once both survive.
const CAT_COLORS = {
  orange: { color: '#f97316', bg: 'bg-orange-50', text: 'text-orange-600' },
  yellow: { color: '#eab308', bg: 'bg-yellow-50', text: 'text-yellow-700' },
  green: { color: '#22c55e', bg: 'bg-green-50', text: 'text-green-600' },
  teal: { color: '#14b8a6', bg: 'bg-teal-50', text: 'text-teal-600' },
  sky: { color: '#0ea5e9', bg: 'bg-sky-50', text: 'text-sky-600' },
  blue: { color: '#3b82f6', bg: 'bg-blue-50', text: 'text-blue-600' },
  indigo: { color: '#6366f1', bg: 'bg-indigo-50', text: 'text-indigo-600' },
  violet: { color: '#8b5cf6', bg: 'bg-violet-50', text: 'text-violet-600' },
  pink: { color: '#ec4899', bg: 'bg-pink-50', text: 'text-pink-600' },
  red: { color: '#ef4444', bg: 'bg-red-50', text: 'text-red-600' },
  stone: { color: '#a8a29e', bg: 'bg-stone-100', text: 'text-stone-600' },
  slate: { color: '#64748b', bg: 'bg-slate-100', text: 'text-slate-600' }
};

// build/build.mjs reads this list to put the icons into index.html
const CAT_ICONS = ['fork-knife', 'coffee', 'car', 'motorcycle', 'gas-pump', 'airplane', 'house-line', 'spray-bottle', 'receipt', 'device-mobile', 'shopping-bag', 't-shirt', 'gift', 'heartbeat', 'pill', 'barbell', 'film-slate', 'book-open', 'graduation-cap', 'baby', 'paw-print', 'flower', 'hands-praying', 'credit-card', 'hand-coins', 'piggy-bank', 'wrench', 'dots-three-circle'];

const BASE_CATEGORIES = [
  { id: 'food', name: 'อาหารและเครื่องดื่ม', short: 'อาหาร', icon: 'fork-knife', tone: 'orange' },
  { id: 'transport', name: 'เดินทาง/น้ำมัน', short: 'เดินทาง', icon: 'car', tone: 'blue' },
  { id: 'home', name: 'ของใช้ในบ้าน', short: 'ของใช้', icon: 'spray-bottle', tone: 'teal' },
  { id: 'bills', name: 'ค่าน้ำ/ไฟ/บิล', short: 'น้ำ/ไฟ/บิล', icon: 'receipt', tone: 'yellow' },
  { id: 'shopping', name: 'ช้อปปิ้ง', short: 'ช้อปปิ้ง', icon: 'shopping-bag', tone: 'pink' },
  { id: 'health', name: 'สุขภาพ', short: 'สุขภาพ', icon: 'heartbeat', tone: 'red' },
  { id: 'entertainment', name: 'บันเทิง/เที่ยว', short: 'เที่ยว/บันเทิง', icon: 'film-slate', tone: 'violet' },
  { id: 'other', name: 'อื่นๆ', short: 'อื่นๆ', icon: 'dots-three-circle', tone: 'slate' }
];
const FALLBACK_CATEGORY = 'other'; // always visible: anything unknown is shown here
const MAX_CATEGORIES = 40;

let CATEGORIES = [];   // everything, hidden ones too, in display order
let catPatches = {};   // id -> { name, icon, tone, order, hidden }
let catForm = { id: null, icon: 'gift', tone: 'green' };

const isCatId = id => typeof id === 'string' && /^[\w-]{1,30}$/.test(id);
const cleanCatName = v => String(v ?? '').replace(/[<>"'`&\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);

function readCategories(items) {
  catPatches = {};
  for (const [id, p] of Object.entries(items || {})) {
    if (!isCatId(id) || !p || typeof p !== 'object') continue;
    const clean = {};
    if (cleanCatName(p.name)) clean.name = cleanCatName(p.name);
    if (CAT_ICONS.includes(p.icon)) clean.icon = p.icon;
    if (Object.hasOwn(CAT_COLORS, p.tone)) clean.tone = p.tone;
    if (Number.isFinite(p.order)) clean.order = p.order;
    if (typeof p.hidden === 'boolean') clean.hidden = p.hidden && id !== FALLBACK_CATEGORY;
    catPatches[id] = clean;
  }
  const baseIds = new Set(BASE_CATEGORIES.map(c => c.id));
  const added = Object.keys(catPatches).filter(id => !baseIds.has(id) && catPatches[id].name)
    .map(id => ({ id, icon: 'gift', tone: 'slate' }));
  CATEGORIES = [...BASE_CATEGORIES.map((c, i) => ({ ...c, order: i })), ...added.map((c, i) => ({ ...c, order: 100 + i }))]
    .map(c => {
      const p = catPatches[c.id] || {};
      const cat = { hidden: false, ...c, ...p };
      if (p.name) cat.short = p.name;
      return { ...cat, ...CAT_COLORS[cat.tone] };
    }).sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
}
readCategories({});

function getCategory(id) {
  return CATEGORIES.find(c => c.id === id) || CATEGORIES.find(c => c.id === FALLBACK_CATEGORY);
}

function visibleCategories() {
  return CATEGORIES.filter(c => !c.hidden);
}

// Options for a form; a hidden category stays available on a record that already uses it
function fillCategorySelect(select, current) {
  const id = getCategory(current).id;
  select.innerHTML = CATEGORIES.filter(c => !c.hidden || c.id === id).map(c => `<option value="${c.id}">${c.name}</option>`).join('');
  select.value = id;
}

function saveCategories(changes) {
  const merged = { ...catPatches };
  for (const [id, p] of Object.entries(changes)) merged[id] = { ...merged[id], ...p };
  readCategories(merged);
  storePlan('settings', 'categories', { items: changes });
  onCategoriesChanged();
}

function onCategoriesChanged() {
  if (getCategory(selectedCategory).hidden || getCategory(selectedCategory).id !== selectedCategory) selectedCategory = visibleCategories()[0].id;
  renderCategoryGrid();
  renderAmountHints();
  renderFilterCategoryPills();
  if (!byId('categories-modal').classList.contains('hidden')) renderCategoryList();
}

// --- Managing ---
function openCategoriesModal() {
  renderCategoryList();
  openModal('categories-modal');
}

function renderCategoryList() {
  const shown = visibleCategories();
  const hidden = CATEGORIES.filter(c => c.hidden);
  const move = (c, step, name, label, off) => `
    <button type="button" onclick="moveCategory('${c.id}', ${step})" aria-label="${label} ${c.short}" ${off ? 'disabled' : ''}
      class="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 text-slate-500 active:bg-slate-100 disabled:opacity-25">${icon(name)}</button>`;
  byId('category-list').innerHTML = shown.map((c, i) => `
    <div class="flex items-center">
      <button type="button" onclick="openCategoryForm('${c.id}')" aria-label="แก้ไข ${c.short}" class="flex-1 min-w-0 flex items-center gap-3 py-2 text-left">
        ${catIcon(c)}<span class="text-sm font-semibold text-slate-800 truncate">${c.name}</span>
      </button>
      ${move(c, -1, 'caret-up', 'เลื่อนขึ้น', i === 0)}${move(c, 1, 'caret-down', 'เลื่อนลง', i === shown.length - 1)}
    </div>`).join('');
  byId('category-hidden').classList.toggle('hidden', hidden.length === 0);
  byId('category-hidden-list').innerHTML = hidden.map(c => `
    <div class="flex items-center gap-3 py-2">
      ${catIcon(c)}<span class="flex-1 min-w-0 text-sm text-slate-500 truncate">${c.name}</span>
      <button type="button" onclick="setCategoryHidden('${c.id}', false)" class="shrink-0 px-3 rounded-xl bg-emerald-50 text-emerald-700 text-sm font-semibold">แสดง</button>
    </div>`).join('');
}

function moveCategory(id, step) {
  const shown = visibleCategories().map(c => c.id);
  const from = shown.indexOf(id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= shown.length) return;
  [shown[from], shown[to]] = [shown[to], shown[from]];
  const all = [...shown, ...CATEGORIES.filter(c => c.hidden).map(c => c.id)];
  saveCategories(Object.fromEntries(all.map((c, i) => [c, { order: i }])));
}

function setCategoryHidden(id, hidden) {
  const cat = getCategory(id);
  saveCategories({ [id]: { hidden } });
  if (hidden) showToast(`ซ่อนหมวด${cat.short}แล้ว รายการเดิมยังอยู่`, false, { label: 'เลิกทำ', run: () => setCategoryHidden(id, false) });
}

function openCategoryForm(id) {
  const c = id ? getCategory(id) : null;
  if (!c && CATEGORIES.length >= MAX_CATEGORIES) return showToast(`มีได้ไม่เกิน ${MAX_CATEGORIES} หมวด`, true);
  catForm = c ? { id: c.id, icon: c.icon, tone: c.tone } : { id: null, icon: 'gift', tone: 'green' };
  byId('cat-title').textContent = c ? 'แก้ไขหมวดหมู่' : 'เพิ่มหมวดหมู่';
  byId('cat-name').value = c ? c.name.slice(0, 20) : '';
  byId('cat-hide').classList.toggle('hidden', !c || c.id === FALLBACK_CATEGORY);
  renderCategoryForm();
  openModal('cat-form-modal');
}

function renderCategoryForm() {
  const tone = CAT_COLORS[catForm.tone];
  byId('cat-icons').innerHTML = CAT_ICONS.map((n, i) => `
    <button type="button" onclick="pickCategory('icon', '${n}')" aria-label="ไอคอน ${i + 1}" aria-pressed="${n === catForm.icon}"
      class="h-11 rounded-xl flex items-center justify-center ${n === catForm.icon ? `${tone.bg} ${tone.text} ring-2 ring-emerald-400` : 'text-slate-500'}">${icon(n, 'w-6 h-6')}</button>`).join('');
  byId('cat-tones').innerHTML = Object.entries(CAT_COLORS).map(([k, v], i) => `
    <button type="button" onclick="pickCategory('tone', '${k}')" aria-label="สี ${i + 1}" aria-pressed="${k === catForm.tone}"
      class="h-11 rounded-xl flex items-center justify-center ${k === catForm.tone ? 'ring-2 ring-emerald-400' : ''}"><span class="w-7 h-7 rounded-full" style="background-color: ${v.color}"></span></button>`).join('');
}

function pickCategory(field, value) {
  catForm[field] = value;
  renderCategoryForm();
}

function submitCategory(e) {
  e.preventDefault();
  const name = cleanCatName(byId('cat-name').value);
  if (!name) return showToast('กรุณาใส่ชื่อหมวดหมู่', true);
  if (CATEGORIES.some(c => c.id !== catForm.id && (c.name === name || c.short === name))) return showToast('มีหมวดชื่อนี้แล้ว ถ้าหาไม่เจอให้ดูในหมวดที่ซ่อนไว้', true);
  const old = catForm.id && getCategory(catForm.id);
  const patch = { icon: catForm.icon, tone: catForm.tone };
  if (!old || old.name.slice(0, 20) !== name) patch.name = name;
  if (!old) {
    // New ones go just before the last visible category, which is normally "other"
    const shown = visibleCategories();
    const last = shown[shown.length - 1].order;
    const before = shown.length > 1 ? shown[shown.length - 2].order : last - 1;
    patch.order = (before + last) / 2;
    patch.hidden = false;
  }
  saveCategories({ [catForm.id || `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`]: patch });
  closeModal('cat-form-modal');
  showToast(old ? 'แก้ไขหมวดหมู่เรียบร้อย' : `เพิ่มหมวด${name}แล้ว`);
}

function hideFromForm() {
  closeModal('cat-form-modal');
  setCategoryHidden(catForm.id, true);
}
