// Monthly budget, month-to-month comparison, cost splitting and recurring items.
// Loaded before the main script in index.html and uses its helpers. Settings are shared by both phones.
const PLAN_KEY = 'tae_june_plan_v1';
let plan = { budget: 0, splitCats: [], taeShare: 50 };
let settled = {};    // month -> net amount already transferred (positive: June paid Tae)
let recurring = [];  // { id, name, amount, day, user, category, last } - last: month already handled
let splitDraft = new Set();
let lastBackup = ''; // date of the last backup made on either phone

const isMonth = v => /^\d{4}-\d{2}$/.test(v);
const round2 = n => Math.round(n * 100) / 100;
const sumAmounts = list => round2(list.reduce((s, e) => s + Number(e.amount), 0));
const byId = id => document.getElementById(id);

// --- Loading and saving ---
function readPlan(data) {
  const budget = Number(data?.budget);
  const share = Number(data?.taeShare ?? 50);
  plan = {
    budget: budget > 0 && Number.isFinite(budget) ? budget : 0,
    splitCats: (Array.isArray(data?.splitCats) ? data.splitCats : []).filter(isCatId),
    taeShare: share >= 0 && share <= 100 ? share : 50
  };
}

function readSettled(months) {
  settled = Object.fromEntries(Object.entries(months || {})
    .filter(([m, v]) => isMonth(m) && Number.isFinite(Number(v))).map(([m, v]) => [m, Number(v)]));
}

function readRecurring(list) {
  recurring = (Array.isArray(list) ? list : []).filter(r => r && /^[\w-]{1,60}$/.test(r.id) && Number(r.amount) > 0)
    .map(r => ({
      id: r.id,
      name: String(r.name || '').slice(0, 100),
      amount: Number(r.amount),
      day: Math.min(31, Math.max(1, Math.round(Number(r.day)) || 1)),
      user: r.user === 'จูน' ? 'จูน' : 'เต้',
      category: isCatId(r.category) ? r.category : FALLBACK_CATEGORY,
      last: isMonth(r.last) ? r.last : ''
    })).sort((a, b) => a.day - b.day || a.name.localeCompare(b.name, 'th'));
}

function readBackup(data) {
  lastBackup = /^\d{4}-\d{2}-\d{2}$/.test(data?.last) ? data.last : '';
}

function saveBackupDate(date) {
  lastBackup = date;
  storePlan('settings', 'backup', { last: date });
}

function loadLocalPlan() {
  let data = {};
  try { data = JSON.parse(localStorage.getItem(PLAN_KEY)) || {}; } catch (e) { console.error(e); }
  readCategories(data.categories);
  readBackup(data.backup);
  readPlan(data.plan);
  readSettled(data.settled);
  readRecurring(data.recurring);
}

function storePlan(kind, id, data) {
  if (window.FIREBASE_CONFIG) window.cloudPut(kind, id, data);
  else localStorage.setItem(PLAN_KEY, JSON.stringify({ plan, settled, recurring, categories: catPatches, backup: { last: lastBackup } }));
  renderCurrentTab();
}

function savePlan(patch) {
  readPlan({ ...plan, ...patch });
  storePlan('settings', 'main', plan);
}

function saveSettled(month, amount) {
  settled = { ...settled, [month]: amount };
  storePlan('settings', 'settled', { months: { [month]: amount } });
}

function saveRecurring(item) {
  readRecurring([...recurring.filter(r => r.id !== item.id), item]);
  storePlan('recurring', item.id, recurring.find(r => r.id === item.id));
}

function removeRecurring(id) {
  recurring = recurring.filter(r => r.id !== id);
  storePlan('recurring', id, null);
}

// --- Calculations ---
function monthExpenses(month) {
  return expenses.filter(e => e.date.slice(0, 7) === month);
}

function lastDayOf(month) {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

function previousMonth(month) {
  const [y, m] = month.split('-').map(Number);
  return formatDateISO(new Date(y, m - 2, 1)).slice(0, 7);
}

// The current month is compared up to today's date only, so both sides cover the same days
function compareMonths(month) {
  const today = getTodayISO();
  if (month > today.slice(0, 7)) return null;
  const before = previousMonth(month);
  const todayDay = Number(today.slice(8));
  const partial = month === today.slice(0, 7) && todayDay < lastDayOf(month);
  const upTo = (m, day) => monthExpenses(m).filter(e => Number(e.date.slice(8)) <= day);
  const now = upTo(month, partial ? todayDay : 31);
  const prev = upTo(before, partial ? todayDay : 31);
  const prevTotal = sumAmounts(prev);
  if (prevTotal === 0) return null;
  const changes = CATEGORIES.map(c => ({
    cat: c,
    diff: round2(sumAmounts(now.filter(e => getCategory(e.category).id === c.id)) - sumAmounts(prev.filter(e => getCategory(e.category).id === c.id)))
  })).filter(c => c.diff !== 0).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
  return { before, partial, todayDay, prevTotal, diff: round2(sumAmounts(now) - prevTotal), changes };
}

// net > 0: June owes Tae; net < 0: Tae owes June
function splitMonth(month) {
  const shared = monthExpenses(month).filter(e => plan.splitCats.includes(e.category));
  const tae = sumAmounts(shared.filter(e => e.user === 'เต้'));
  const june = sumAmounts(shared.filter(e => e.user === 'จูน'));
  const net = round2(tae - (tae + june) * plan.taeShare / 100);
  return { tae, june, total: round2(tae + june), net, left: round2(net - (settled[month] || 0)) };
}

// Shown after saving an expense: how much of this month's budget is left
function budgetHint(date) {
  const month = getTodayISO().slice(0, 7);
  if (!plan.budget || date.slice(0, 7) !== month) return '';
  const left = round2(plan.budget - sumAmounts(monthExpenses(month)));
  return left >= 0 ? ` เหลืองบ ฿${formatMoney(left)}` : ` เกินงบ ฿${formatMoney(-left)}`;
}

// --- Summary tab ---
function monthName(month) {
  return THAI_MONTHS[Number(month.slice(5)) - 1];
}

function renderPlanCards() {
  const show = summaryPeriod === 'month';
  byId('plan-cards').classList.toggle('hidden', !show);
  if (!show) return;
  const month = formatDateISO(summaryAnchor).slice(0, 7);
  byId('plan-cards').innerHTML = budgetCard(month) + splitCard(month) + compareCard(month);
}

const CARD = 'bg-white rounded-3xl p-4 border border-slate-200';
const SMALL_BTN = 'shrink-0 px-3 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold';

function setupCard(title, text, button, action) {
  return `
    <div class="${CARD} flex items-center justify-between gap-3">
      <div>
        <h3 class="text-sm font-bold text-slate-700">${title}</h3>
        <p class="text-xs text-slate-500">${text}</p>
      </div>
      <button type="button" onclick="${action}" class="shrink-0 px-4 rounded-xl bg-emerald-50 text-emerald-700 text-sm font-semibold">${button}</button>
    </div>`;
}

function budgetCard(month) {
  if (!plan.budget) return setupCard('งบรายเดือน', 'ดูว่าเดือนนี้ใช้ได้อีกเท่าไร', 'ตั้งงบ', 'openBudgetModal()');
  const used = sumAmounts(monthExpenses(month));
  const left = round2(plan.budget - used);
  const pct = Math.min(100, Math.round(used / plan.budget * 100));
  const today = getTodayISO();
  const daysLeft = lastDayOf(month) - Number(today.slice(8)) + 1;
  const perDay = left > 0 && month === today.slice(0, 7)
    ? `ใช้ได้อีกวันละ ฿${formatMoney(Math.floor(left / daysLeft))} (เหลือ ${daysLeft} วัน)` : '';
  const color = left < 0 ? 'bg-rose-500' : pct >= 80 ? 'bg-amber-500' : 'bg-emerald-400';
  return `
    <div class="${CARD}">
      <div class="flex items-center justify-between gap-3">
        <div>
          <h3 class="text-sm font-bold text-slate-700">งบรายเดือน</h3>
          <p class="text-2xl font-bold ${left < 0 ? 'text-rose-600' : 'text-slate-800'}">${left < 0 ? 'เกินงบ' : 'เหลือ'} ฿${formatMoney(Math.abs(left))}</p>
        </div>
        <button type="button" onclick="openBudgetModal()" class="${SMALL_BTN}">แก้งบ</button>
      </div>
      <div class="w-full h-3 bg-slate-100 rounded-full overflow-hidden mt-2">
        <div class="h-full rounded-full ${color}" style="width: ${pct}%"></div>
      </div>
      <p class="text-xs text-slate-500 mt-1.5">ใช้ไป ฿${formatMoney(used)} จาก ฿${formatMoney(plan.budget)}</p>
      ${perDay ? `<p class="text-xs font-semibold text-emerald-700">${perDay}</p>` : ''}
    </div>`;
}

function splitCard(month) {
  if (!plan.splitCats.length) return setupCard('หารค่าใช้จ่าย', 'สรุปว่าใครต้องโอนให้ใคร', 'ตั้งค่า', 'openSplitModal()');
  const s = splitMonth(month);
  const done = Math.abs(s.left) < 0.01;
  const headline = done ? (s.total ? 'ไม่มียอดค้างโอน' : 'ยังไม่มียอดที่หารกัน')
    : `${s.left > 0 ? 'จูน โอนให้ เต้' : 'เต้ โอนให้ จูน'} ฿${formatMoney(Math.abs(s.left))}`;
  return `
    <div class="${CARD}">
      <div class="flex items-center justify-between gap-3">
        <div>
          <h3 class="text-sm font-bold text-slate-700">หารค่าใช้จ่าย ${monthName(month)}</h3>
          <p class="text-base font-bold ${done ? 'text-slate-600' : 'text-emerald-700'}">${headline}</p>
        </div>
        <button type="button" onclick="openSplitModal()" class="${SMALL_BTN}">ตั้งค่า</button>
      </div>
      <p class="text-xs text-slate-500 mt-1">ยอดที่หาร ฿${formatMoney(s.total)} (เต้จ่าย ฿${formatMoney(s.tae)} จูนจ่าย ฿${formatMoney(s.june)})</p>
      ${done ? '' : `<button type="button" onclick="markSettled('${month}')" class="w-full mt-3 py-2.5 rounded-2xl bg-emerald-300 text-emerald-900 text-sm font-bold">โอนแล้ว</button>`}
    </div>`;
}

function compareCard(month) {
  const c = compareMonths(month);
  if (!c) return '';
  const signed = n => `<span class="font-bold ${n > 0 ? 'text-rose-600' : 'text-emerald-700'}">${n > 0 ? 'เพิ่ม' : 'ลด'} ฿${formatMoney(Math.abs(n))}</span>`;
  const range = c.partial ? `วันที่ 1-${c.todayDay} เทียบช่วงเดียวกันของ ${monthName(c.before)}` : `ทั้งเดือน เทียบกับ ${monthName(c.before)}`;
  return `
    <div class="${CARD}">
      <h3 class="text-sm font-bold text-slate-700">เทียบกับเดือนก่อน</h3>
      <p class="text-base font-bold text-slate-800">${c.diff === 0 ? 'ใช้เท่าเดิม' : `ใช้${signed(c.diff)} (${Math.round(Math.abs(c.diff) / c.prevTotal * 100)}%)`}</p>
      <p class="text-xs text-slate-500">${range}</p>
      <div class="mt-2 divide-y divide-slate-100">
        ${c.changes.slice(0, 3).map(x => `
          <div class="py-2 flex items-center justify-between gap-3 text-sm">
            <span class="flex items-center gap-2.5 text-slate-700">${catIcon(x.cat, true)}${x.cat.name}</span>${signed(x.diff)}
          </div>`).join('')}
      </div>
    </div>`;
}

function openBudgetModal() {
  byId('budget-amount').value = plan.budget || '';
  byId('budget-remove').classList.toggle('hidden', !plan.budget);
  openModal('budget-modal');
}

function submitBudget(event) {
  event.preventDefault();
  const amount = round2(parseFloat(byId('budget-amount').value));
  if (!(amount > 0)) return showToast('กรุณากรอกจำนวนเงินให้ถูกต้อง', true);
  savePlan({ budget: amount });
  closeModal('budget-modal');
  showToast('ตั้งงบเรียบร้อย');
}

function removeBudget() {
  savePlan({ budget: 0 });
  closeModal('budget-modal');
  showToast('ยกเลิกงบแล้ว');
}

function openSplitModal() {
  splitDraft = new Set(plan.splitCats.length ? plan.splitCats : ['food', 'home', 'bills']);
  byId('split-share').value = String(Math.round(plan.taeShare / 10) * 10);
  renderSplitCats();
  openModal('split-modal');
}

function toggleSplitCat(id) {
  if (!splitDraft.delete(id)) splitDraft.add(id);
  renderSplitCats();
}

function renderSplitCats() {
  byId('split-cats').innerHTML = CATEGORIES.filter(c => !c.hidden || splitDraft.has(c.id)).map(c => {
    const on = splitDraft.has(c.id);
    return `
      <button type="button" onclick="toggleSplitCat('${c.id}')" aria-pressed="${on}"
        class="px-3 rounded-2xl border text-sm font-semibold flex items-center gap-2 ${on ? 'border-emerald-400 bg-emerald-100 text-emerald-900' : 'border-slate-200 bg-white text-slate-500'}">${icon(c.icon)}${c.short}</button>`;
  }).join('');
}

function submitSplit() {
  savePlan({ splitCats: [...splitDraft], taeShare: Number(byId('split-share').value) });
  closeModal('split-modal');
  showToast(splitDraft.size ? 'บันทึกการหารเรียบร้อย' : 'ปิดการหารแล้ว');
}

function markSettled(month) {
  const before = settled[month] || 0;
  saveSettled(month, splitMonth(month).net);
  showToast('บันทึกว่าโอนแล้ว', false, { label: 'เลิกทำ', run: () => saveSettled(month, before) });
}

// --- Recurring items ---
function dueDate(item, month) {
  return `${month}-${String(Math.min(item.day, lastDayOf(month))).padStart(2, '0')}`;
}

function getDueItems() {
  const today = getTodayISO();
  const month = today.slice(0, 7);
  return recurring.filter(r => r.last < month && dueDate(r, month) <= today);
}

function renderDueItems() {
  const items = getDueItems();
  byId('due-box').classList.toggle('hidden', items.length === 0);
  byId('due-list').innerHTML = items.map(r => `
    <div class="py-2 flex items-center justify-between gap-2">
      ${catIcon(getCategory(r.category), true)}
      <div class="min-w-0 flex-1">
        <p class="text-sm font-bold text-slate-800 truncate">${esc(r.name)}</p>
        <p class="text-xs text-slate-600">${esc(r.user)} ฿${formatMoney(r.amount)}</p>
      </div>
      <div class="flex gap-2 shrink-0">
        <button type="button" onclick="skipDue('${r.id}')" class="px-3 rounded-xl bg-white text-slate-600 text-sm font-semibold">ข้าม</button>
        <button type="button" onclick="recordDue('${r.id}')" class="px-3 rounded-xl bg-emerald-300 text-emerald-900 text-sm font-bold">บันทึก</button>
      </div>
    </div>`).join('');
}

function recordDue(id) {
  const r = getDueItems().find(x => x.id === id);
  if (!r) return;
  const month = getTodayISO().slice(0, 7);
  // The same id on both phones, so tapping on both cannot add it twice
  const itemId = `rec_${r.id}_${month}`;
  if (!expenses.some(e => e.id === itemId)) {
    expenses = [...expenses, {
      id: itemId, date: dueDate(r, month), user: r.user, category: r.category,
      amount: r.amount, note: r.name, createdAt: Date.now()
    }];
    saveData();
  }
  saveRecurring({ ...r, last: month });
  showToast(`บันทึก ${r.name} แล้ว`, false, { label: 'แก้ยอด', run: () => openEditModal(itemId) });
}

function skipDue(id) {
  const r = getDueItems().find(x => x.id === id);
  if (!r) return;
  saveRecurring({ ...r, last: getTodayISO().slice(0, 7) });
  showToast(`ข้าม ${r.name} เดือนนี้`, false, { label: 'เลิกทำ', run: () => saveRecurring(r) });
}

function openRecurringModal() {
  renderRecurringList();
  openModal('recurring-modal');
}

function renderRecurringList() {
  byId('recurring-list').innerHTML = recurring.map(r => `
    <button type="button" onclick="openRecurringForm('${r.id}')" class="w-full py-3 flex items-center justify-between gap-3 text-left">
      ${catIcon(getCategory(r.category))}
      <span class="min-w-0 flex-1">
        <span class="block text-sm font-semibold text-slate-800 truncate">${esc(r.name)}</span>
        <span class="block text-xs text-slate-500">ทุกวันที่ ${r.day} ${esc(r.user)}จ่าย</span>
      </span>
      <span class="shrink-0 text-sm font-bold text-slate-800">฿${formatMoney(r.amount)}</span>
    </button>`).join('') || '<p class="py-6 text-center text-sm text-slate-500">ยังไม่มีรายการประจำ เช่น ค่าเช่า ค่าเน็ต</p>';
}

// from: an expense to copy into a new recurring item
function openRecurringForm(id, from = null) {
  const r = recurring.find(x => x.id === id);
  const v = r || (from
    ? { name: from.note || getCategory(from.category).name, amount: from.amount, day: Number(from.date.slice(8)), user: from.user, category: from.category }
    : { name: '', amount: '', day: Number(getTodayISO().slice(8)), user: selectedUser, category: 'bills' });
  byId('rec-id').value = r ? r.id : '';
  byId('rec-last').value = r ? r.last : from ? from.date.slice(0, 7) : '';
  byId('rec-name').value = v.name.slice(0, 100);
  byId('rec-amount').value = v.amount;
  byId('rec-day').value = String(v.day);
  byId('rec-user').value = v.user;
  fillCategorySelect(byId('rec-category'), v.category);
  byId('rec-title').textContent = r ? 'แก้ไขรายการประจำ' : 'เพิ่มรายการประจำ';
  byId('rec-delete').classList.toggle('hidden', !r);
  openModal('rec-form-modal');
}

function recurringFromEdit() {
  const item = expenses.find(e => e.id === byId('edit-id').value);
  if (!item) return;
  closeModal('edit-modal');
  openRecurringForm(null, item);
}

function submitRecurring(event) {
  event.preventDefault();
  const amount = round2(parseFloat(byId('rec-amount').value));
  const name = byId('rec-name').value.trim();
  if (!(amount > 0) || !name) return showToast('กรุณากรอกชื่อและจำนวนเงิน', true);
  saveRecurring({
    id: byId('rec-id').value || newId().replace('exp_', 'r_'),
    name, amount,
    day: Number(byId('rec-day').value),
    user: byId('rec-user').value,
    category: byId('rec-category').value,
    last: byId('rec-last').value
  });
  closeModal('rec-form-modal');
  renderRecurringList();
  showToast('บันทึกรายการประจำเรียบร้อย');
}

function deleteRecurring() {
  const r = recurring.find(x => x.id === byId('rec-id').value);
  closeModal('rec-form-modal');
  if (!r) return;
  removeRecurring(r.id);
  renderRecurringList();
  showToast('ลบรายการประจำแล้ว', false, { label: 'เลิกทำ', run: () => { saveRecurring(r); renderRecurringList(); } });
}

function initPlan() {
  if (!window.FIREBASE_CONFIG) loadLocalPlan();
  byId('rec-day').innerHTML = Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('');
  byId('split-share').innerHTML = Array.from({ length: 11 }, (_, i) => `<option value="${i * 10}">เต้ ${i * 10}% จูน ${100 - i * 10}%</option>`).join('');
  byId('budget-form').addEventListener('submit', submitBudget);
  byId('rec-form').addEventListener('submit', submitRecurring);
}
