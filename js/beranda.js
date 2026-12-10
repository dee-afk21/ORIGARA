/* =====================================================================
   Origara v0.9.4 — Beranda (dashboard).
   Satu halaman untuk melihat angka penting dan membuka modul mana pun tanpa mencari di menu:
   - Akses cepat: semua modul yang boleh dibuka user (sesuai role), dengan angka kecil (mis. penawaran menunggu).
   - Angka penting: scan hari ini, PO berjalan, penawaran menunggu, siap kirim, SJ belum ditagih, invoice bulan ini.
   - PO sedang dikerjakan (ketuk = langsung buka di Scanner), grafik scan 7 hari, dan daftar "Perlu ditindaklanjuti".
   Data dari aksi `dashboard` (01-database.sql) yang hanya mengirim bagian sesuai hak akses user.
   ===================================================================== */
(function () {
  'use strict';
  const ui = { data: null, at: 0 };
  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const n0 = v => Number(v || 0);
  const num = v => n0(v).toLocaleString('id-ID', { maximumFractionDigits: 2 });
  const rpShort = v => {   // Rp 1,2 M / Rp 350 jt / Rp 12.500
    v = n0(v);
    if (v >= 1e9) return 'Rp ' + (v / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' M';
    if (v >= 1e6) return 'Rp ' + (v / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt';
    return 'Rp ' + v.toLocaleString('id-ID');
  };
  const greet = () => { const h = new Date().getHours(); return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam'; };
  const today = () => { const d = new Date(); return `${HARI[d.getDay()]}, ${d.getDate()} ${BLN[d.getMonth()]} ${d.getFullYear()}`; };
  const has = id => myPages().some(p => p.id === id);

  const CSS = `
    #page-home { display: grid; gap: 14px; }
    .home-hero { display: flex; gap: 14px; align-items: center; justify-content: space-between; flex-wrap: wrap;
                 background: linear-gradient(135deg, var(--brand), var(--brand-2)); color: var(--on-brand); border: 0; }
    .home-hero h2 { color: inherit; font-size: 21px; margin: 0; }
    .home-hero p { margin: 2px 0 0; opacity: .85; font-size: 13.5px; }
    .home-hero .btn { background: rgba(255,255,255,.16); color: inherit; border-color: rgba(255,255,255,.3); }
    .home-sec { font-size: 12px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: var(--ink-3); margin: 4px 0 -4px; display: flex; gap: 8px; align-items: center; }
    .home-tiles { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); align-items: start; }
    .home-stats { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
    @media (min-width: 1500px) { .home-stats { grid-template-columns: repeat(6, minmax(0, 1fr)) !important; } }
    .home-grp { display: grid; gap: 8px; background: var(--surface); border: 1px solid var(--line); border-radius: 16px; padding: 12px; }
    .home-grp > small { font-size: 12px; font-weight: 800; letter-spacing: .04em; text-transform: uppercase; color: var(--ink-3); display: flex; gap: 7px; align-items: center; }
    .home-grp > div { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; }
    .tile { position: relative; display: flex; gap: 10px; align-items: center; padding: 9px 10px; border-radius: 12px; border: 1px solid var(--line);
            background: var(--surface-2); color: var(--ink); font: inherit; font-weight: 700; font-size: 13.5px; text-align: left; cursor: pointer;
            transition: transform .18s var(--ease), box-shadow .2s, border-color .2s; min-height: 54px; }
    .tile .bdg { position: static !important; order: 2; margin-left: auto; }
    .tile:hover { transform: translateY(-2px); box-shadow: var(--shadow); border-color: color-mix(in srgb, var(--brand) 35%, var(--line)); }
    .tile > i { flex: none; width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; background: var(--brand-soft); color: var(--brand); font-size: 16px; }
    .tile .bdg { position: absolute; top: 9px; right: 9px; min-width: 22px; height: 22px; padding: 0 7px; border-radius: 99px; display: grid; place-items: center;
                 background: var(--gold); color: #3b2a00; font-size: 11.5px; font-weight: 800; }
    .home-stats .stat { cursor: pointer; }
    .home-pick { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 8px; margin: 6px 0 10px; }
    .home-pick label { padding: 9px 10px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface-2); font-size: 13.5px; color: var(--ink); }
    .home-stats .stat.warn > i { background: var(--warn-soft); color: var(--warn); }
    .home-cols { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 14px; align-items: start; }
    .home-cols > div { display: grid; gap: 14px; }
    .home-po { display: grid; gap: 2px; }
    .home-po button { display: grid; gap: 6px; padding: 10px 8px; border: 0; border-bottom: 1px solid var(--line); background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; border-radius: 8px; }
    .home-po button:hover { background: var(--surface-2); }
    .home-po .t { display: flex; justify-content: space-between; gap: 10px; align-items: baseline; }
    .home-po .t small { color: var(--ink-3); }
    .home-chart { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; margin-top: 10px; }
    .home-chart > div { display: grid; gap: 4px; justify-items: center; font-size: 11px; color: var(--ink-3); }
    .home-chart .bx { height: 100px; width: 100%; display: flex; align-items: flex-end; justify-content: center; border-bottom: 1px solid var(--line); }
    .home-chart i { display: block; width: 100%; max-width: 34px; border-radius: 6px 6px 2px 2px; background: linear-gradient(180deg, var(--brand-2), var(--brand)); min-height: 3px; }
    .home-chart div.now i { background: linear-gradient(180deg, var(--gold), #d99a17); }
    .home-chart b { font-size: 11.5px; color: var(--ink-2); }
    .home-todo { display: grid; gap: 6px; }
    .home-todo button { display: flex; gap: 10px; align-items: center; padding: 10px 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface-2);
                        color: inherit; font: inherit; font-size: 13.5px; text-align: left; cursor: pointer; }
    .home-todo button:hover { border-color: color-mix(in srgb, var(--brand) 35%, var(--line)); }
    .home-todo button > i { color: var(--warn); width: 18px; text-align: center; }
    .home-todo button > b { margin-left: auto; font-size: 15px; }
    .home-ok { display: flex; gap: 10px; align-items: center; color: var(--ok); font-weight: 700; font-size: 13.5px; padding: 8px 2px; }
    @media (max-width: 900px) { .home-cols { grid-template-columns: minmax(0, 1fr); } }
    @media (max-width: 640px) { .home-tiles { grid-template-columns: minmax(0, 1fr); }
      .home-grp { padding: 10px; }
      .home-grp > div { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .tile { flex-direction: column; justify-content: center; min-height: 78px; padding: 10px 6px; font-size: 12.5px; text-align: center; gap: 6px; }
      .tile .bdg { position: absolute !important; top: 6px; right: 6px; margin: 0; }
      .home-stats { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
      .home-hero h2 { font-size: 18px; } }
    @media (max-width: 360px) { .home-grp > div { grid-template-columns: repeat(2, minmax(0, 1fr)); } }`;

  /* ---------- akses cepat ---------- */
  function badges(d) {
    const b = {};
    if (d.penawaran && d.penawaran.menunggu) b.pnw = d.penawaran.menunggu;
    if (d.produksi && d.produksi.poAktif) b.scan = d.produksi.poAktif;
    if (d.kirim && d.kirim.poSiapKirim) b.dn = d.kirim.poSiapKirim;
    if (d.kirim && d.kirim.sjBelumTagih) b.inv = d.kirim.sjBelumTagih;
    return b;
  }
  /* v0.9.5: akses cepat bisa diatur per user (tombol "Atur"); tersimpan di akun (users.akses_cepat), jadi sama di semua perangkat.
     Belum diatur = pilihan bawaan: maksimal 6 menu yang paling sering dipakai. */
  const DEFAULT_PICK = ['scan', 'pnw', 'po', 'dn', 'inv', 'form', 'check', 'laporan', 'pesanan'];
  const allowed = () => myPages().filter(p => p.id !== 'home');
  function chosenIds(d) {
    const ok = allowed().map(p => p.id);
    if (Array.isArray(d && d.aksesCepat)) return d.aksesCepat.filter(id => ok.includes(id));
    return DEFAULT_PICK.filter(id => ok.includes(id)).slice(0, 6);
  }
  function tiles(d) {
    const ids = chosenIds(d || {});
    const pages = allowed().filter(p => ids.includes(p.id)), b = badges(d || {});
    if (!pages.length) return '<div class="card empty" style="grid-column:1/-1;padding:22px"><i class="fa-solid fa-bolt"></i><b>Belum ada akses cepat</b>Tekan "Atur" untuk memilih menu yang ingin ditampilkan di sini.</div>';
    return GROUP_ORDER.filter(g => g !== 'Beranda').map(g => {
      const list = pages.filter(p => p.group === g);
      return list.length ? `<div class="home-grp"><small><i class="fa-solid ${GROUP_ICON[g] || 'fa-folder'}"></i>${esc(g)}</small><div>${list.map(p =>
        `<button type="button" class="tile" data-go="${p.id}">${b[p.id] ? `<span class="bdg">${num(b[p.id])}</span>` : ''}<i class="fa-solid ${p.icon}"></i>${esc(p.label)}</button>`).join('')}</div></div>` : '';
    }).join('');
  }

  /* ---------- angka penting ---------- */
  function stats(d) {
    const s = [], st = (go, icon, val, label, warn) => s.push(`<div class="stat${warn ? ' warn' : ''}" data-go="${go}" role="button" tabindex="0"><i class="fa-solid ${icon}"></i><div><b>${val}</b><small>${label}</small></div></div>`);
    if (d.produksi) st(has('scan') ? 'scan' : 'po', 'fa-qrcode', num(d.produksi.scanHariIni), 'Scan hari ini');
    if (d.pesanan) st('po', 'fa-list-check', num(d.pesanan.poBerjalan), 'PO berjalan');
    if (d.penawaran) st('pnw', 'fa-file-signature', num(d.penawaran.menunggu), 'Penawaran menunggu', d.penawaran.kedaluwarsa > 0);
    if (d.kirim) st('dn', 'fa-truck-fast', num(d.kirim.siapKirim), 'Siap kirim (sudah scan)');
    if (d.kirim && has('inv')) st('inv', 'fa-file-circle-exclamation', num(d.kirim.sjBelumTagih), 'Surat Jalan belum ditagih', d.kirim.sjBelumTagih > 0);
    if (d.tagih) st('inv', 'fa-file-invoice-dollar', rpShort(d.tagih.nilaiBulanIni), `Tagihan bulan ini (${num(d.tagih.invoiceBulanIni)} dok.)`);
    return s.length ? `<div class="stats home-stats">${s.join('')}</div>` : '';
  }

  /* ---------- panel ---------- */
  function poPanel(d) {
    const p = d.produksi; if (!p) return '';
    const list = p.po || [];
    return `<div class="card"><div class="page-bar"><h3><i class="fa-solid fa-industry"></i> PO sedang dikerjakan</h3><small class="muted">${num(p.poAktif)} PO aktif di Scanner</small></div>
      <div class="home-po">${list.length ? list.map(x => {
        const pct = x.target ? Math.min(100, Math.round(x.scan * 100 / x.target)) : 0;
        return `<button type="button" data-hpo="${esc(x.noPO)}"><div class="t"><span><b class="mono">${esc(x.noPO)}</b> <small>${esc(x.pelanggan)}${x.mop ? ' · MOP ' + esc(x.mop) : ''}</small></span>
          <small>${num(x.scan)} / ${num(x.target)} · ${pct}%</small></div><div class="bar ${pct >= 100 ? 'full' : ''}"><i style="width:${pct}%"></i></div></button>`;
      }).join('') : '<p class="hint" style="padding:10px 4px">Tidak ada PO yang sedang dikerjakan.</p>'}</div>
      ${has('scan') ? '<p class="hint" style="margin-top:6px">Ketuk PO untuk langsung membukanya di Scanner.</p>' : ''}</div>`;
  }
  function chartPanel(d) {
    const p = d.produksi; if (!p) return '';
    const h = p.harian || [], max = Math.max(1, ...h.map(x => x.n));
    const lbl = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso); return m ? HARI[new Date(+m[1], +m[2] - 1, +m[3]).getDay()].slice(0, 3) : ''; };
    return `<div class="card"><div class="page-bar"><h3><i class="fa-solid fa-chart-column"></i> Scan 7 hari terakhir</h3><small class="muted">Bulan ini ${num(p.scanBulanIni)} pcs</small></div>
      <div class="home-chart">${h.map((x, i) => `<div class="${i === h.length - 1 ? 'now' : ''}" title="${esc(x.tanggal)}: ${num(x.n)} pcs"><b>${x.n ? num(x.n) : '&nbsp;'}</b><span class="bx"><i style="height:${Math.round(x.n * 100 / max)}%"></i></span>${i === h.length - 1 ? 'Hari ini' : lbl(x.tanggal)}</div>`).join('')}</div>
      ${(p.operatorHariIni || []).length ? `<div class="sub-h" style="margin-top:12px">Operator hari ini</div>
        <div class="tags">${p.operatorHariIni.map(o => `<span class="tag">${esc(o.nama)} · ${num(o.n)}</span>`).join('')}</div>` : ''}</div>`;
  }
  function todoPanel(d) {
    const t = [], add = (go, icon, text, n) => { if (n > 0) t.push(`<button type="button" data-go="${go}"><i class="fa-solid ${icon}"></i><span>${text}</span><b>${num(n)}</b></button>`); };
    if (d.penawaran) add('pnw', 'fa-clock', 'Penawaran lewat masa berlaku (masih menunggu)', d.penawaran.kedaluwarsa);
    if (d.kirim) add('dn', 'fa-boxes-packing', 'PO punya barang sudah di-scan, belum dibuat Surat Jalan', d.kirim.poSiapKirim);
    if (d.kirim && has('inv')) add('inv', 'fa-file-circle-exclamation', 'Surat Jalan belum ditagih', d.kirim.sjBelumTagih);
    if (d.tagih) {
      add('inv', 'fa-hourglass-half', 'Proforma menunggu diterbitkan jadi invoice', d.tagih.proformaMenunggu);
      add('inv', 'fa-receipt', 'Invoice / DP belum diisi nomor faktur pajak', d.tagih.tanpaFaktur);
      add('inv', 'fa-file-code', 'Invoice / DP belum diekspor ke XML Coretax', d.tagih.belumXml);
    }
    if (d.pesanan) add('po', 'fa-circle-check', 'PO sudah selesai di-scan (cek pengiriman / export)', d.pesanan.poSelesaiScan);
    const any = d.penawaran || d.kirim || d.tagih || d.pesanan;
    if (!any) return '';
    return `<div class="card"><h3><i class="fa-solid fa-list-check"></i> Perlu ditindaklanjuti</h3>
      <div class="home-todo" style="margin-top:10px">${t.length ? t.join('') : '<div class="home-ok"><i class="fa-solid fa-circle-check"></i> Semua beres, tidak ada yang tertunda.</div>'}</div></div>`;
  }

  function render() {
    const d = ui.data || {}, u = state.user || {};
    const left = poPanel(d) + todoPanel(d), right = chartPanel(d);
    $('#page-home').innerHTML = `
      <div class="card home-hero"><div><h2>${greet()}, ${esc(String(u.name || '').split(/\s+/)[0] || 'Anda')}</h2><p>${today()} · ${esc(u.role || '')}</p></div>
        <button type="button" class="btn sm" id="homeReload"><i class="fa-solid fa-rotate"></i> Muat ulang</button></div>
      ${ui.data ? stats(d) : '<div class="skel"></div>'}
      <div class="home-sec"><i class="fa-solid fa-bolt"></i> Akses cepat
        <button type="button" class="btn sm" id="homeEdit" style="margin-left:auto;text-transform:none;letter-spacing:0"><i class="fa-solid fa-sliders"></i> Atur</button></div>
      <div class="home-tiles">${tiles(d)}</div>
      ${left || right ? `<div class="home-cols"><div>${left}</div><div>${right}</div></div>` : ''}`;
    $('#homeReload').onclick = e => load(e.currentTarget);
    $('#homeEdit').onclick = editTiles;
  }

  /** Dialog memilih menu yang tampil di Akses cepat (hanya menu yang boleh dibuka role user). */
  async function editTiles() {
    const cur = new Set(chosenIds(ui.data || {})), pages = allowed();
    const res = await modal({
      title: 'Atur akses cepat', icon: 'fa-sliders', wide: true, confirmText: 'Simpan',
      text: 'Centang menu yang ingin tampil di Beranda. Pilihan ini hanya untuk akun Anda dan ikut di semua perangkat.',
      html: `<div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:6px">
          <button type="button" class="btn sm" data-hall="1"><i class="fa-solid fa-check-double"></i> Pilih semua</button>
          <button type="button" class="btn sm" data-hall="0"><i class="fa-regular fa-square"></i> Kosongkan</button>
          <button type="button" class="btn sm" data-hdef><i class="fa-solid fa-rotate-left"></i> Pilihan bawaan</button></div>
        ${GROUP_ORDER.filter(g => g !== 'Beranda').map(g => {
          const list = pages.filter(p => p.group === g);
          return list.length ? `<div class="sub-h">${esc(g)}</div><div class="home-pick">${list.map(p => `<label class="qr-tog" style="display:flex">
            <input type="checkbox" value="${esc(p.id)}" ${cur.has(p.id) ? 'checked' : ''}><span><i class="fa-solid ${p.icon}"></i> ${esc(p.label)}</span></label>`).join('')}</div>` : '';
        }).join('')}`,
      onOpen: d => {
        $$('[data-hall]', d).forEach(b => b.onclick = () => $$('.home-pick input', d).forEach(c => { c.checked = b.dataset.hall === '1'; }));
        $('[data-hdef]', d).onclick = () => { const def = chosenIds({}); $$('.home-pick input', d).forEach(c => { c.checked = def.includes(c.value); }); };
      },
      collect: d => $$('.home-pick input:checked', d).map(c => c.value),
      action: list => api('saveHome', list)
    });
    if (!res) return;
    toast(res.message, 'ok');
    ui.data = Object.assign({}, ui.data, { aksesCepat: res.aksesCepat });
    render();
  }

  async function load(btn) {
    render();   // akses cepat langsung tampil, angka menyusul
    const d = await run(btn || null, () => api('dashboard'));
    if (!d) return;
    ui.data = d; ui.at = Date.now();
    if (state.page === 'home') render();
  }

  function bind() {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    $('.pages').insertAdjacentHTML('beforeend', '<section id="page-home" class="page" hidden></section>');
    $('#page-home').addEventListener('click', e => {
      const p = e.target.closest('[data-hpo]'); if (!p) return;
      const no = p.dataset.hpo;
      if (has('scan') && state.activePO.some(x => x.noPO === no)) { go('scan'); pickPO(no); } else go('po');
    });
    $('#page-home').addEventListener('keydown', e => { const s = e.target.closest('.stat[data-go]'); if (s && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go(s.dataset.go); } });
  }

  (window.COA_MODULES = window.COA_MODULES || []).push({
    bind,
    pages: [{ id: 'home', group: 'Beranda', order: 0, perm: '', label: 'Beranda', icon: 'fa-house', title: 'Beranda',
              sub: 'Ringkasan hari ini dan akses cepat ke semua modul.', onShow: () => load() }]
  });
})();
