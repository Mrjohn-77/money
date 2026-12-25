// Shared expenses: login + live sync. Uses the globals defined in index.html.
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
  el('login-other').classList.add('hidden');
}

async function start() {
  setLogin('กำลังเชื่อมต่อ...', false);
  const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
  const [{ initializeApp }, A, F] = await Promise.all(
    ['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map(f => import(SDK + f)));

  const app = initializeApp(config);
  const auth = A.getAuth(app);
  const db = F.initializeFirestore(app, {
    localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() })
  });
  if (window.FIREBASE_EMULATOR) {
    A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    F.connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }

  const col = F.collection(db, 'households', 'main', 'expenses');
  const MIGRATED_KEY = 'tae_june_migrated_v1';
  let known = new Map(); // id -> JSON of what the shared list holds
  let stop = null;
  const pack = item => JSON.stringify(cleanItem(item));

  // Sends only what changed on this device compared with the shared list
  window.cloudSave = async list => {
    const ops = [];
    const ids = new Set();
    for (const raw of list) {
      const item = cleanItem(raw);
      if (!item) continue;
      ids.add(item.id);
      if (known.get(item.id) !== JSON.stringify(item)) ops.push(b => b.set(F.doc(col, item.id), item));
    }
    for (const id of known.keys()) if (!ids.has(id)) ops.push(b => b.delete(F.doc(col, id)));
    try {
      const commits = [];
      for (let i = 0; i < ops.length; i += 400) {
        const batch = F.writeBatch(db);
        ops.slice(i, i + 400).forEach(op => op(batch));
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
  el('import-replace-note').textContent = 'ลบข้อมูลของทั้งสองคนแล้วแทนที่ด้วยไฟล์นี้';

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

  const logout = () => A.signOut(auth);
  el('cloud-logout').addEventListener('click', logout);
  el('login-other').addEventListener('click', logout);

  el('login-form').addEventListener('submit', async e => {
    e.preventDefault();
    el('login-submit').disabled = true;
    try {
      await A.signInWithEmailAndPassword(auth, el('login-email').value.trim(), el('login-password').value);
      el('login-password').value = '';
    } catch (err) {
      setLogin(err.code === 'auth/network-request-failed' ? 'ไม่มีอินเทอร์เน็ต ลองใหม่อีกครั้ง'
        : err.code === 'auth/too-many-requests' ? 'ลองหลายครั้งเกินไป รอสักครู่แล้วลองใหม่'
        : 'อีเมลหรือรหัสผ่านไม่ถูกต้อง', true);
    } finally {
      el('login-submit').disabled = false;
    }
  });

  A.onAuthStateChanged(auth, user => {
    if (stop) stop();
    stop = null;
    known = new Map();
    expenses = [];
    renderCurrentTab();
    if (!user) return setLogin('เข้าสู่ระบบเพื่อใช้ข้อมูลร่วมกัน', true);

    setLogin('กำลังโหลดข้อมูล...', false);
    el('cloud-email').textContent = user.email;
    stop = F.onSnapshot(col, { includeMetadataChanges: true }, snap => {
      const items = snap.docs.map(d => cleanItem({ ...d.data(), id: d.id })).filter(Boolean);
      const changed = snap.docChanges().length > 0;
      known = new Map(items.map(i => [i.id, pack(i)]));
      expenses = items;
      if (changed) renderCurrentTab();
      updateCard(snap.metadata);
      el('login-screen').classList.add('hidden');
    }, err => {
      console.error(err);
      setLogin(err.code === 'permission-denied' ? 'บัญชีนี้ไม่มีสิทธิ์ดูข้อมูล' : 'โหลดข้อมูลไม่สำเร็จ เปิดแอปใหม่อีกครั้ง', false);
      el('login-other').classList.remove('hidden');
    });
  });
}
