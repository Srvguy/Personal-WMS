// labels.js — barcode label generation + printing.
// Uses JsBarcode (loaded via CDN in index.html) to render SVG barcodes,
// then opens a print-friendly view sized for common label stock.

const Labels = {
  // Renders a single barcode as an SVG element and returns it (not attached to DOM).
  renderBarcodeSVG(value, { displayValue = true } = {}) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    JsBarcode(svg, value, {
      format: 'CODE128',
      width: 2,
      height: 60,
      displayValue,
      fontSize: 14,
      margin: 4,
    });
    return svg;
  },

  // labelList: array of { code, title, subtitle }
  // Opens a new window with one label per code, styled for printing.
  printLabels(labelList, { labelSize = 'medium' } = {}) {
    const win = window.open('', '_blank', 'width=420,height=600');
    if (!win) {
      alert('Please allow popups to print labels.');
      return;
    }

    const sizeStyles = {
      small: 'width: 1.5in; height: 1in; font-size: 8pt;',
      medium: 'width: 2.25in; height: 1.25in; font-size: 9pt;',
      large: 'width: 3in; height: 2in; font-size: 11pt;',
    };
    const labelCSS = sizeStyles[labelSize] || sizeStyles.medium;

    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Print Labels</title>
        <style>
          * { box-sizing: border-box; }
          body { margin: 0; padding: 0.15in; font-family: Arial, Helvetica, sans-serif; }
          .label {
            ${labelCSS}
            display: inline-flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            border: 1px dashed #ccc;
            margin: 0.05in;
            padding: 0.05in;
            page-break-inside: avoid;
            text-align: center;
            overflow: hidden;
          }
          .label .title { font-weight: 700; line-height: 1.1; margin-bottom: 2px; }
          .label .subtitle { color: #444; line-height: 1.1; }
          .label svg { max-width: 100%; }
          @media print {
            .label { border: none; }
          }
        </style>
      </head>
      <body>
        <div id="labels"></div>
        <script>window.onload = () => setTimeout(() => window.print(), 200);</script>
      </body>
      </html>
    `);
    win.document.close();

    const container = win.document.getElementById('labels');
    for (const l of labelList) {
      const div = win.document.createElement('div');
      div.className = 'label';

      if (l.title) {
        const t = win.document.createElement('div');
        t.className = 'title';
        t.textContent = l.title;
        div.appendChild(t);
      }

      const svg = this.renderBarcodeSVG(l.code);
      div.appendChild(svg);

      if (l.subtitle) {
        const s = win.document.createElement('div');
        s.className = 'subtitle';
        s.textContent = l.subtitle;
        div.appendChild(s);
      }

      container.appendChild(div);
    }
  },

  // Convenience: generate a new unique SKU for items with no manufacturer barcode
  generateSKU() {
    const stamp = Date.now().toString(36).toUpperCase();
    const rand = Math.random().toString(36).slice(2, 5).toUpperCase();
    return `SKU-${stamp}-${rand}`;
  },

  // Convenience: generate a new location code
  generateLocationCode(prefix = 'LOC') {
    const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
    return `${prefix}-${rand}`;
  },
};

window.Labels = Labels;
