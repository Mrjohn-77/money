// Shared expenses: live sync, opened with the key in the private link (#k=...). Uses the globals defined in index.html.
const KEY_STORE = 'tae_june_link_key_v1';
const config = window.FIREBASE_CONFIG;
if (config) start().catch(err => {
  console.error(err);
  setLogin('เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วเปิดแอปใหม่', false);
});

function el(id) { return document.getElementById(id); }

function setLogin(message, showForm) {
  el('login-screen').classList.remove('hidden');
  el('login-status').textContent = message;
  el('login-form').classList.toggle('hidden', !showForm);
}

function keyFrom(text) {
  const m = String(text).trim().match(/(?:^|[#&]k=)([\w-]{32})$/);
  return m ? m[1] : null;
}

async function start() {
  el('login-form').addEventListener('submit', e => {
    e.preventDefault();
    const pasted = keyFrom(el('login-link').value);
    if (!pasted) return setLogin('ลิงก์ไม่ถูกต้อง คัดลอกมาใหม่ทั้งลิงก์', true);
    localStorage.setItem(KEY_STORE, pasted);
    history.replaceState(null, '', '#k=' + pasted);
    location.reload();
  });
  window.addEventListener('hashchange', () => location.reload());

  const key = keyFrom(location.hash) || localStorage.getItem(KEY_STORE);
  if (!key) return setLogin('เปิดจากลิงก์ส่วนตัว หรือวางลิงก์ด้านล่าง', true);
  // Keep the key in the address so "Add to Home Screen" saves it too
  if (keyFrom(location.hash) !== key) history.replaceState(null, '', '#k=' + key);

  setLogin('กำลังเชื่อมต่อ...', false);
  const [{ initializeApp }, F] = await Promise.all([
    import('./vendor/firebase-app.js'), import('./vendor/firebase-firestore.js')]);

  const app = initializeApp(config);
  const db = F.initializeFirestore(app, {
    localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() })
  });
  if (window.FIREBASE_EMULATOR) F.connectFirestoreEmulator(db, '127.0.0.1', 8080);

  const col = F.collection(db, 'households', key, 'expenses');
  const trashCol = F.collection(db, 'households', key, 'trash');
  const MIGRATED_KEY = 'tae_june_migrated_v1';
  let known = new Map(); // id -> JSON of what the shared list holds
  const pack = item => JSON.stringify(cleanItem(item));

  // Sends only what changed on this device compared with the shared list.
  // Removed items move to the trash in the same batch, so they are never in neither place.
  window.cloudSave = async list => {
    const ops = [];
    const ids = new Set();
    const trashed = new Set(trash.map(t => t.id));
    for (const raw of list) {
      const item = cleanItem(raw);
      if (!item) continue;
      ids.add(item.id);
      if (known.get(item.id) !== JSON.stringify(item)) {
        ops.push(b => {
          b.set(F.doc(col, item.id), item);
          if (trashed.has(item.id)) b.delete(F.doc(trashCol, item.id));
        });
      }
    }
    for (const [id, json] of known) {
      if (ids.has(id)) continue;
      const item = { ...JSON.parse(json), deletedAt: Date.now() };
      ops.push(b => { b.delete(F.doc(col, id)); b.set(F.doc(trashCol, id), item); });
    }
    try {
      const commits = [];
      for (let i = 0; i < ops.length; i += 200) {
        const batch = F.writeBatch(db);
        ops.slice(i, i + 200).forEach(op => op(batch));
        commits.push(batch.commit());
      }
      await Promise.all(commits);
      return true;
    } catch (err) {
      console.error(err);
      showToast('บันทึกขึ้นระบบกลางไม่สำเร็จ', true);
      return false;
    }
  };

  function pendingLocal() {
    if (localStorage.getItem(MIGRATED_KEY)) return [];
    return readLocalExpenses().map(cleanItem).filter(i => i && !known.has(i.id));
  }

  function updateCard(meta) {
    el('cloud-state').textContent = meta.hasPendingWrites ? 'รอส่งขึ้นระบบกลาง'
      : meta.fromCache ? 'ออฟไลน์ แสดงข้อมูลล่าสุดในเครื่อง' : 'ซิงก์แล้ว';
    const n = pendingLocal().length;
    el('cloud-migrate').classList.toggle('hidden', n === 0);
    el('cloud-migrate').textContent = `ย้ายรายการเดิมในเครื่องนี้ ${n} รายการ`;
  }

  el('cloud-card').classList.remove('hidden');
  el('data-storage-label').textContent = 'ข้อมูลที่ใช้ร่วมกัน';
  el('import-replace-note').textContent = 'ใช้ข้อมูลจากไฟล์นี้แทนของทั้งสองคน ของเดิมย้ายไปถังขยะ';

  el('cloud-migrate').addEventListener('click', async () => {
    const items = pendingLocal();
    el('cloud-migrate').disabled = true;
    expenses = [...expenses, ...items];
    const ok = await window.cloudSave(expenses);
    el('cloud-migrate').disabled = false;
    if (!ok) return;
    // The old local copy stays on the device as a backup
    localStorage.setItem(MIGRATED_KEY, '1');
    el('cloud-migrate').classList.add('hidden');
    showToast(`ย้าย ${items.length} รายการเรียบร้อย`);
  });

  el('cloud-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(location.origin + location.pathname + '#k=' + key);
      showToast('คัดลอกลิงก์แล้ว ส่งให้เฉพาะคนที่ใช้ร่วมกัน');
    } catch {
      showToast('คัดลอกไม่สำเร็จ', true);
    }
  });

  // Budget, split and recurring settings (plan.js)
  const planCol = kind => F.collection(db, 'households', key, kind);
  window.cloudPut = (kind, id, data) => {
    const ref = F.doc(planCol(kind), id);
    return (data ? F.setDoc(ref, data, { merge: true }) : F.deleteDoc(ref)).catch(err => {
      console.error(err);
      showToast('บันทึกขึ้นระบบกลางไม่สำเร็จ', true);
    });
  };
  F.onSnapshot(planCol('settings'), snap => {
    const docs = Object.fromEntries(snap.docs.map(d => [d.id, d.data()]));
    readCategories(docs.categories?.items);
    onCategoriesChanged();
    readBackup(docs.backup);
    readPlan(docs.main);
    readSettled(docs.settled?.months);
    renderCurrentTab();
  }, err => console.error(err));
  F.onSnapshot(planCol('recurring'), snap => {
    readRecurring(snap.docs.map(d => ({ ...d.data(), id: d.id })));
    renderCurrentTab();
  }, err => console.error(err));

  let purged = false;
  F.onSnapshot(trashCol, { includeMetadataChanges: true }, snap => {
    trash = snap.docs.map(d => {
      const item = cleanItem({ ...d.data(), id: d.id });
      return item && { ...item, deletedAt: Number(d.data().deletedAt) || 0 };
    }).filter(Boolean);
    if (currentTab === 'data') renderDataStats();
    if (purged || snap.metadata.fromCache) return;
    purged = true;
    const old = trash.filter(isExpired).slice(0, 400);
    if (!old.length) return;
    const batch = F.writeBatch(db);
    old.forEach(t => batch.delete(F.doc(trashCol, t.id)));
    batch.commit().catch(err => console.error(err));
  }, err => console.error(err));

  F.onSnapshot(col, { includeMetadataChanges: true }, snap => {
    const items = snap.docs.map(d => cleanItem({ ...d.data(), id: d.id })).filter(Boolean);
    const changed = snap.docChanges().length > 0;
    known = new Map(items.map(i => [i.id, pack(i)]));
    expenses = items;
    if (changed) renderCurrentTab();
    updateCard(snap.metadata);
    localStorage.setItem(KEY_STORE, key);
    el('login-screen').classList.add('hidden');
  }, err => {
    console.error(err);
    const denied = err.code === 'permission-denied';
    if (denied) localStorage.removeItem(KEY_STORE);
    setLogin(denied ? 'ลิงก์นี้ใช้ไม่ได้ วางลิงก์ส่วนตัวที่ถูกต้อง' : 'โหลดข้อมูลไม่สำเร็จ เปิดแอปใหม่อีกครั้ง', denied);
  });
}
