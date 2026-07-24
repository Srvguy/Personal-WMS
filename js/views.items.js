// views.items.js — item list, detail, and create/edit form.

window.Views = window.Views || {};

Views.items = {

  async list(container, { query = '', filter = 'all' } = {}) {
    const [items, locations] = await Promise.all([DB.getAllItems(), DB.getAllLocations()]);
    const locById = Object.fromEntries(locations.map((l) => [l.id, l]));

    let filtered = items;
    if (filter === 'in_stock') filtered = filtered.filter((i) => i.status !== 'sold' && i.status !== 'picked');
    if (filter === 'no_location') filtered = filtered.filter((i) => !i.locationId);
    if (filter === 'stale') filtered = filtered.filter((i) => UI.daysSince(i.dateAcquired) >= 90);

    if (query) {
      const q = query.toLowerCase();
      filtered = filtered.filter((i) =>
        (i.title || '').toLowerCase().includes(q) ||
        (i.sku || '').toLowerCase().includes(q) ||
        (i.barcode || '').toLowerCase().includes(q)
      );
    }

    filtered.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

    container.innerHTML = `
      <div class="view-header">
        <h1>Inventory</h1>
        <button class="btn btn-primary" id="add-item-btn">+ Add item</button>
      </div>
      <div class="toolbar">
        <input type="search" id="item-search" placeholder="Search title, SKU, barcode…" value="${UI.escapeHtml(query)}" />
        <select id="item-filter">
          <option value="all" ${filter === 'all' ? 'selected' : ''}>All items</option>
          <option value="in_stock" ${filter === 'in_stock' ? 'selected' : ''}>In stock</option>
          <option value="no_location" ${filter === 'no_location' ? 'selected' : ''}>No location</option>
          <option value="stale" ${filter === 'stale' ? 'selected' : ''}>90+ days in stock</option>
        </select>
        <button class="btn btn-secondary" id="scan-lookup-btn">📷 Scan</button>
      </div>
      <div class="item-count">${filtered.length} item${filtered.length === 1 ? '' : 's'}</div>
      <div class="item-list" id="item-list"></div>
    `;

    const listEl = container.querySelector('#item-list');
    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="empty-state">No items match. Try a different search, or add your first item.</div>`;
    } else {
      for (const item of filtered) {
        const loc = item.locationId ? locById[item.locationId] : null;
        const days = UI.daysSince(item.dateAcquired);
        const row = UI.el(`
          <a class="item-row" href="#/items/${item.id}">
            <div class="item-thumb" data-item-id="${item.id}">📦</div>
            <div class="item-row-main">
              <div class="item-row-title">${UI.escapeHtml(item.title || 'Untitled item')}</div>
              <div class="item-row-meta">
                <span class="mono">${UI.escapeHtml(item.sku || '—')}</span>
                ${loc ? `<span class="badge">${UI.escapeHtml(loc.code)}</span>` : '<span class="badge badge-warn">No location</span>'}
                ${item.status === 'sold' ? '<span class="badge badge-muted">Sold</span>' : ''}
              </div>
            </div>
            <div class="item-row-side">
              <div class="mono">${UI.fmtMoney(item.costCents)}</div>
              <div class="item-row-days">${days != null ? days + 'd' : ''}</div>
            </div>
          </a>
        `);
        listEl.appendChild(row);
        this._loadThumb(item.id, row.querySelector('.item-thumb'));
      }
    }

    container.querySelector('#add-item-btn').addEventListener('click', () => { location.hash = '#/items/new'; });
    container.querySelector('#item-search').addEventListener('input', (e) => {
      App.navigate('#/items', { query: e.target.value, filter });
    });
    container.querySelector('#item-filter').addEventListener('change', (e) => {
      App.navigate('#/items', { query, filter: e.target.value });
    });
    container.querySelector('#scan-lookup-btn').addEventListener('click', async () => {
      try {
        const code = await Scanner.open({ title: 'Scan item barcode' });
        const item = await DB.findItemByBarcode(code);
        if (item) { location.hash = `#/items/${item.id}`; }
        else {
          const go = await UI.confirm(`No item found for "${UI.escapeHtml(code)}". Create a new item with this barcode?`, { confirmText: 'Create item' });
          if (go) location.hash = `#/items/new?barcode=${encodeURIComponent(code)}`;
        }
      } catch (e) { /* cancelled */ }
    });
  },

  async _loadThumb(itemId, el) {
    const photos = await DB.getPhotosForItem(itemId);
    if (photos[0]) {
      const url = URL.createObjectURL(photos[0].blob);
      el.style.backgroundImage = `url(${url})`;
      el.textContent = '';
    }
  },

  async detail(container, itemId) {
    const item = await DB.getItem(itemId);
    if (!item) { container.innerHTML = `<div class="empty-state">Item not found.</div>`; return; }
    const [location, photos, movements] = await Promise.all([
      item.locationId ? DB.getLocation(item.locationId) : null,
      DB.getPhotosForItem(itemId),
      DB.getMovementsForItem(itemId),
    ]);
    const days = UI.daysSince(item.dateAcquired);

    container.innerHTML = `
      <div class="view-header">
        <a class="back-link" href="#/items">← Inventory</a>
      </div>
      <div class="photo-strip" id="photo-strip"></div>
      <h1 class="item-title">${UI.escapeHtml(item.title || 'Untitled item')}</h1>
      <div class="badge-row">
        ${location ? `<span class="badge">${UI.escapeHtml(location.code)}</span>` : '<span class="badge badge-warn">No location</span>'}
        <span class="badge badge-muted">${UI.escapeHtml(item.status || 'in_stock')}</span>
        ${days != null ? `<span class="badge">${days} days in stock</span>` : ''}
      </div>

      <div class="detail-grid">
        <div class="detail-label">SKU</div><div class="mono">${UI.escapeHtml(item.sku || '—')}</div>
        <div class="detail-label">Barcode</div><div class="mono">${UI.escapeHtml(item.barcode || '—')}</div>
        <div class="detail-label">Cost</div><div>${UI.fmtMoney(item.costCents)}</div>
        <div class="detail-label">Source</div><div>${UI.escapeHtml(item.source || '—')}</div>
        <div class="detail-label">Date acquired</div><div>${UI.fmtDate(item.dateAcquired)}</div>
        <div class="detail-label">Condition</div><div>${UI.escapeHtml(item.condition || '—')}</div>
        <div class="detail-label">Quantity</div><div>${item.quantity != null ? item.quantity : 1}</div>
        <div class="detail-label">Notes</div><div>${UI.escapeHtml(item.notes || '—')}</div>
      </div>

      <div class="button-row">
        <button class="btn btn-secondary" id="edit-btn">Edit</button>
        <button class="btn btn-secondary" id="print-btn">Print label</button>
        <button class="btn btn-secondary" id="move-btn">Move location</button>
        <button class="btn btn-danger" id="delete-btn">Delete</button>
      </div>

      <h2 class="section-title">History</h2>
      <div class="history-list" id="history-list"></div>
    `;

    const strip = container.querySelector('#photo-strip');
    if (photos.length === 0) {
      strip.innerHTML = `<div class="photo-empty">No photos yet</div>`;
    } else {
      for (const p of photos) {
        const url = URL.createObjectURL(p.blob);
        strip.appendChild(UI.el(`<img class="photo-thumb-large" src="${url}" />`));
      }
    }

    const histEl = container.querySelector('#history-list');
    if (movements.length === 0) {
      histEl.innerHTML = `<div class="empty-state-small">No movements logged yet.</div>`;
    } else {
      movements.sort((a, b) => b.timestamp - a.timestamp);
      for (const m of movements) {
        histEl.appendChild(UI.el(`
          <div class="history-row">
            <span class="badge badge-muted">${m.type}</span>
            <span>${UI.escapeHtml(m.note || '')}</span>
            <span class="history-time">${new Date(m.timestamp).toLocaleString()}</span>
          </div>
        `));
      }
    }

    container.querySelector('#edit-btn').addEventListener('click', () => { location.hash = `#/items/${item.id}/edit`; });
    container.querySelector('#print-btn').addEventListener('click', () => {
      Labels.printLabels([{ code: item.barcode || item.sku, title: item.title, subtitle: item.sku }]);
    });
    container.querySelector('#move-btn').addEventListener('click', () => { location.hash = `#/putaway?itemId=${item.id}`; });
    container.querySelector('#delete-btn').addEventListener('click', async () => {
      const ok = await UI.confirm(`Delete "${UI.escapeHtml(item.title || 'this item')}"? This can't be undone.`, { danger: true, confirmText: 'Delete' });
      if (ok) {
        await DB.deleteItem(item.id);
        UI.toast('Item deleted');
        location.hash = '#/items';
      }
    });
  },

  async form(container, itemId, prefill = {}) {
    const isEdit = !!itemId;
    const item = isEdit ? await DB.getItem(itemId) : {
      sku: Labels.generateSKU(),
      barcode: prefill.barcode || '',
      status: 'in_stock',
      quantity: 1,
      dateAcquired: Date.now(),
    };
    const locations = await DB.getAllLocations();
    const existingPhotos = isEdit ? await DB.getPhotosForItem(itemId) : [];

    container.innerHTML = `
      <div class="view-header">
        <a class="back-link" href="${isEdit ? '#/items/' + itemId : '#/items'}">← Cancel</a>
      </div>
      <h1>${isEdit ? 'Edit item' : 'Add item'}</h1>
      <form id="item-form" class="form">
        <label>Title
          <input type="text" name="title" value="${UI.escapeHtml(item.title || '')}" placeholder="e.g. Vintage Pyrex Bowl" required />
        </label>

        <div class="form-row">
          <label>SKU
            <input type="text" name="sku" class="mono" value="${UI.escapeHtml(item.sku || '')}" required />
          </label>
          <label>Barcode
            <div class="input-with-btn">
              <input type="text" name="barcode" class="mono" value="${UI.escapeHtml(item.barcode || '')}" placeholder="Manufacturer barcode" />
              <button type="button" class="btn-icon" id="scan-barcode-btn">📷</button>
            </div>
          </label>
        </div>

        <div class="form-row">
          <label>Cost ($)
            <input type="number" step="0.01" min="0" name="cost" value="${item.costCents != null ? (item.costCents / 100).toFixed(2) : ''}" />
          </label>
          <label>Quantity
            <input type="number" min="0" step="1" name="quantity" value="${item.quantity != null ? item.quantity : 1}" />
          </label>
        </div>

        <div class="form-row">
          <label>Source
            <input type="text" name="source" value="${UI.escapeHtml(item.source || '')}" placeholder="e.g. Estate sale, Thrift store" />
          </label>
          <label>Condition
            <select name="condition">
              ${['new', 'like_new', 'good', 'fair', 'poor'].map((c) => `<option value="${c}" ${item.condition === c ? 'selected' : ''}>${c.replace('_', ' ')}</option>`).join('')}
            </select>
          </label>
        </div>

        <label>Date acquired
          <input type="date" name="dateAcquired" value="${item.dateAcquired ? new Date(item.dateAcquired).toISOString().slice(0, 10) : ''}" />
        </label>

        <label>Location
          <select name="locationId">
            <option value="">No location assigned</option>
            ${locations.map((l) => `<option value="${l.id}" ${item.locationId === l.id ? 'selected' : ''}>${UI.escapeHtml(l.code)}${l.description ? ' — ' + UI.escapeHtml(l.description) : ''}</option>`).join('')}
          </select>
        </label>

        <label>Status
          <select name="status">
            ${['in_stock', 'listed', 'sold'].map((s) => `<option value="${s}" ${item.status === s ? 'selected' : ''}>${s.replace('_', ' ')}</option>`).join('')}
          </select>
        </label>

        <label>Notes
          <textarea name="notes" rows="3">${UI.escapeHtml(item.notes || '')}</textarea>
        </label>

        <label>Photos
          <input type="file" id="photo-input" accept="image/*" capture="environment" multiple />
        </label>
        <div class="photo-strip" id="photo-preview"></div>

        <div class="button-row">
          <button type="submit" class="btn btn-primary">Save item</button>
        </div>
      </form>
    `;

    const previewEl = container.querySelector('#photo-preview');
    const newFiles = [];
    const existingPhotoIds = existingPhotos.map((p) => p.id);
    const removedPhotoIds = new Set();

    function renderPreview() {
      previewEl.innerHTML = '';
      for (const p of existingPhotos) {
        if (removedPhotoIds.has(p.id)) continue;
        const url = URL.createObjectURL(p.blob);
        const wrap = UI.el(`<div class="photo-thumb-wrap"><img class="photo-thumb-large" src="${url}"/><button type="button" class="photo-remove" data-id="${p.id}">✕</button></div>`);
        wrap.querySelector('.photo-remove').addEventListener('click', () => { removedPhotoIds.add(p.id); renderPreview(); });
        previewEl.appendChild(wrap);
      }
      newFiles.forEach((file, idx) => {
        const url = URL.createObjectURL(file);
        const wrap = UI.el(`<div class="photo-thumb-wrap"><img class="photo-thumb-large" src="${url}"/><button type="button" class="photo-remove" data-idx="${idx}">✕</button></div>`);
        wrap.querySelector('.photo-remove').addEventListener('click', () => { newFiles.splice(idx, 1); renderPreview(); });
        previewEl.appendChild(wrap);
      });
    }
    renderPreview();

    container.querySelector('#photo-input').addEventListener('change', (e) => {
      for (const f of e.target.files) newFiles.push(f);
      renderPreview();
    });

    container.querySelector('#scan-barcode-btn').addEventListener('click', async () => {
      try {
        const code = await Scanner.open({ title: 'Scan barcode' });
        container.querySelector('input[name="barcode"]').value = code;
      } catch (e) { /* cancelled */ }
    });

    container.querySelector('#item-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const costVal = fd.get('cost');
      const toSave = {
        ...(isEdit ? item : {}),
        title: fd.get('title').trim(),
        sku: fd.get('sku').trim(),
        barcode: fd.get('barcode').trim(),
        costCents: costVal ? Math.round(parseFloat(costVal) * 100) : null,
        quantity: parseInt(fd.get('quantity'), 10) || 0,
        source: fd.get('source').trim(),
        condition: fd.get('condition'),
        dateAcquired: fd.get('dateAcquired') ? new Date(fd.get('dateAcquired')).getTime() : Date.now(),
        locationId: fd.get('locationId') || null,
        status: fd.get('status'),
        notes: fd.get('notes').trim(),
      };

      try {
        const saved = await DB.saveItem(toSave);
        for (const id of removedPhotoIds) await DB.deletePhoto(id);
        for (const file of newFiles) await DB.savePhoto(saved.id, file);
        if (!isEdit) await DB.logMovement(saved.id, 'adjust', null, saved.locationId, 'Item created');
        UI.toast('Item saved');
        location.hash = `#/items/${saved.id}`;
      } catch (err) {
        UI.toast(err.message.includes('uniqueness') || err.name === 'ConstraintError' ? 'That SKU is already in use.' : 'Could not save item.', { type: 'error' });
      }
    });
  },
};
