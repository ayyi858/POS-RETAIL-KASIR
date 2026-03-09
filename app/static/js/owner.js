/* ==========================================================
   OWNER SPA — Dashboard, Produk, Kategori, Stok, Kasir,
               Transaksi, Laporan, Pengaturan
   app/static/js/owner.js
   ========================================================== */

// Guard: must be owner
const currentUser = requireAuth('owner');
if (!currentUser) throw new Error('Not authorized');

/* ── State ──────────────────────────────────────────────── */
let currentSection = 'dashboard';
let chartInstance = null;
let produkData = [], kategoriData = [], kasirData = [], transaksiData = [];
let editingProdukId = null, editingKasirId = null, editingKategoriId = null;

/* ── DOM Boot ───────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  // Set user info in sidebar
  document.getElementById('sidebarUserName').textContent = currentUser.full_name || currentUser.username;
  document.getElementById('sidebarUserAvatar').textContent = (currentUser.full_name || currentUser.username)[0].toUpperCase();
  document.getElementById('headerUserName').textContent = currentUser.full_name || currentUser.username;

  // Nav click handlers
  document.querySelectorAll('.nav-item[data-section]').forEach(el => {
    el.addEventListener('click', () => navigate(el.dataset.section));
  });

  // Chart period tabs
  document.querySelectorAll('.chart-period-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.chart-period-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      loadChartData(btn.dataset.period);
    });
  });

  // Search handlers
  document.getElementById('produkSearch')?.addEventListener('input', filterProduk);
  document.getElementById('kasirSearch')?.addEventListener('input', filterKasir);
  document.getElementById('transaksiSearch')?.addEventListener('input', filterTransaksi);
  document.getElementById('kategoriSearch')?.addEventListener('input', filterKategori);

  // Modal close overlay
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.classList.remove('show'); });
  });

  // Logout
  document.getElementById('btnLogout')?.addEventListener('click', logout);

  // Update clock
  updateClock();
  setInterval(updateClock, 1000);

  // Initial load
  navigate('dashboard');
});

function updateClock() {
  const el = document.getElementById('headerClock');
  if (el) el.textContent = new Date().toLocaleString('id-ID', { weekday:'short', day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' });
}

/* ── Navigation ─────────────────────────────────────────── */
function navigate(section) {
  currentSection = section;
  // Update nav active state
  document.querySelectorAll('.nav-item[data-section]').forEach(el => {
    el.classList.toggle('active', el.dataset.section === section);
  });
  // Show/hide sections
  document.querySelectorAll('.page-section-content').forEach(el => {
    el.style.display = el.dataset.section === section ? 'block' : 'none';
  });
  // Update header
  const titles = {
    dashboard: ['Dashboard', 'Ringkasan Toko'],
    produk:    ['Manajemen Produk', 'Kelola data produk'],
    kategori:  ['Kategori Produk', 'Kelola kategori'],
    stok:      ['Manajemen Stok', 'Monitor & kelola stok produk'],
    kasir:     ['Manajemen Kasir', 'Kelola akun kasir'],
    transaksi: ['Data Transaksi', 'Riwayat semua transaksi'],
    laporan:   ['Laporan Penjualan', 'Analisis & export laporan'],
    pengaturan:['Pengaturan Sistem', 'Konfigurasi toko'],
  };
  const [title, breadcrumb] = titles[section] || ['Dashboard', ''];
  document.getElementById('pageTitle').textContent = title;
  document.getElementById('pageBreadcrumb').textContent = breadcrumb;

  // Load data for section
  const loaders = {
    dashboard:  loadDashboard,
    produk:     loadProduk,
    kategori:   loadKategori,
    stok:       loadStok,
    kasir:      loadKasir,
    transaksi:  loadTransaksi,
    laporan:    loadLaporan,
    pengaturan: loadPengaturan,
  };
  loaders[section]?.();
}

/* ══════════════════════════════════════════════════════════
   DASHBOARD
   ══════════════════════════════════════════════════════════ */
async function loadDashboard() {
  const r = await api.get('/dashboard/');
  if (!r) return;
  const d = (await r.json()).data;

  // Stats
  document.getElementById('dashPendapatanHariIni').textContent  = fmt.currency(d.stats.pendapatan_hari_ini);
  document.getElementById('dashTransaksiHariIni').textContent   = fmt.number(d.stats.jumlah_transaksi_hari_ini);
  document.getElementById('dashPendapatanBulan').textContent    = fmt.currency(d.stats.pendapatan_bulan_ini);
  document.getElementById('dashProdukAktif').textContent        = fmt.number(d.stats.total_produk_aktif);
  document.getElementById('dashTotalKasir').textContent         = fmt.number(d.stats.total_kasir);
  document.getElementById('dashStokRendah').textContent         = fmt.number(d.stats.stok_rendah);

  // Chart
  renderChart(d.chart);

  // Top products
  renderTopProduk(d.top_produk);
}

async function loadChartData(period = 'harian') {
  const r = await api.get('/dashboard/', { period });
  if (!r) return;
  const d = (await r.json()).data;
  renderChart(d.chart);
}

function renderChart(chart) {
  const ctx = document.getElementById('salesChart');
  if (!ctx) return;
  if (chartInstance) chartInstance.destroy();
  chartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: chart.labels,
      datasets: [{
        label: 'Penjualan (Rp)',
        data: chart.data,
        backgroundColor: 'rgba(37,99,235,0.15)',
        borderColor: '#2563eb',
        borderWidth: 2,
        borderRadius: 6,
        borderSkipped: false,
        hoverBackgroundColor: 'rgba(37,99,235,0.3)',
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => ' ' + fmt.currency(ctx.parsed.y),
          }
        }
      },
      scales: {
        y: {
          beginAtZero: true,
          grid: { color: 'rgba(0,0,0,0.05)' },
          ticks: { callback: v => 'Rp ' + (v >= 1000000 ? (v/1000000).toFixed(1)+'jt' : v >= 1000 ? (v/1000).toFixed(0)+'rb' : v) }
        },
        x: { grid: { display: false } }
      }
    }
  });
}

function renderTopProduk(list) {
  const el = document.getElementById('topProdukList');
  if (!el) return;
  if (!list.length) { el.innerHTML = '<div class="no-data"><p class="no-data-title">Belum ada data</p></div>'; return; }
  const ranks = ['gold', 'silver', 'bronze', '', ''];
  el.innerHTML = list.map((p, i) => `
    <div class="top-product-item">
      <div class="top-product-rank ${ranks[i] || ''}">${i + 1}</div>
      <div class="top-product-info">
        <div class="top-product-name">${p.nama_produk}</div>
        <div class="top-product-cat">${p.barcode}</div>
      </div>
      <div class="top-product-stats">
        <div class="top-product-sold">${fmt.number(p.total_terjual)} terjual</div>
        <div class="top-product-revenue">${fmt.currency(p.total_pendapatan)}</div>
      </div>
    </div>`).join('');
}

/* ══════════════════════════════════════════════════════════
   PRODUK
   ══════════════════════════════════════════════════════════ */
async function loadProduk() {
  await loadKategoriData(); // need kategori for form selects
  const r = await api.get('/produk/');
  if (!r) return;
  produkData = (await r.json()).data || [];
  renderProdukTable(produkData);
  populateKategoriFilter('produkKategoriFilter');
}

function renderProdukTable(data) {
  const tbody = document.getElementById('produkBody');
  if (!tbody) return;
  if (!data.length) {
    tbody.innerHTML = `<tr><td colspan="7"><div class="no-data"><p class="no-data-title">Belum ada produk</p></div></td></tr>`;
    return;
  }
  tbody.innerHTML = data.map((p, i) => `
    <tr>
      <td class="text-gray text-sm">${i + 1}</td>
      <td>
        <div style="font-weight:600;color:var(--gray-900)">${p.nama}</div>
        <div class="text-sm font-mono text-gray">${p.barcode}</div>
      </td>
      <td>${p.kategori_nama}</td>
      <td style="font-weight:600">${fmt.currency(p.harga)}</td>
      <td>
        <span style="font-weight:700;color:${p.stok_status==='habis'?'var(--red-600)':p.stok_status==='rendah'?'var(--yellow-600)':'var(--gray-900)'}">${p.stok}</span>
      </td>
      <td>
        ${p.stok_status === 'habis' ? '<span class="badge badge-habis">Habis</span>' :
          p.stok_status === 'rendah' ? '<span class="badge badge-low">Rendah</span>' :
          `<span class="badge" style="background:var(--blue-50);color:var(--blue-700)">Normal</span>`}
      </td>
      <td><span class="badge ${p.status === 'aktif' ? 'badge-active' : 'badge-inactive'}">${p.status}</span></td>
      <td>
        <div style="display:flex;gap:5px">
          <button class="btn btn-sm btn-secondary btn-icon" onclick="editProduk(${p.id})" title="Edit">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="btn btn-sm btn-danger btn-icon" onclick="deleteProduk(${p.id},'${p.nama}')" title="Hapus">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>
          </button>
        </div>
      </td>
    </tr>`).join('');
}

function filterProduk() {
  const q = document.getElementById('produkSearch')?.value.toLowerCase() || '';
  const kat = document.getElementById('produkKategoriFilter')?.value || '';
  const stat = document.getElementById('produkStatusFilter')?.value || '';
  let data = produkData;
  if (q) data = data.filter(p => p.nama.toLowerCase().includes(q) || p.barcode.includes(q));
  if (kat) data = data.filter(p => p.kategori === parseInt(kat));
  if (stat) data = data.filter(p => p.status === stat);
  renderProdukTable(data);
}

function openProdukModal(isEdit = false) {
  editingProdukId = isEdit ? editingProdukId : null;
  document.getElementById('produkModalTitle').textContent = isEdit ? 'Edit Produk' : 'Tambah Produk';
  document.getElementById('produkForm').reset();
  if (!isEdit) {
    populateKategoriSelect('produkKategoriSelect');
  }
  openModal('produkModal');
}

async function editProduk(id) {
  editingProdukId = id;
  const p = produkData.find(x => x.id === id);
  if (!p) return;
  populateKategoriSelect('produkKategoriSelect', p.kategori);
  document.getElementById('produkNama').value     = p.nama;
  document.getElementById('produkBarcode').value  = p.barcode;
  document.getElementById('produkHarga').value    = p.harga;
  document.getElementById('produkStok').value     = p.stok;
  document.getElementById('produkStokMin').value  = p.stok_minimum;
  document.getElementById('produkStatus').value   = p.status;
  openProdukModal(true);
}

async function saveProduk() {
  const body = {
    nama:         document.getElementById('produkNama').value.trim(),
    barcode:      document.getElementById('produkBarcode').value.trim(),
    kategori:     document.getElementById('produkKategoriSelect').value || null,
    harga:        Number(document.getElementById('produkHarga').value),
    stok:         Number(document.getElementById('produkStok').value),
    stok_minimum: Number(document.getElementById('produkStokMin').value),
    status:       document.getElementById('produkStatus').value,
  };
  if (!body.nama || !body.barcode || !body.harga) {
    showToast('Nama, barcode, dan harga wajib diisi', 'warning'); return;
  }
  const r = editingProdukId
    ? await api.put(`/produk/${editingProdukId}/`, body)
    : await api.post('/produk/', body);
  const d = await r?.json();
  if (d?.success) {
    showToast(editingProdukId ? 'Produk berhasil diperbarui' : 'Produk berhasil ditambahkan', 'success');
    closeModal('produkModal');
    loadProduk();
  } else {
    showToast(d?.message || 'Gagal menyimpan produk', 'error');
  }
}

async function deleteProduk(id, nama) {
  confirmDelete(nama, async () => {
    const r = await api.delete(`/produk/${id}/`);
    const d = await r?.json();
    if (d?.success) { showToast('Produk dihapus', 'success'); loadProduk(); }
    else showToast(d?.message || 'Gagal menghapus', 'error');
  });
}

/* ══════════════════════════════════════════════════════════
   KATEGORI
   ══════════════════════════════════════════════════════════ */
async function loadKategori() {
  await loadKategoriData();
  renderKategoriTable(kategoriData);
}

async function loadKategoriData() {
  const r = await api.get('/kategori/');
  if (!r) return;
  kategoriData = (await r.json()).data || [];
}

function renderKategoriTable(data) {
  const tbody = document.getElementById('kategoriBody');
  if (!tbody) return;
  if (!data.length) {
    tbody.innerHTML = `<tr><td colspan="4"><div class="no-data"><p class="no-data-title">Belum ada kategori</p></div></td></tr>`;
    return;
  }
  tbody.innerHTML = data.map((k, i) => `
    <tr>
      <td class="text-gray text-sm">${i + 1}</td>
      <td style="font-weight:600">${k.nama}</td>
      <td class="text-gray">${k.deskripsi || '-'}</td>
      <td><span class="badge badge-blue">${k.jumlah_produk} produk</span></td>
      <td>
        <div style="display:flex;gap:5px">
          <button class="btn btn-sm btn-secondary btn-icon" onclick="editKategori(${k.id})" title="Edit">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="btn btn-sm btn-danger btn-icon" onclick="deleteKategori(${k.id},'${k.nama}')" title="Hapus">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>
          </button>
        </div>
      </td>
    </tr>`).join('');
}

function filterKategori() {
  const q = document.getElementById('kategoriSearch')?.value.toLowerCase() || '';
  renderKategoriTable(q ? kategoriData.filter(k => k.nama.toLowerCase().includes(q)) : kategoriData);
}

function openKategoriModal(isEdit = false) {
  editingKategoriId = isEdit ? editingKategoriId : null;
  document.getElementById('kategoriModalTitle').textContent = isEdit ? 'Edit Kategori' : 'Tambah Kategori';
  if (!isEdit) document.getElementById('kategoriForm').reset();
  openModal('kategoriModal');
}

async function editKategori(id) {
  editingKategoriId = id;
  const k = kategoriData.find(x => x.id === id);
  if (!k) return;
  document.getElementById('kategoriNama').value      = k.nama;
  document.getElementById('kategoriDeskripsi').value = k.deskripsi || '';
  openKategoriModal(true);
}

async function saveKategori() {
  const body = {
    nama:      document.getElementById('kategoriNama').value.trim(),
    deskripsi: document.getElementById('kategoriDeskripsi').value.trim(),
  };
  if (!body.nama) { showToast('Nama kategori wajib diisi', 'warning'); return; }
  const r = editingKategoriId
    ? await api.put(`/kategori/${editingKategoriId}/`, body)
    : await api.post('/kategori/', body);
  const d = await r?.json();
  if (d?.success) {
    showToast(editingKategoriId ? 'Kategori diperbarui' : 'Kategori ditambahkan', 'success');
    closeModal('kategoriModal');
    loadKategori();
  } else showToast(d?.message || 'Gagal menyimpan', 'error');
}

async function deleteKategori(id, nama) {
  confirmDelete(nama, async () => {
    const r = await api.delete(`/kategori/${id}/`);
    const d = await r?.json();
    if (d?.success) { showToast('Kategori dihapus', 'success'); loadKategori(); }
    else showToast(d?.message || 'Gagal menghapus', 'error');
  });
}

/* ══════════════════════════════════════════════════════════
   STOK
   ══════════════════════════════════════════════════════════ */
async function loadStok() {
  const r = await api.get('/produk/', { stok: '' });
  if (!r) return;
  produkData = (await r.json()).data || [];
  renderStokTable(produkData);
}

function renderStokTable(data) {
  const tbody = document.getElementById('stokBody');
  if (!tbody) return;
  if (!data.length) {
    tbody.innerHTML = `<tr><td colspan="6"><div class="no-data"><p class="no-data-title">Tidak ada data</p></div></td></tr>`;
    return;
  }
  tbody.innerHTML = data.map((p, i) => {
    const pct = Math.min(100, Math.round((p.stok / Math.max(p.stok_minimum * 3, 10)) * 100));
    const barColor = p.stok_status === 'habis' ? '#ef4444' : p.stok_status === 'rendah' ? '#eab308' : '#22c55e';
    return `
    <tr>
      <td class="text-gray text-sm">${i + 1}</td>
      <td>
        <div style="font-weight:600">${p.nama}</div>
        <div class="text-sm text-gray font-mono">${p.barcode}</div>
      </td>
      <td class="text-gray">${p.kategori_nama}</td>
      <td>
        <div style="display:flex;align-items:center;gap:10px">
          <span style="font-size:16px;font-weight:700;color:${p.stok_status==='habis'?'var(--red-600)':p.stok_status==='rendah'?'var(--yellow-600)':'var(--gray-900)'};">${p.stok}</span>
          <div style="flex:1;height:6px;background:var(--gray-100);border-radius:3px;min-width:60px">
            <div style="width:${pct}%;height:100%;background:${barColor};border-radius:3px;transition:width .3s"></div>
          </div>
          <span class="text-sm text-gray">min ${p.stok_minimum}</span>
        </div>
      </td>
      <td>
        ${p.stok_status === 'habis' ? '<span class="badge badge-habis">Habis</span>' :
          p.stok_status === 'rendah' ? '<span class="badge badge-low">Rendah</span>' :
          '<span class="badge badge-active">Normal</span>'}
      </td>
      <td>
        <button class="btn btn-sm btn-primary" onclick="openStokModal(${p.id},'${p.nama}',${p.stok})">Atur Stok</button>
      </td>
    </tr>`;
  }).join('');
}

let stokTargetId = null;
function openStokModal(id, nama, stok) {
  stokTargetId = id;
  document.getElementById('stokModalProdukNama').textContent = nama;
  document.getElementById('stokModalCurrent').textContent = `Stok saat ini: ${stok}`;
  document.getElementById('stokJumlah').value = '';
  document.getElementById('stokTipe').value = 'tambah';
  openModal('stokModal');
}

async function saveStok() {
  const jumlah = Number(document.getElementById('stokJumlah').value);
  const tipe   = document.getElementById('stokTipe').value;
  if (!jumlah || jumlah < 0) { showToast('Masukkan jumlah yang valid', 'warning'); return; }
  const r = await api.post(`/produk/${stokTargetId}/stok/`, { jumlah, tipe });
  const d = await r?.json();
  if (d?.success) {
    showToast('Stok berhasil diperbarui', 'success');
    closeModal('stokModal');
    loadStok();
  } else showToast(d?.message || 'Gagal', 'error');
}

/* ══════════════════════════════════════════════════════════
   KASIR
   ══════════════════════════════════════════════════════════ */
async function loadKasir() {
  const r = await api.get('/kasir/');
  if (!r) return;
  kasirData = (await r.json()).data || [];
  renderKasirTable(kasirData);
}

function renderKasirTable(data) {
  const tbody = document.getElementById('kasirBody');
  if (!tbody) return;
  if (!data.length) {
    tbody.innerHTML = `<tr><td colspan="6"><div class="no-data"><p class="no-data-title">Belum ada kasir</p></div></td></tr>`;
    return;
  }
  tbody.innerHTML = data.map((k, i) => `
    <tr>
      <td class="text-gray text-sm">${i + 1}</td>
      <td>
        <div style="display:flex;align-items:center;gap:9px">
          <div style="width:32px;height:32px;border-radius:50%;background:linear-gradient(135deg,var(--blue-500),var(--blue-700));display:flex;align-items:center;justify-content:center;color:white;font-size:12px;font-weight:700;flex-shrink:0">${(k.full_name||k.username)[0].toUpperCase()}</div>
          <div>
            <div style="font-weight:600">${k.full_name}</div>
            <div class="text-sm text-gray">${k.username}</div>
          </div>
        </div>
      </td>
      <td><span class="badge badge-blue">${k.nomor_kasir}</span></td>
      <td class="text-gray">${k.email || '-'}</td>
      <td><span class="badge ${k.aktif ? 'badge-active' : 'badge-inactive'}">${k.aktif ? 'Aktif' : 'Nonaktif'}</span></td>
      <td class="text-sm text-gray">${fmt.date(k.created_at)}</td>
      <td>
        <div style="display:flex;gap:5px">
          <button class="btn btn-sm btn-secondary btn-icon" onclick="editKasir(${k.id})" title="Edit">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="btn btn-sm btn-danger btn-icon" onclick="deleteKasir(${k.id},'${k.full_name}')" title="Hapus">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>
          </button>
        </div>
      </td>
    </tr>`).join('');
}

function filterKasir() {
  const q = document.getElementById('kasirSearch')?.value.toLowerCase() || '';
  renderKasirTable(q ? kasirData.filter(k => (k.full_name||k.username).toLowerCase().includes(q) || k.nomor_kasir.includes(q)) : kasirData);
}

function openKasirModal(isEdit = false) {
  editingKasirId = isEdit ? editingKasirId : null;
  document.getElementById('kasirModalTitle').textContent = isEdit ? 'Edit Kasir' : 'Tambah Kasir';
  document.getElementById('kasirUsernameGroup').style.display = isEdit ? 'none' : 'block';
  if (!isEdit) document.getElementById('kasirForm').reset();
  openModal('kasirModal');
}

async function editKasir(id) {
  editingKasirId = id;
  const k = kasirData.find(x => x.id === id);
  if (!k) return;
  document.getElementById('kasirFirstName').value  = k.full_name.split(' ')[0] || '';
  document.getElementById('kasirLastName').value   = k.full_name.split(' ').slice(1).join(' ') || '';
  document.getElementById('kasirEmail').value      = k.email || '';
  document.getElementById('kasirNomorKasir').value = k.nomor_kasir;
  document.getElementById('kasirAktif').value      = k.aktif ? 'true' : 'false';
  document.getElementById('kasirPassword').value   = '';
  openKasirModal(true);
}

async function saveKasir() {
  const body = {
    first_name:   document.getElementById('kasirFirstName').value.trim(),
    last_name:    document.getElementById('kasirLastName').value.trim(),
    email:        document.getElementById('kasirEmail').value.trim(),
    nomor_kasir:  document.getElementById('kasirNomorKasir').value.trim(),
    aktif:        document.getElementById('kasirAktif').value === 'true',
  };
  const pw = document.getElementById('kasirPassword').value;
  if (pw) body.password = pw;

  let r;
  if (editingKasirId) {
    r = await api.put(`/kasir/${editingKasirId}/`, body);
  } else {
    body.username = document.getElementById('kasirUsername').value.trim();
    if (!body.username || !pw) { showToast('Username dan password wajib diisi', 'warning'); return; }
    body.password = pw;
    r = await api.post('/kasir/', body);
  }
  const d = await r?.json();
  if (d?.success) {
    showToast(editingKasirId ? 'Data kasir diperbarui' : 'Kasir ditambahkan', 'success');
    closeModal('kasirModal');
    loadKasir();
  } else {
    let msg = d?.message || 'Gagal menyimpan';
    if (d?.errors) msg += ': ' + Object.values(d.errors).flat().join(', ');
    showToast(msg, 'error');
  }
}

async function deleteKasir(id, nama) {
  confirmDelete(nama, async () => {
    const r = await api.delete(`/kasir/${id}/`);
    const d = await r?.json();
    if (d?.success) { showToast('Kasir dihapus', 'success'); loadKasir(); }
    else showToast(d?.message || 'Gagal', 'error');
  });
}

/* ══════════════════════════════════════════════════════════
   TRANSAKSI
   ══════════════════════════════════════════════════════════ */
async function loadTransaksi() {
  const params = {
    start: document.getElementById('transaksiStartDate')?.value || daysAgo(29),
    end:   document.getElementById('transaksiEndDate')?.value   || today(),
  };
  const r = await api.get('/transaksi/', params);
  if (!r) return;
  transaksiData = (await r.json()).data || [];
  renderTransaksiTable(transaksiData);

  // Set default date range if empty
  if (!document.getElementById('transaksiStartDate')?.value) {
    document.getElementById('transaksiStartDate').value = params.start;
    document.getElementById('transaksiEndDate').value = params.end;
  }
}

function renderTransaksiTable(data) {
  const tbody = document.getElementById('transaksiBody');
  if (!tbody) return;
  if (!data.length) {
    tbody.innerHTML = `<tr><td colspan="7"><div class="no-data"><p class="no-data-title">Tidak ada transaksi</p></div></td></tr>`;
    return;
  }
  const metodeColor = { tunai: 'badge-active', debit: 'badge-blue', qris: 'badge-low' };
  tbody.innerHTML = data.map((t, i) => `
    <tr>
      <td class="text-gray text-sm">${i + 1}</td>
      <td class="font-mono" style="font-weight:600;color:var(--blue-600)">${t.nomor}</td>
      <td class="text-gray">${fmt.datetime(t.created_at)}</td>
      <td>${t.kasir_nama}</td>
      <td><span class="badge ${metodeColor[t.metode_bayar] || ''}">${t.metode_bayar_label}</span></td>
      <td style="font-weight:700">${fmt.currency(t.total)}</td>
      <td>
        <button class="btn btn-sm btn-secondary" onclick="lihatDetail(${t.id})">Detail</button>
      </td>
    </tr>`).join('');
}

function filterTransaksi() {
  const q = document.getElementById('transaksiSearch')?.value.toLowerCase() || '';
  renderTransaksiTable(q ? transaksiData.filter(t => t.nomor.toLowerCase().includes(q) || t.kasir_nama.toLowerCase().includes(q)) : transaksiData);
}

async function lihatDetail(id) {
  const trx = transaksiData.find(t => t.id === id);
  if (!trx) return;
  const el = document.getElementById('transaksiDetailContent');
  const metode = { tunai: '💵 Tunai', debit: '💳 Debit', qris: '📱 QRIS' };
  el.innerHTML = `
    <div style="margin-bottom:14px">
      <div style="display:flex;justify-content:space-between;margin-bottom:6px">
        <span class="text-gray">No. Transaksi</span>
        <span class="font-mono font-bold text-blue">${trx.nomor}</span>
      </div>
      <div style="display:flex;justify-content:space-between;margin-bottom:6px">
        <span class="text-gray">Tanggal</span><span>${fmt.datetime(trx.created_at)}</span>
      </div>
      <div style="display:flex;justify-content:space-between;margin-bottom:6px">
        <span class="text-gray">Kasir</span><span>${trx.kasir_nama}</span>
      </div>
      <div style="display:flex;justify-content:space-between">
        <span class="text-gray">Metode Bayar</span><span>${metode[trx.metode_bayar] || trx.metode_bayar}</span>
      </div>
    </div>
    <hr style="border:none;border-top:1px dashed var(--gray-200);margin:12px 0">
    <table style="width:100%;border-collapse:collapse;font-size:13px">
      <thead>
        <tr style="border-bottom:1px solid var(--gray-200)">
          <th style="padding:6px 0;text-align:left;color:var(--gray-500);font-weight:600">Produk</th>
          <th style="padding:6px 4px;text-align:center;color:var(--gray-500);font-weight:600">Qty</th>
          <th style="padding:6px 0;text-align:right;color:var(--gray-500);font-weight:600">Subtotal</th>
        </tr>
      </thead>
      <tbody>
        ${(trx.items || []).map(it => `
          <tr>
            <td style="padding:7px 0">${it.nama_produk}<br><span class="text-sm text-gray font-mono">${it.barcode}</span></td>
            <td style="padding:7px 4px;text-align:center">${it.jumlah} × ${fmt.currency(it.harga)}</td>
            <td style="padding:7px 0;text-align:right;font-weight:600">${fmt.currency(it.subtotal)}</td>
          </tr>`).join('')}
      </tbody>
    </table>
    <hr style="border:none;border-top:1px dashed var(--gray-200);margin:12px 0">
    <div style="display:flex;justify-content:space-between;font-weight:700;font-size:16px;margin-bottom:6px">
      <span>Total</span><span class="text-blue">${fmt.currency(trx.total)}</span>
    </div>
    <div style="display:flex;justify-content:space-between;font-size:13px;color:var(--gray-500)">
      <span>Bayar</span><span>${fmt.currency(trx.bayar)}</span>
    </div>
    <div style="display:flex;justify-content:space-between;font-size:13px;color:var(--gray-500)">
      <span>Kembalian</span><span>${fmt.currency(trx.kembalian)}</span>
    </div>
    ${trx.catatan ? `<div style="margin-top:10px;padding:10px;background:var(--gray-50);border-radius:6px;font-size:12px;color:var(--gray-600)">Catatan: ${trx.catatan}</div>` : ''}`;
  openModal('transaksiDetailModal');
}

/* ══════════════════════════════════════════════════════════
   LAPORAN
   ══════════════════════════════════════════════════════════ */
async function loadLaporan() {
  const start = document.getElementById('laporanStart')?.value || daysAgo(29);
  const end   = document.getElementById('laporanEnd')?.value   || today();
  if (!document.getElementById('laporanStart')?.value) {
    document.getElementById('laporanStart').value = start;
    document.getElementById('laporanEnd').value   = end;
  }
  const r = await api.get('/laporan/', { start, end });
  if (!r) return;
  const d = (await r.json()).data;
  renderLaporan(d);
}

function renderLaporan(d) {
  document.getElementById('laporanTotalPendapatan').textContent   = fmt.currency(d.ringkasan.total_pendapatan);
  document.getElementById('laporanTotalTransaksi').textContent    = fmt.number(d.ringkasan.total_transaksi);
  document.getElementById('laporanRataRataTransaksi').textContent = fmt.currency(d.ringkasan.rata_rata_transaksi);

  // Daily table
  const tbody = document.getElementById('laporanHarianBody');
  if (tbody) {
    tbody.innerHTML = d.harian.length
      ? d.harian.map((row, i) => `
          <tr>
            <td class="text-gray text-sm">${i + 1}</td>
            <td>${fmt.date(row.tanggal)}</td>
            <td class="text-center">${row.jumlah}</td>
            <td class="text-right font-bold">${fmt.currency(row.pendapatan)}</td>
          </tr>`).join('')
      : `<tr><td colspan="4" class="text-center text-gray" style="padding:24px">Tidak ada data</td></tr>`;
  }

  // Top produk
  const topEl = document.getElementById('laporanTopProduk');
  if (topEl) {
    topEl.innerHTML = d.top_produk.length
      ? d.top_produk.map((p, i) => `
          <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--gray-100)">
            <div style="display:flex;align-items:center;gap:10px">
              <span style="font-weight:700;color:var(--gray-500);width:20px">${i + 1}</span>
              <div>
                <div style="font-weight:600">${p.nama_produk}</div>
                <div class="text-sm text-gray">${p.terjual} terjual</div>
              </div>
            </div>
            <span style="font-weight:700;color:var(--blue-600)">${fmt.currency(p.pendapatan)}</span>
          </div>`).join('')
      : '<div class="no-data"><p class="no-data-title">Tidak ada data</p></div>';
  }
}

async function exportLaporan() {
  const start = document.getElementById('laporanStart')?.value || daysAgo(29);
  const end   = document.getElementById('laporanEnd')?.value   || today();
  const token = Storage.getToken();
  window.open(`/api/laporan/export/?start=${start}&end=${end}`, '_blank');
}

/* ══════════════════════════════════════════════════════════
   PENGATURAN
   ══════════════════════════════════════════════════════════ */
async function loadPengaturan() {
  const r = await api.get('/pengaturan/');
  if (!r) return;
  const d = (await r.json()).data;
  document.getElementById('settingNamaToko').value = d.nama_toko || '';
  document.getElementById('settingAlamat').value   = d.alamat    || '';
  document.getElementById('settingTelepon').value  = d.telepon   || '';
  document.getElementById('settingTagline').value  = d.tagline   || '';
}

async function savePengaturan() {
  const body = {
    nama_toko: document.getElementById('settingNamaToko').value.trim(),
    alamat:    document.getElementById('settingAlamat').value.trim(),
    telepon:   document.getElementById('settingTelepon').value.trim(),
    tagline:   document.getElementById('settingTagline').value.trim(),
  };
  const r = await api.put('/pengaturan/', body);
  const d = await r?.json();
  if (d?.success) showToast('Pengaturan disimpan', 'success');
  else showToast(d?.message || 'Gagal menyimpan', 'error');
}

/* ── Helpers ────────────────────────────────────────────── */
function populateKategoriSelect(selectId, selectedId = null) {
  const el = document.getElementById(selectId);
  if (!el) return;
  el.innerHTML = '<option value="">— Pilih Kategori —</option>' +
    kategoriData.map(k => `<option value="${k.id}" ${k.id == selectedId ? 'selected' : ''}>${k.nama}</option>`).join('');
}

function populateKategoriFilter(selectId) {
  const el = document.getElementById(selectId);
  if (!el) return;
  el.innerHTML = '<option value="">Semua Kategori</option>' +
    kategoriData.map(k => `<option value="${k.id}">${k.nama}</option>`).join('');
}

// Expose functions globally for onclick handlers
window.editProduk = editProduk; window.deleteProduk = deleteProduk;
window.openProdukModal = openProdukModal; window.saveProduk = saveProduk;
window.editKategori = editKategori; window.deleteKategori = deleteKategori;
window.openKategoriModal = openKategoriModal; window.saveKategori = saveKategori;
window.openStokModal = openStokModal; window.saveStok = saveStok;
window.editKasir = editKasir; window.deleteKasir = deleteKasir;
window.openKasirModal = openKasirModal; window.saveKasir = saveKasir;
window.lihatDetail = lihatDetail;
window.loadTransaksi = loadTransaksi; window.loadLaporan = loadLaporan; window.exportLaporan = exportLaporan;
window.savePengaturan = savePengaturan;
window.filterProduk = filterProduk; window.filterKasir = filterKasir;
window.filterTransaksi = filterTransaksi; window.filterKategori = filterKategori;
window.closeModal = closeModal; window.openModal = openModal;
window.navigate = navigate; window.logout = logout;
