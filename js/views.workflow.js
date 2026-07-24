// views.workflow.js — putaway and picking scan-driven flows.

window.Views = window.Views || {};

Views.workflow = {

  // --- PUTAWAY: scan/select item, then scan/select location, confirm ---
  async putaway(container, { itemId = '', locationId = '' } = {}) {
    let item = itemId ? await DB.getItem(itemId) : null;
    let loc = locationId ? await DB.getLocation(locationId) : null;

    const render = () => {
      container.innerHTML = `
        <div class="view-header"><a class="back-link" href="#/">← Home</a></div>
        <h1>Put away</h1>
        <p class="hint">Scan or pick the item, then scan or pick the location.</p>

        <div class="workflow-step ${item ? 'done' : ''}">
          <div class="workflow-step-label">1. Item</div>
          ${item ? `
            <div class="workflow-picked">
              <strong>${UI.escapeHtml(item.title || 'Untitled item')}</strong>
              <span class="mono">${UI.escapeHtml(item.sku || '')}</span>
              <button class="btn-icon" id="clear-item">✕</button>
            </div>
          ` : `
            <div class="button-row">
              <button class="btn btn-secondary" id="scan-item-btn">📷 Scan item</button>
              <button class="btn btn-secondary" id="pick-item-btn">Choose from list</button>
            </div>
          `}
        </div>

        <div class="workflow-step ${loc ? 'done' : ''}">
          <div class="workflow-step-label">2. Location</div>
          ${loc ? `
            <div class="workflow-picked">
              <strong class="mono">${UI.escapeHtml(loc.code)}</strong>
              <span>${UI.escapeHtml(loc.description || '')}</span>
              <button class="btn-icon" id="clear-loc">✕</button>
            </div>
          ` : `
            <div class="button-row">
              <button class="btn btn-secondary" id="scan-loc-btn">📷 Scan location</button>
              <button class="btn btn-secondary" id="pick-loc-btn">Choose from list</button>
            </div>
          `}
        </div>

        <div class="button-row">
          <button class="btn btn-primary" id="confirm-putaway-btn" ${item && loc ? '' : 'disabled'}>Confirm put away</button>
        </div>
      `;

      if (item) container.querySelector('#clear-item').addEventListener('click', () => { item = null; render(); });
      else {
        container.querySelector('#scan-item-btn').addEventListener('click', async () => {
          try {
            const code = await Scanner.open({ title: 'Scan item barcode' });
            const found = await DB.findItemByBarcode(code);
            if (found) { item = found; render(); }
            else UI.toast('No item found for that code.', { type: 'error' });
          } catch (e) { /* cancelled */ }
        });
        container.querySelector('#pick-item-btn').addEventListener('click', async () => {
          const picked = await Views.workflow._pickerModal('items');
          if (picked) { item = picked; render(); }
        });
      }

      if (loc) container.querySelector('#clear-loc').addEventListener('click', () => { loc = null; render(); });
      else {
        container.querySelector('#scan-loc-btn').addEventListener('click', async () => {
          try {
            const code = await Scanner.open({ title: 'Scan location barcode' });
            const found = await DB.findLocationByCode(code);
            if (found) { loc = found; render(); }
            else UI.toast('No location found for that code.', { type: 'error' });
          } catch (e) { /* cancelled */ }
        });
        container.querySelector('#pick-loc-btn').addEventListener('click', async () => {
          const picked = await Views.workflow._pickerModal('locations');
          if (picked) { loc = picked; render(); }
        });
      }

      const confirmBtn = container.querySelector('#confirm-putaway-btn');
      if (confirmBtn) {
        confirmBtn.addEventListener('click', async () => {
          const fromLocationId = item.locationId || null;
          item.locationId = loc.id;
          item.status = item.status === 'sold' ? item.status : 'in_stock';
          await DB.saveItem(item);
          await DB.logMovement(item.id, 'putaway', fromLocationId, loc.id, `Put away at ${loc.code}`);
          UI.toast(`${item.title || 'Item'} → ${loc.code}`);
          item = null; loc = null;
          render();
        });
      }
    };

    render();
  },

  // --- PICKING: build a list of items to pull, mark them picked ---
  async pick(container) {
    const queue = [];

    const render = () => {
      container.innerHTML = `
        <div class="view-header"><a class="back-link" href="#/">← Home</a></div>
        <h1>Pick</h1>
        <p class="hint">Scan items to add them to your pick list, then mark them picked once you've pulled them.</p>

        <div class="button-row">
          <button class="btn btn-secondary" id="scan-pick-btn">📷 Scan item</button>
          <button class="btn btn-secondary" id="add-pick-btn">Choose from list</button>
        </div>

        <div class="item-count">${queue.length} on pick list</div>
        <div class="item-list" id="pick-list"></div>

        <div class="button-row">
          <button class="btn btn-primary" id="print-pick-list-btn" ${queue.length ? '' : 'disabled'}>Print pick list</button>
          <button class="btn btn-danger" id="mark-all-picked-btn" ${queue.length ? '' : 'disabled'}>Mark all picked</button>
        </div>
      `;

      const listEl = container.querySelector('#pick-list');
      if (queue.length === 0) {
        listEl.innerHTML = `<div class="empty-state">Nothing on the pick list yet.</div>`;
      } else {
        queue.forEach((item, idx) => {
          listEl.appendChild(UI.el(`
            <div class="item-row">
              <div class="item-thumb">📦</div>
              <div class="item-row-main">
                <div class="item-row-title">${UI.escapeHtml(item.title || 'Untitled item')}</div>
                <div class="item-row-meta"><span class="mono">${UI.escapeHtml(item.sku || '')}</span></div>
              </div>
              <button class="btn-icon" data-idx="${idx}">✕</button>
            </div>
          `));
        });
        listEl.querySelectorAll('button[data-idx]').forEach((btn) => {
          btn.addEventListener('click', () => { queue.splice(parseInt(btn.dataset.idx, 10), 1); render(); });
        });
      }

      container.querySelector('#scan-pick-btn').addEventListener('click', async () => {
        try {
          const code = await Scanner.open({ title: 'Scan item to pick' });
          const found = await DB.findItemByBarcode(code);
          if (found) {
            if (queue.some((q) => q.id === found.id)) UI.toast('Already on the list.');
            else { queue.push(found); render(); }
          } else UI.toast('No item found for that code.', { type: 'error' });
        } catch (e) { /* cancelled */ }
      });

      container.querySelector('#add-pick-btn').addEventListener('click', async () => {
        const picked = await Views.workflow._pickerModal('items');
        if (picked && !queue.some((q) => q.id === picked.id)) { queue.push(picked); render(); }
      });

      const printBtn = container.querySelector('#print-pick-list-btn');
      if (printBtn) printBtn.addEventListener('click', () => {
        const win = window.open('', '_blank');
        win.document.write(`<h1>Pick list</h1><ol>${queue.map((i) => `<li>${UI.escapeHtml(i.title || i.sku)} — <b>${UI.escapeHtml(i.sku || '')}</b> ${i.locationId ? '' : '(no location)'}</li>`).join('')}</ol>`);
        win.document.close();
        setTimeout(() => win.print(), 200);
      });

      const markBtn = container.querySelector('#mark-all-picked-btn');
      if (markBtn) markBtn.addEventListener('click', async () => {
        const ok = await UI.confirm(`Mark all ${queue.length} item(s) as picked?`);
        if (!ok) return;
        for (const item of queue) {
          const fromLocationId = item.locationId || null;
          item.status = 'picked';
          await DB.saveItem(item);
          await DB.logMovement(item.id, 'pick', fromLocationId, null, 'Picked for order');
        }
        UI.toast('Items marked picked');
        queue.length = 0;
        render();
      });
    };

    render();
  },

  // Simple search-to-pick modal shared by putaway/pick flows.
  _pickerModal(kind) {
    return new Promise(async (resolve) => {
      const records = kind === 'items' ? await DB.getAllItems() : await DB.getAllLocations();
      const overlay = document.createElement('div');
      overlay.className = 'modal-overlay';
      overlay.innerHTML = `
        <div class="modal modal-large">
          <input type="search" id="picker-search" placeholder="Search…" />
          <div class="picker-list" id="picker-list"></div>
          <div class="modal-actions"><button class="btn btn-secondary" id="picker-cancel">Cancel</button></div>
        </div>
      `;
      document.body.appendChild(overlay);

      const listEl = overlay.querySelector('#picker-list');
      const renderList = (q = '') => {
        const filtered = records.filter((r) => {
          const hay = kind === 'items' ? `${r.title || ''} ${r.sku || ''}` : `${r.code || ''} ${r.description || ''}`;
          return hay.toLowerCase().includes(q.toLowerCase());
        }).slice(0, 50);
        listEl.innerHTML = '';
        for (const r of filtered) {
          const row = UI.el(`<div class="picker-row">${kind === 'items' ? UI.escapeHtml(r.title || r.sku) : `<span class="mono">${UI.escapeHtml(r.code)}</span> ${UI.escapeHtml(r.description || '')}`}</div>`);
          row.addEventListener('click', () => { overlay.remove(); resolve(r); });
          listEl.appendChild(row);
        }
        if (filtered.length === 0) listEl.innerHTML = '<div class="empty-state-small">No matches.</div>';
      };
      renderList();
      overlay.querySelector('#picker-search').addEventListener('input', (e) => renderList(e.target.value));
      overlay.querySelector('#picker-cancel').addEventListener('click', () => { overlay.remove(); resolve(null); });
      overlay.addEventListener('click', (e) => { if (e.target === overlay) { overlay.remove(); resolve(null); } });
    });
  },
};
