/* ==========================================================
   KASIR POS — Cart, Barcode Search, Payment
   app/static/js/kasir.js
   ========================================================== */

// Guard
const currentUser = requireAuth('kasir');
if (!currentUser) throw new Error('Not authorized');

/* ── State ──────────────────────────────────────────────── */
let cart = [];
let selectedMetode = 'tunai';
let nomorTransaksi = generateNomorTemp();
let storeName = 'POS System';

function generateNomorTemp() {
  const n = new Date();
  return `TRX-${n.getFullYear()}${String(n.getMonth()+1).padStart(2,'0')}${String(n.getDate()).padStart(2,'0')}-TEMP`;
}

/* ── DOM Boot ───────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', async () => {
  // Set user info
  const nomor = currentUser.nomor_kasir || 'K01';
  const namaEl = document.getElementById('kasirNamaDisplay');
  const nomorEl = document.getElementById('kasirNomorDisplay');
  const footNomorEl = document.getElementById('footNomorKasir');
  const footNamaEl = document.getElementById('footNamaKasir');
  if (namaEl)    namaEl.textContent    = currentUser.full_name || currentUser.username;
  if (nomorEl)   nomorEl.textContent   = nomor;
  if (footNomorEl) footNomorEl.textContent = nomor;
  if (footNamaEl)  footNamaEl.textContent  = currentUser.full_name || currentUser.username;

  // Load store name
  await loadStoreName();

  // ── Live Search ─────────────────────────────────────────
  const barcodeInput  = document.getElementById('barcodeInput');
  const lsdDropdown   = document.getElementById('liveSearchDropdown');
  let lsdResults      = [];
  let lsdActiveIdx    = -1;
  let lsdDebounce     = null;

  function lsdClose() {
    lsdDropdown.classList.remove('open');
    lsdActiveIdx = -1;
  }

  function lsdOpen() {
    lsdDropdown.classList.add('open');
  }

  function lsdSetActive(idx) {
    const items = lsdDropdown.querySelectorAll('.lsd-item');
    items.forEach((el, i) => el.classList.toggle('active', i === idx));
    lsdActiveIdx = idx;
  }

  function lsdRender(items, loading = false) {
    if (loading) {
      lsdDropdown.innerHTML = `<div class="lsd-loading">🔍 Mencari produk…</div>`;
      lsdOpen(); return;
    }
    if (!items.length) {
      lsdDropdown.innerHTML = `<div class="lsd-empty">Produk tidak ditemukan</div>`;
      lsdOpen(); return;
    }
    lsdDropdown.innerHTML = items.map((p, i) => {
      const stokLabel = p.stok <= 0 ? 'Stok habis' : `Stok: ${p.stok}`;
      const stokClass = p.stok <= 0 ? 'habis' : '';
      return `
        <div class="lsd-item" data-idx="${i}">
          <div class="lsd-item-left">
            <span class="lsd-item-name">${highlight(p.nama, barcodeInput.value)}</span>
            <span class="lsd-item-barcode">${p.barcode}</span>
          </div>
          <div class="lsd-item-right">
            <div class="lsd-item-price">${fmt.currency(p.harga)}</div>
            <div class="lsd-item-stok ${stokClass}">${stokLabel}</div>
          </div>
        </div>`;
    }).join('');
    lsdResults = items;
    lsdActiveIdx = -1;
    // Click handlers
    lsdDropdown.querySelectorAll('.lsd-item').forEach(el => {
      el.addEventListener('mousedown', (e) => {
        e.preventDefault(); // prevent input blur
        const idx = parseInt(el.dataset.idx);
        lsdSelectItem(idx);
      });
    });
    lsdOpen();
  }

  function highlight(text, query) {
    if (!query) return text;
    const re = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    return text.replace(re, '<mark style="background:var(--blue-100);color:var(--blue-700);border-radius:2px;padding:0 1px">$1</mark>');
  }

  function lsdSelectItem(idx) {
    const produk = lsdResults[idx];
    if (!produk) return;
    if (produk.stok <= 0) { showToast(`Stok ${produk.nama} habis!`, 'error'); return; }
    addToCart(produk);
    barcodeInput.value = '';
    lsdClose();
    barcodeInput.focus();
  }

  async function lsdSearch(q) {
    if (!q || q.length < 1) { lsdClose(); return; }
    lsdRender([], true);
    try {
      const r = await api.get('/produk/cari/', { q });
      if (!r) { lsdClose(); return; }
      const d = await r.json();
      if (!d.success) { lsdClose(); return; }
      const items = Array.isArray(d.data) ? d.data : [d.data];
      lsdRender(items.filter(Boolean));
    } catch { lsdClose(); }
  }

  // Input event — debounced live search
  barcodeInput?.addEventListener('input', () => {
    clearTimeout(lsdDebounce);
    const q = barcodeInput.value.trim();
    if (!q) { lsdClose(); return; }
    lsdDebounce = setTimeout(() => lsdSearch(q), 250);
  });

  // Keyboard navigation
  barcodeInput?.addEventListener('keydown', async (e) => {
    const items = lsdDropdown.querySelectorAll('.lsd-item');
    if (lsdDropdown.classList.contains('open') && items.length) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        lsdSetActive(Math.min(lsdActiveIdx + 1, items.length - 1));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        lsdSetActive(Math.max(lsdActiveIdx - 1, 0));
        return;
      }
      if (e.key === 'Enter' && lsdActiveIdx >= 0) {
        e.preventDefault();
        lsdSelectItem(lsdActiveIdx);
        return;
      }
    }
    if (e.key === 'Escape') { lsdClose(); return; }
    if (e.key === 'Enter') {
      // Direct barcode scan (Enter with no dropdown selection)
      const q = barcodeInput.value.trim();
      if (q) {
        lsdClose();
        clearTimeout(lsdDebounce);
        await searchAndAddProduct(q);
        barcodeInput.value = '';
        barcodeInput.focus();
      }
    }
  });

  // Close dropdown when clicking outside
  document.addEventListener('click', (e) => {
    if (!barcodeInput.contains(e.target) && !lsdDropdown.contains(e.target)) {
      lsdClose();
    }
  });

  // Payment input
  document.getElementById('paymentInput')?.addEventListener('input', calcChange);

  // Quick amounts
  document.querySelectorAll('.quick-amount-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const total = cart.reduce((s, i) => s + i.subtotal, 0);
      const amt = btn.dataset.amount;
      document.getElementById('paymentInput').value =
        amt === 'exact' ? total : parseInt(amt);
      calcChange();
    });
  });

  // Payment method buttons
  document.querySelectorAll('.payment-method-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedMetode = btn.dataset.metode;
      document.querySelectorAll('.payment-method-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
    });
  });
  // Default select tunai
  document.querySelector('.payment-method-btn[data-metode="tunai"]')?.classList.add('selected');

  // Logout
  document.getElementById('btnLogoutKasir')?.addEventListener('click', logout);

  // Complete transaction
  document.getElementById('btnCompleteTransaction')?.addEventListener('click', completeTransaction);

  // Cancel button
  document.getElementById('btnCancelTransaction')?.addEventListener('click', cancelTransaction);

  // Modal receipt close
  document.getElementById('btnPrintReceipt')?.addEventListener('click', printReceipt);
  document.getElementById('btnCloseReceipt')?.addEventListener('click', () => {
    closeModal('receiptModal');
    newTransaction();
  });

  // Modal backdrop close
  document.querySelectorAll('.modal-overlay').forEach(el => {
    el.addEventListener('click', (e) => { if (e.target === el) el.classList.remove('show'); });
  });

  // Clock
  updateFooterClock();
  setInterval(updateFooterClock, 1000);

  // Focus barcode input
  barcodeInput?.focus();

  renderCart();
});

async function loadStoreName() {
  try {
    const r = await api.get('/pengaturan/');
    if (r) {
      const d = (await r.json()).data;
      storeName = d.nama_toko || 'POS System';
      document.getElementById('brandName').textContent = storeName;
    }
  } catch {}
}

function updateFooterClock() {
  const el = document.getElementById('footDateTime');
  if (el) el.innerHTML = `<span>${new Date().toLocaleString('id-ID', { weekday:'short', day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' })}</span>`;
}

/* ── Product Search ─────────────────────────────────────── */
async function searchAndAddProduct(query) {
  const r = await api.get('/produk/cari/', { q: query });
  if (!r) { showToast('Produk tidak ditemukan', 'warning'); return; }
  const d = await r.json();
  if (!d.success) { showToast('Produk tidak ditemukan', 'warning'); return; }

  const produk = Array.isArray(d.data) ? d.data[0] : d.data;
  if (!produk) { showToast('Produk tidak ditemukan', 'warning'); return; }
  if (produk.stok <= 0) { showToast(`Stok ${produk.nama} habis!`, 'error'); return; }

  addToCart(produk);
}

/* ── Cart ───────────────────────────────────────────────── */
function addToCart(produk) {
  const existing = cart.find(i => i.id === produk.id);
  if (existing) {
    if (existing.qty >= produk.stok) { showToast('Stok tidak mencukupi', 'warning'); return; }
    existing.qty++;
    existing.subtotal = existing.qty * existing.harga;
  } else {
    cart.push({
      id:           produk.id,
      nama:         produk.nama,
      barcode:      produk.barcode,
      harga:        parseInt(produk.harga),
      stok:         produk.stok,
      qty:          1,
      subtotal:     parseInt(produk.harga),
    });
  }
  renderCart();
  showToast(`${produk.nama} ditambahkan`, 'success', 1500);
}

function changeQty(idx, delta) {
  const item = cart[idx];
  if (!item) return;
  const newQty = item.qty + delta;
  if (newQty <= 0) { cart.splice(idx, 1); }
  else if (newQty > item.stok) { showToast('Melebihi stok tersedia', 'warning'); return; }
  else { item.qty = newQty; item.subtotal = item.qty * item.harga; }
  renderCart();
}

function removeItem(idx) {
  cart.splice(idx, 1);
  renderCart();
}

function renderCart() {
  const wrapper = document.getElementById('cartWrapper');
  const emptyState = document.getElementById('cartEmpty');
  const tbody = document.getElementById('cartBody');
  const btnComplete = document.getElementById('btnCompleteTransaction');
  const totalItems = cart.reduce((s, i) => s + i.qty, 0);
  const totalHarga = cart.reduce((s, i) => s + i.subtotal, 0);

  // Show/hide empty state
  if (emptyState) emptyState.style.display = cart.length ? 'none' : 'flex';
  if (wrapper)    wrapper.style.display     = cart.length ? 'block' : 'none';

  // Render table rows
  if (tbody) {
    tbody.innerHTML = cart.map((item, idx) => `
      <tr>
        <td class="text-gray text-sm" style="width:36px">${idx + 1}</td>
        <td style="width:110px;font-family:monospace;font-size:12px;color:var(--gray-400)">${item.barcode}</td>
        <td>
          <div class="product-name">${item.nama}</div>
        </td>
        <td style="width:110px">
          <div class="qty-control">
            <button class="qty-btn" onclick="changeQty(${idx},-1)">−</button>
            <span class="qty-value">${item.qty}</span>
            <button class="qty-btn" onclick="changeQty(${idx},+1)">+</button>
          </div>
        </td>
        <td style="width:110px">${fmt.currency(item.harga)}</td>
        <td style="width:120px;font-weight:700;color:var(--blue-700)">${fmt.currency(item.subtotal)}</td>
        <td style="width:40px">
          <button class="btn-remove-item" onclick="removeItem(${idx})">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </td>
      </tr>`).join('');
  }

  // Update summary
  document.getElementById('summaryTotalItem').textContent = fmt.number(totalItems) + ' item';
  document.getElementById('summaryTotal').textContent = fmt.currency(totalHarga);

  // Re-calc change
  calcChange();

  // Enable/disable complete button
  if (btnComplete) btnComplete.disabled = cart.length === 0;

  // Update transaction header
  document.getElementById('transactionIdValue').textContent = nomorTransaksi;
  document.getElementById('cartItemCount').textContent = `${totalItems} item`;
}

function calcChange() {
  const total = cart.reduce((s, i) => s + i.subtotal, 0);
  const bayar = parseInt(document.getElementById('paymentInput')?.value || 0) || 0;
  const kembalian = bayar - total;
  const el = document.getElementById('changeDisplay');
  document.getElementById('changeValue').textContent = fmt.currency(Math.abs(kembalian));
  document.getElementById('changeLabel').textContent = kembalian < 0 ? 'Kurang Bayar' : 'Kembalian';
  if (el) el.classList.toggle('insufficient', kembalian < 0 && bayar > 0);
}

/* ── Transaction ────────────────────────────────────────── */
async function completeTransaction() {
  if (!cart.length) { showToast('Keranjang masih kosong', 'warning'); return; }

  const total = cart.reduce((s, i) => s + i.subtotal, 0);
  const bayar = parseInt(document.getElementById('paymentInput')?.value || 0) || 0;

  if (selectedMetode === 'tunai' && bayar < total) {
    showToast('Uang bayar kurang dari total belanja', 'warning'); return;
  }
  const kembalian = selectedMetode === 'tunai' ? bayar - total : 0;
  const payload = {
    items: cart.map(item => ({
      produk_id: item.id, nama_produk: item.nama, barcode: item.barcode,
      harga: item.harga, jumlah: item.qty, subtotal: item.subtotal,
    })),
    total, bayar: selectedMetode === 'tunai' ? bayar : total,
    kembalian, metode_bayar: selectedMetode,
  };

  const btn = document.getElementById('btnCompleteTransaction');
  btn.disabled = true;
  btn.textContent = 'Memproses...';

  const r = await api.post('/transaksi/', payload);
  const d = await r?.json();

  if (d?.success) {
    showReceiptModal(d.data);
  } else {
    showToast(d?.message || 'Gagal menyimpan transaksi', 'error');
    btn.disabled = false;
    btn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg> Selesaikan Transaksi`;
  }
}

function cancelTransaction() {
  if (!cart.length || window.confirm('Batalkan semua item di keranjang?')) {
    newTransaction();
  }
}

function newTransaction() {
  cart = [];
  nomorTransaksi = generateNomorTemp();
  document.getElementById('paymentInput').value = '';
  selectedMetode = 'tunai';
  document.querySelectorAll('.payment-method-btn').forEach(b => b.classList.remove('selected'));
  document.querySelector('.payment-method-btn[data-metode="tunai"]')?.classList.add('selected');
  const btn = document.getElementById('btnCompleteTransaction');
  btn.disabled = true;
  btn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg> Selesaikan Transaksi`;
  renderCart();
  document.getElementById('barcodeInput')?.focus();
}

/* ── Receipt ────────────────────────────────────────────── */
function showReceiptModal(trx) {
  const el = document.getElementById('receiptContent');
  const metode = { tunai: 'Tunai', debit: 'Debit', qris: 'QRIS' };
  el.innerHTML = `
    <div class="receipt">
      <div class="receipt-header">
        <div class="receipt-store">${storeName}</div>
      </div>
      <hr class="receipt-divider">
      <div class="receipt-meta">
        No  : ${trx.nomor}<br>
        Tgl : ${fmt.datetime(trx.created_at)}<br>
        Kasir: ${trx.kasir_nama}<br>
        Metode: ${metode[trx.metode_bayar] || trx.metode_bayar}
      </div>
      <hr class="receipt-divider">
      <table class="receipt-items">
        ${(trx.items || []).map(it => `
          <tr>
            <td class="item-name" colspan="2">${it.nama_produk}</td>
          </tr>
          <tr>
            <td>${it.jumlah} × ${fmt.currency(it.harga)}</td>
            <td class="item-subtotal">${fmt.currency(it.subtotal)}</td>
          </tr>`).join('')}
      </table>
      <hr class="receipt-divider">
      <div class="receipt-total-row"><span>TOTAL</span><span>${fmt.currency(trx.total)}</span></div>
      <div class="receipt-pay-row"><span>Bayar</span><span>${fmt.currency(trx.bayar)}</span></div>
      <div class="receipt-pay-row" style="font-weight:700;color:var(--green-600)"><span>Kembalian</span><span>${fmt.currency(trx.kembalian)}</span></div>
      <hr class="receipt-divider">
      <div class="receipt-footer">Terima kasih sudah berbelanja!<br>Barang yang sudah dibeli tidak dapat dikembalikan</div>
    </div>`;
  openModal('receiptModal');
}

function printReceipt() {
  const content = document.getElementById('receiptContent').innerHTML;
  const win = window.open('', '_blank', 'width=380,height=600');
  win.document.write(`<!DOCTYPE html><html><head><title>Struk</title>
    <style>body{font-family:monospace;padding:16px;font-size:13px}
    .receipt-total-row{display:flex;justify-content:space-between;font-weight:700;font-size:14px}
    .receipt-pay-row{display:flex;justify-content:space-between;font-size:12px}
    .receipt-divider{border:none;border-top:1px dashed #999;margin:8px 0}
    .receipt-items{width:100%;border-collapse:collapse}.receipt-items td{padding:2px 0}
    .item-subtotal{text-align:right;font-weight:600}
    .receipt-header{text-align:center}.receipt-store{font-size:16px;font-weight:700}
    .receipt-meta{font-size:11px;line-height:1.8;color:#555}
    .receipt-footer{text-align:center;font-size:11px;color:#888;margin-top:10px}
    </style></head><body>${content}<script>window.onload=()=>{window.print();window.close()}<\/script></body></html>`);
  win.document.close();
}

// Expose globals
window.changeQty = changeQty;
window.removeItem = removeItem;
window.logout = logout;
window.closeModal = closeModal;
