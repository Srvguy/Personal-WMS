// db.js — IndexedDB wrapper. No external deps.
// Stores: items, locations, photos, movements, settings

const DB_NAME = 'wms-db';
const DB_VERSION = 1;

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (e) => {
      const db = e.target.result;

      if (!db.objectStoreNames.contains('items')) {
        const items = db.createObjectStore('items', { keyPath: 'id' });
        items.createIndex('sku', 'sku', { unique: true });
        items.createIndex('barcode', 'barcode', { unique: false });
        items.createIndex('locationId', 'locationId', { unique: false });
        items.createIndex('status', 'status', { unique: false });
        items.createIndex('dateAcquired', 'dateAcquired', { unique: false });
      }

      if (!db.objectStoreNames.contains('locations')) {
        const locations = db.createObjectStore('locations', { keyPath: 'id' });
        locations.createIndex('code', 'code', { unique: true });
      }

      if (!db.objectStoreNames.contains('photos')) {
        const photos = db.createObjectStore('photos', { keyPath: 'id' });
        photos.createIndex('itemId', 'itemId', { unique: false });
      }

      if (!db.objectStoreNames.contains('movements')) {
        const movements = db.createObjectStore('movements', { keyPath: 'id' });
        movements.createIndex('itemId', 'itemId', { unique: false });
        movements.createIndex('timestamp', 'timestamp', { unique: false });
      }

      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
    };

    req.onsuccess = (e) => resolve(e.target.result);
    req.onerror = (e) => reject(e.target.error);
  });
  return dbPromise;
}

function tx(storeNames, mode = 'readonly') {
  return openDB().then((db) => db.transaction(storeNames, mode));
}

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function genId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

// Generic CRUD helpers -------------------------------------------------

async function put(store, value) {
  const t = await tx([store], 'readwrite');
  const result = await reqToPromise(t.objectStore(store).put(value));
  return result;
}

async function get(store, key) {
  const t = await tx([store], 'readonly');
  return reqToPromise(t.objectStore(store).get(key));
}

async function del(store, key) {
  const t = await tx([store], 'readwrite');
  return reqToPromise(t.objectStore(store).delete(key));
}

async function getAll(store) {
  const t = await tx([store], 'readonly');
  return reqToPromise(t.objectStore(store).getAll());
}

async function getAllByIndex(store, indexName, value) {
  const t = await tx([store], 'readonly');
  return reqToPromise(t.objectStore(store).index(indexName).getAll(value));
}

async function clearStore(store) {
  const t = await tx([store], 'readwrite');
  return reqToPromise(t.objectStore(store).clear());
}

async function countStore(store) {
  const t = await tx([store], 'readonly');
  return reqToPromise(t.objectStore(store).count());
}

// Domain-specific API ----------------------------------------------------

const DB = {
  genId,

  // Items
  async saveItem(item) {
    if (!item.id) item.id = genId('item');
    item.updatedAt = Date.now();
    if (!item.createdAt) item.createdAt = item.updatedAt;
    await put('items', item);
    return item;
  },
  getItem: (id) => get('items', id),
  getAllItems: () => getAll('items'),
  getItemsByLocation: (locationId) => getAllByIndex('items', 'locationId', locationId),
  deleteItem: async (id) => {
    // also remove photos + movements for this item
    const photos = await getAllByIndex('photos', 'itemId', id);
    for (const p of photos) await del('photos', p.id);
    const moves = await getAllByIndex('movements', 'itemId', id);
    for (const m of moves) await del('movements', m.id);
    return del('items', id);
  },
  async findItemByBarcode(barcode) {
    const all = await getAll('items');
    return all.find((i) => i.barcode === barcode || i.sku === barcode) || null;
  },

  // Locations
  async saveLocation(loc) {
    if (!loc.id) loc.id = genId('loc');
    loc.updatedAt = Date.now();
    if (!loc.createdAt) loc.createdAt = loc.updatedAt;
    await put('locations', loc);
    return loc;
  },
  getLocation: (id) => get('locations', id),
  getAllLocations: () => getAll('locations'),
  deleteLocation: (id) => del('locations', id),
  async findLocationByCode(code) {
    const all = await getAll('locations');
    return all.find((l) => l.code === code) || null;
  },

  // Photos (stored as Blobs)
  async savePhoto(itemId, blob) {
    const photo = { id: genId('photo'), itemId, blob, createdAt: Date.now() };
    await put('photos', photo);
    return photo;
  },
  getPhotosForItem: (itemId) => getAllByIndex('photos', 'itemId', itemId),
  deletePhoto: (id) => del('photos', id),

  // Movements (putaway/pick history, location changes)
  async logMovement(itemId, type, fromLocationId, toLocationId, note) {
    const m = {
      id: genId('mv'),
      itemId,
      type, // 'putaway' | 'pick' | 'move' | 'adjust'
      fromLocationId: fromLocationId || null,
      toLocationId: toLocationId || null,
      note: note || '',
      timestamp: Date.now(),
    };
    await put('movements', m);
    return m;
  },
  getMovementsForItem: (itemId) => getAllByIndex('movements', 'itemId', itemId),
  getAllMovements: () => getAll('movements'),

  // Settings (key/value)
  async getSetting(key, fallback = null) {
    const row = await get('settings', key);
    return row ? row.value : fallback;
  },
  async setSetting(key, value) {
    return put('settings', { key, value });
  },

  // Raw access for backup/restore
  _raw: { getAll, put, clearStore, countStore, del, openDB },
};

window.DB = DB;
