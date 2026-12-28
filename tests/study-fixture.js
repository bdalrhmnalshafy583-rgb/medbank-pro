// In-memory compat API for isolated client tests only. No Firebase project is contacted.
function studyFixture() {
  const rows = new Map(), auth = { currentUser: { uid: 'student-a' } };
  const listeners = new Set();
  let serial = 0;
  const emit = () => listeners.forEach(f => f());
  function collection(path) {
    return {
      onSnapshot(fn) { fn({docs:[], forEach(){}, docChanges(){return []}}); return ()=>{}; },
      doc(id = String(++serial).padStart(20, '0')) {
        const key = path + '/' + id;
        return {
          id, key, collection: name => collection(key + '/' + name),
          get: async () => ({ id, exists: rows.has(key), data: () => rows.get(key) }),
          set: async (data, opts) => {
            if (db.fail) throw Error('offline');
            rows.set(key, opts?.merge ? {...rows.get(key),...data} : data); emit();
          },
          delete: async () => { rows.delete(key); emit(); }
        };
      },
      orderBy() { return this.where('__unused','==',undefined); },
      where(field, op, value, filters = []) {
        const conditions = [...filters, [field,op,value]];
        const query = {
          where: (f,o,v) => collection(path).where(f,o,v,conditions),
          limit() { return query; },
          async get() {
            const docs = [];
            for (const [key, data] of rows) {
              if (key.slice(0, key.lastIndexOf('/')) !== path) continue;
              if (conditions.some(([f,o,v])=>o === '==' ? data[f] !== v : !data[f]?.includes(v))) continue;
              docs.push({ id: key.split('/').pop(), data: () => data });
            }
            return { docs };
          },
          onSnapshot(cb) {
            if (path === "live_questions") { cb({docChanges(){return []}}); return ()=>{}; }
            const notify = () => query.get().then(cb);
            listeners.add(notify);
            notify();
            return () => listeners.delete(notify);
          }
        };
        return query;
      }
    };
  }
  function batch() {
    const writes = [];
    const write = (ref, data) => writes.push(() => rows.set(ref.key, { ...rows.get(ref.key), ...data }));
    return {
      get: ref => ref.get(), set: write, update: write,
      async commit() {
        if (db.fail) throw Error('offline');
        writes.forEach(f => f());
        emit();
      }
    };
  }
  const db = { collection, batch, async runTransaction(fn) {
    const tx = batch(), result = await fn(tx);
    await tx.commit();
    return result;
  }};
  return { db, rows, listeners, auth, firebase: { auth: () => auth, firestore: () => db } };
}
if (typeof module !== 'undefined') module.exports = studyFixture;
