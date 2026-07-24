// backup.js — full data export/import as a single JSON file.
// Photos (Blobs) are base64-encoded for portability.

const BACKUP_VERSION = 1;

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result); // data URL
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function base64ToBlob(dataUrl) {
  return fetch(dataUrl).then((r) => r.blob());
}

const Backup = {
  async exportAll() {
    const [items, locations, photosRaw, movements] = await Promise.all([
      DB.getAllItems(),
      DB.getAllLocations(),
      DB._raw.getAll('photos'),
      DB.getAllMovements(),
    ]);

    const photos = [];
    for (const p of photosRaw) {
      photos.push({
        id: p.id,
        itemId: p.itemId,
        createdAt: p.createdAt,
        data: await blobToBase64(p.blob),
      });
    }

    const payload = {
      app: 'wms-pwa',
      backupVersion: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      items,
      locations,
      photos,
      movements,
    };

    return payload;
  },

  async exportToFile() {
    const payload = await this.exportAll();
    const json = JSON.stringify(payload);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const a = document.createElement('a');
    a.href = url;
    a.download = `wms-backup-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return payload;
  },

  // mode: 'replace' wipes existing data first; 'merge' upserts by id
  async importFromFile(file, mode = 'replace') {
    const text = await file.text();
    const payload = JSON.parse(text);

    if (!payload || payload.app !== 'wms-pwa' || !Array.isArray(payload.items)) {
      throw new Error('This file does not look like a valid WMS backup.');
    }

    if (mode === 'replace') {
      await Promise.all([
        DB._raw.clearStore('items'),
        DB._raw.clearStore('locations'),
        DB._raw.clearStore('photos'),
        DB._raw.clearStore('movements'),
      ]);
    }

    for (const loc of payload.locations || []) {
      await DB._raw.put('locations', loc);
    }
    for (const item of payload.items || []) {
      await DB._raw.put('items', item);
    }
    for (const mv of payload.movements || []) {
      await DB._raw.put('movements', mv);
    }
    for (const p of payload.photos || []) {
      const blob = await base64ToBlob(p.data);
      await DB._raw.put('photos', { id: p.id, itemId: p.itemId, createdAt: p.createdAt, blob });
    }

    return {
      items: (payload.items || []).length,
      locations: (payload.locations || []).length,
      photos: (payload.photos || []).length,
      movements: (payload.movements || []).length,
    };
  },

  async stats() {
    const [items, locations, photos, movements] = await Promise.all([
      DB._raw.countStore('items'),
      DB._raw.countStore('locations'),
      DB._raw.countStore('photos'),
      DB._raw.countStore('movements'),
    ]);
    return { items, locations, photos, movements };
  },
};

window.Backup = Backup;
