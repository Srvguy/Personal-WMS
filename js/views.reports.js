// views.reports.js — aging, inventory value, and dashboard summary.

window.Views = window.Views || {};

Views.reports = {
  async page(container) {
    const items = await DB.getAllItems();
    const inStock = items.filter((i) => i.status !== 'sold');

    const totalValueCents = inStock.reduce((sum, i) => sum + (i.costCents || 0) * (i.quantity || 1), 0);
    const totalUnits = inStock.reduce((sum, i) => sum + (i.quantity || 1), 0);

    const aged = inStock
      .map((i) => ({ item: i, days: UI.daysSince(i.dateAcquired) || 0 }))
      .sort((a, b) => b.days - a.days);

    const buckets = { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };
    for (const a of aged) {
      if (a.days <= 30) buckets['0-30']++;
      else if (a.days <= 60) buckets['31-60']++;
      else if (a.days <= 90) buckets['61-90']++;
      else buckets['90+']++;
    }

    container.innerHTML = `
      <div class="view-header"><h1>Reports</h1></div>

      <div class="stat-grid">
        <div class="stat-card"><div class="stat-value">${UI.fmtMoney(totalValueCents)}</div><div class="stat-label">Inventory cost value</div></div>
        <div class="stat-card"><div class="stat-value">${totalUnits}</div><div class="stat-label">Units in stock</div></div>
        <div class="stat-card"><div class="stat-value">${inStock.length}</div><div class="stat-label">Distinct items</div></div>
      </div>

      <h2 class="section-title">Age of inventory</h2>
      <div class="age-buckets">
        ${Object.entries(buckets).map(([label, count]) => `
          <div class="age-bucket">
            <div class="age-bucket-bar" style="height: ${Math.max(4, count * 6)}px"></div>
            <div class="age-bucket-count">${count}</div>
            <div class="age-bucket-label">${label}d</div>
          </div>
        `).join('')}
      </div>

      <h2 class="section-title">Oldest stock</h2>
      <div class="item-list" id="oldest-list"></div>
    `;

    const listEl = container.querySelector('#oldest-list');
    const oldest = aged.slice(0, 15);
    if (oldest.length === 0) {
      listEl.innerHTML = `<div class="empty-state-small">No items yet.</div>`;
    } else {
      for (const { item, days } of oldest) {
        listEl.appendChild(UI.el(`
          <a class="item-row" href="#/items/${item.id}">
            <div class="item-thumb">📦</div>
            <div class="item-row-main">
              <div class="item-row-title">${UI.escapeHtml(item.title || 'Untitled item')}</div>
              <div class="item-row-meta"><span class="mono">${UI.escapeHtml(item.sku || '')}</span></div>
            </div>
            <div class="item-row-side"><div class="item-row-days">${days}d</div></div>
          </a>
        `));
      }
    }
  },
};

Views.home = {
  async page(container) {
    const [items, locations] = await Promise.all([DB.getAllItems(), DB.getAllLocations()]);
    const inStock = items.filter((i) => i.status !== 'sold');
    const noLocation = inStock.filter((i) => !i.locationId).length;
    const totalValueCents = inStock.reduce((sum, i) => sum + (i.costCents || 0) * (i.quantity || 1), 0);

    container.innerHTML = `
      <div class="view-header"><h1>WMS</h1></div>

      <div class="stat-grid">
        <div class="stat-card"><div class="stat-value">${inStock.length}</div><div class="stat-label">Items in stock</div></div>
        <div class="stat-card"><div class="stat-value">${locations.length}</div><div class="stat-label">Locations</div></div>
        <div class="stat-card"><div class="stat-value">${UI.fmtMoney(totalValueCents)}</div><div class="stat-label">Inventory value</div></div>
      </div>

      ${noLocation > 0 ? `<div class="alert-banner"><a href="#/items?filter=no_location">${noLocation} item${noLocation === 1 ? '' : 's'} need a location →</a></div>` : ''}

      <h2 class="section-title">Quick actions</h2>
      <div class="quick-actions">
        <a class="quick-action" href="#/items/new"><span class="quick-action-icon">＋</span><span>Add item</span></a>
        <a class="quick-action" id="qa-scan"><span class="quick-action-icon">📷</span><span>Scan to look up</span></a>
        <a class="quick-action" href="#/putaway"><span class="quick-action-icon">📥</span><span>Put away</span></a>
        <a class="quick-action" href="#/pick"><span class="quick-action-icon">📤</span><span>Pick</span></a>
        <a class="quick-action" href="#/locations/new"><span class="quick-action-icon">🏷️</span><span>Add location</span></a>
        <a class="quick-action" href="#/reports"><span class="quick-action-icon">📊</span><span>Reports</span></a>
      </div>
    `;

    container.querySelector('#qa-scan').addEventListener('click', async () => {
      try {
        const code = await Scanner.open({ title: 'Scan barcode' });
        const item = await DB.findItemByBarcode(code);
        if (item) { location.hash = `#/items/${item.id}`; return; }
        const loc = await DB.findLocationByCode(code);
        if (loc) { location.hash = `#/locations/${loc.id}`; return; }
        const go = await UI.confirm(`No match for "${UI.escapeHtml(code)}". Create a new item with this barcode?`, { confirmText: 'Create item' });
        if (go) location.hash = `#/items/new?barcode=${encodeURIComponent(code)}`;
      } catch (e) { /* cancelled */ }
    });
  },
};
