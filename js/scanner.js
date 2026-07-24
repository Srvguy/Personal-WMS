// scanner.js — camera barcode scanning (via html5-qrcode, loaded from CDN)
// plus a global listener for USB/Bluetooth "keyboard wedge" scanners, which
// type the barcode followed by Enter very quickly.

const Scanner = {
  _html5QrCode: null,
  _active: false,

  // Opens a full-screen camera scanner. Resolves with the decoded text,
  // or rejects if the user cancels.
  open({ title = 'Scan a barcode' } = {}) {
    return new Promise((resolve, reject) => {
      const overlay = document.createElement('div');
      overlay.className = 'scanner-overlay';
      overlay.innerHTML = `
        <div class="scanner-header">
          <span>${title}</span>
          <button class="btn-icon scanner-close" aria-label="Close">✕</button>
        </div>
        <div id="scanner-viewport"></div>
        <div class="scanner-hint">Point the camera at a barcode. Or use a Bluetooth/USB scanner — it'll be picked up automatically.</div>
        <div class="scanner-manual">
          <input type="text" id="scanner-manual-input" placeholder="Or type / paste a code" inputmode="text" />
          <button class="btn btn-secondary" id="scanner-manual-submit">Use</button>
        </div>
      `;
      document.body.appendChild(overlay);

      let settled = false;
      const cleanup = async () => {
        document.removeEventListener('keydown', wedgeHandler, true);
        if (this._html5QrCode) {
          try {
            await this._html5QrCode.stop();
            this._html5QrCode.clear();
          } catch (e) { /* already stopped */ }
          this._html5QrCode = null;
        }
        this._active = false;
        overlay.remove();
      };

      const finish = async (value) => {
        if (settled) return;
        settled = true;
        await cleanup();
        resolve(value);
      };

      overlay.querySelector('.scanner-close').addEventListener('click', async () => {
        if (settled) return;
        settled = true;
        await cleanup();
        reject(new Error('cancelled'));
      });

      overlay.querySelector('#scanner-manual-submit').addEventListener('click', () => {
        const val = overlay.querySelector('#scanner-manual-input').value.trim();
        if (val) finish(val);
      });
      overlay.querySelector('#scanner-manual-input').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          const val = e.target.value.trim();
          if (val) finish(val);
        }
      });

      // Keyboard-wedge scanner support: buffer fast keystrokes ending in Enter.
      let wedgeBuffer = '';
      let wedgeTimer = null;
      const wedgeHandler = (e) => {
        if (document.activeElement && document.activeElement.id === 'scanner-manual-input') return;
        if (e.key === 'Enter') {
          if (wedgeBuffer.length >= 3) finish(wedgeBuffer);
          wedgeBuffer = '';
          return;
        }
        if (e.key.length === 1) {
          wedgeBuffer += e.key;
          clearTimeout(wedgeTimer);
          wedgeTimer = setTimeout(() => { wedgeBuffer = ''; }, 300);
        }
      };
      document.addEventListener('keydown', wedgeHandler, true);

      // Camera scanning
      if (typeof Html5Qrcode === 'undefined') {
        overlay.querySelector('#scanner-viewport').innerHTML =
          '<div class="scanner-fallback">Camera scanning library failed to load. Use manual entry or a USB/Bluetooth scanner.</div>';
        return;
      }

      this._html5QrCode = new Html5Qrcode('scanner-viewport');
      this._active = true;
      const config = { fps: 10, qrbox: { width: 260, height: 160 } };

      this._html5QrCode
        .start({ facingMode: 'environment' }, config, (decodedText) => {
          finish(decodedText);
        }, () => { /* per-frame decode failure, ignore */ })
        .catch((err) => {
          overlay.querySelector('#scanner-viewport').innerHTML =
            `<div class="scanner-fallback">Couldn't access camera (${err && err.message ? err.message : err}).<br>Use manual entry or a USB/Bluetooth scanner.</div>`;
        });
    });
  },
};

window.Scanner = Scanner;
