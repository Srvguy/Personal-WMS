// views.locations.js — location list, detail, and create/edit form.

window.Views = window.Views || {};

Views.locations = {

  async list(container, { query = '' } = {}) {
    const [locations, items] = await Promise.all([DB.getAllLocations(), DB.getAllItems()]);
    const countByLoc = {};
    for (const i of items) if (i.locationId) countByLoc[i.locationId] = (countByLoc[i.locationId] || 0) + 1;

    let filtered = locations;
    if (query) {
      const q = query.toLowerCase();
      filtered = filtered.filter((l) => (l.code || '').toLowerCase().includes(q) || (l.description || '').toLowerCase().includes(q));
    }
    filtered.sort((a, b) => (a.code || '').localeCompare(b.code || ''));

    container.innerHTML = `
      <div class="view-header">
        <h1>Locations</h1>
        <button class="btn btn-primary" id="add-loc-btn">+ Add location</button>
      </div>
      <div class="toolbar">
        <input type="search" id="loc-search" placeholder="Search location code…" value="${UI.escapeHtml(query)}" />
        <button class="btn btn-secondary" id="scan-loc-btn">📷 Scan</button>
      </div>
      <div class="item-count">${filtered.length} location${filtered.length === 1 ? '' : 's'}</div>
      <div class="location-grid" id="loc-grid"></div>
    `;

    const grid = container.querySelector('#loc-grid');
    if (filtered.length === 0) {
      grid.innerHTML = `<div class="empty-state">No locations yet. Add one to start putting items away.</div>`;
    } else {
      for (const loc of filtered) {
        grid.appendChild(UI.el(`
          <a class="location-card" href="#/locations/${loc.id}">
            <div class="location-code mono">${UI.escapeHtml(loc.code)}</div>
            <div class="location-desc">${UI.escapeHtml(loc.description || '')}</div>
            <div class="location-count">${countByLoc[loc.id] || 0} item${(countByLoc[loc.id] || 0) === 1 ? '' : 's'}</div>
          </a>
        `));
      }
    }

    container.querySelector('#add-loc-btn').addEventListener('click', () => { location.hash = '#/locations/new'; });
    container.querySelector('#loc-search').addEventListener('input', (e) => App.navigate('#/locations', { query: e.target.value }));
    container.querySelector('#scan-loc-btn').addEventListener('click', async () => {
      try {
        const code = await Scanner.open({ title: 'Scan location barcode' });
        const loc = await DB.findLocationByCode(code);
        if (loc) location.hash = `#/locations/${loc.id}`;
        else UI.toast(`No location found for "${code}"`, { type: 'error' });
      } catch (e) { /* cancelled */ }
    });
  },

  async detail(container, locId) {
    const loc = await DB.getLocation(locId);
    if (!loc) { container.innerHTML = `<div class="empty-state">Location not found.</div>`; return; }
    const items = await DB.getItemsByLocation(locId);

    container.innerHTML = `
      <div class="view-header">
        <a class="back-link" href="#/locations">← Locations</a>
      </div>
      <h1 class="mono">${UI.escapeHtml(loc.code)}</h1>
      <p class="location-desc-detail">${UI.escapeHtml(loc.description || 'No description')}</p>

      <div class="button-row">
        <button class="btn btn-secondary" id="edit-loc-btn">Edit</button>
        <button class="btn btn-secondary" id="print-loc-btn">Print label</button>
        <button class="btn btn-secondary" id="putaway-here-btn">Put away here</button>
        <button class="btn btn-danger" id="delete-loc-btn">Delete</button>
      </div>

      <h2 class="section-title">Items here (${items.length})</h2>
      <div class="item-list" id="loc-item-list"></div>
    `;

    const listEl = container.querySelector('#loc-item-list');
    if (items.length === 0) {
      listEl.innerHTML = `<div class="empty-state-small">Nothing stored here yet.</div>`;
    } else {
      for (const item of items) {
        listEl.appendChild(UI.el(`
          <a class="item-row" href="#/items/${item.id}">
            <div class="item-thumb">📦</div>
            <div class="item-row-main">
              <div class="item-row-title">${UI.escapeHtml(item.title || 'Untitled item')}</div>
              <div class="item-row-meta"><span class="mono">${UI.escapeHtml(item.sku || '—')}</span></div>
            </div>
          </a>
        `));
      }
    }

    container.querySelector('#edit-loc-btn').addEventListener('click', () => { location.hash = `#/locations/${loc.id}/edit`; });
    container.querySelector('#print-loc-btn').addEventListener('click', () => {
      Labels.printLabels([{ code: loc.code, title: loc.code, subtitle: loc.description }]);
    });
    container.querySelector('#putaway-here-btn').addEventListener('click', () => { location.hash = `#/putaway?locationId=${loc.id}`; });
    container.querySelector('#delete-loc-btn').addEventListener('click', async () => {
      if (items.length > 0) {
        UI.toast('Move items out of this location before deleting it.', { type: 'error' });
        return;
      }
      const ok = await UI.confirm(`Delete location "${UI.escapeHtml(loc.code)}"?`, { danger: true, confirmText: 'Delete' });
      if (ok) { await DB.deleteLocation(loc.id); UI.toast('Location deleted'); location.hash = '#/locations'; }
    });
  },

  async form(container, locId) {
    const isEdit = !!locId;
    const loc = isEdit ? await DB.getLocation(locId) : { code: Labels.generateLocationCode() };

    container.innerHTML = `
      <div class="view-header">
        <a class="back-link" href="${isEdit ? '#/locations/' + locId : '#/locations'}">← Cancel</a>
      </div>
      <h1>${isEdit ? 'Edit location' : 'Add location'}</h1>
      <form id="loc-form" class="form">
        <label>Code
          <input type="text" name="code" class="mono" value="${UI.escapeHtml(loc.code || '')}" required />
        </label>
        <label>Description
          <input type="text" name="description" value="${UI.escapeHtml(loc.description || '')}" placeholder="e.g. Garage shelf B, row 2" />
        </label>
        <div class="button-row">
          <button type="submit" class="btn btn-primary">Save location</button>
        </div>
      </form>
    `;

    container.querySelector('#loc-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const toSave = { ...(isEdit ? loc : {}), code: fd.get('code').trim(), description: fd.get('description').trim() };
      try {
        const saved = await DB.saveLocation(toSave);
        UI.toast('Location saved');
        location.hash = `#/locations/${saved.id}`;
      } catch (err) {
        UI.toast('Could not save — code may already be in use.', { type: 'error' });
      }
    });
  },
};
