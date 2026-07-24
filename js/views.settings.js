// views.settings.js — backup/restore and app preferences.

window.Views = window.Views || {};

Views.settings = {
  async page(container) {
    const stats = await Backup.stats();
    const labelSize = await DB.getSetting('labelSize', 'medium');

    container.innerHTML = `
      <div class="view-header"><h1>Settings</h1></div>

      <h2 class="section-title">Backup & restore</h2>
      <p class="hint">Your data lives only on this device. Export a backup regularly, and keep a copy somewhere safe (cloud drive, email to yourself, etc).</p>

      <div class="stat-grid">
        <div class="stat-card"><div class="stat-value">${stats.items}</div><div class="stat-label">Items</div></div>
        <div class="stat-card"><div class="stat-value">${stats.locations}</div><div class="stat-label">Locations</div></div>
        <div class="stat-card"><div class="stat-value">${stats.photos}</div><div class="stat-label">Photos</div></div>
      </div>

      <div class="button-row">
        <button class="btn btn-primary" id="export-btn">⬇ Export backup</button>
      </div>

      <div class="settings-block">
        <label>Restore from a backup file
          <input type="file" id="import-file" accept="application/json" />
        </label>
        <div class="button-row">
          <button class="btn btn-secondary" id="import-merge-btn" disabled>Merge into current data</button>
          <button class="btn btn-danger" id="import-replace-btn" disabled>Replace all current data</button>
        </div>
      </div>

      <h2 class="section-title">Label printing</h2>
      <label>Default label size
        <select id="label-size">
          <option value="small" ${labelSize === 'small' ? 'selected' : ''}>Small (1.5" × 1")</option>
          <option value="medium" ${labelSize === 'medium' ? 'selected' : ''}>Medium (2.25" × 1.25")</option>
          <option value="large" ${labelSize === 'large' ? 'selected' : ''}>Large (3" × 2")</option>
        </select>
      </label>
    `;

    container.querySelector('#export-btn').addEventListener('click', async () => {
      try {
        await Backup.exportToFile();
        UI.toast('Backup downloaded');
      } catch (err) {
        UI.toast('Export failed: ' + err.message, { type: 'error' });
      }
    });

    const fileInput = container.querySelector('#import-file');
    const mergeBtn = container.querySelector('#import-merge-btn');
    const replaceBtn = container.querySelector('#import-replace-btn');
    fileInput.addEventListener('change', () => {
      const has = fileInput.files.length > 0;
      mergeBtn.disabled = !has;
      replaceBtn.disabled = !has;
    });

    mergeBtn.addEventListener('click', () => this._doImport(fileInput, 'merge'));
    replaceBtn.addEventListener('click', () => this._doImport(fileInput, 'replace'));

    container.querySelector('#label-size').addEventListener('change', async (e) => {
      await DB.setSetting('labelSize', e.target.value);
      UI.toast('Default label size saved');
    });
  },

  async _doImport(fileInput, mode) {
    const file = fileInput.files[0];
    if (!file) return;
    const warning = mode === 'replace'
      ? 'This will erase all current data on this device and replace it with the backup. Continue?'
      : 'This will add records from the backup, overwriting any with matching IDs. Continue?';
    const ok = await UI.confirm(warning, { danger: mode === 'replace', confirmText: 'Restore' });
    if (!ok) return;
    try {
      const result = await Backup.importFromFile(file, mode);
      UI.toast(`Restored ${result.items} items, ${result.locations} locations, ${result.photos} photos`);
      location.hash = '#/';
    } catch (err) {
      UI.toast('Restore failed: ' + err.message, { type: 'error' });
    }
  },
};
