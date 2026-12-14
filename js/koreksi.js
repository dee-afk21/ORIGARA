/* =====================================================================
   Origara v0.4 — menu Koreksi Scan.
   Membetulkan data scan yang salah tanpa membuka database:
   - ubah spesifikasi (deskripsi / warna / ukuran) dalam PO yang sama,
   - pindah ke PO lain,
   - hapus scan (produk bisa di-scan ulang).
   Kuota PO tetap dijaga, produk yang sudah ada di Surat Jalan aktif dikunci,
   dan setiap koreksi wajib beralasan serta tercatat di Riwayat koreksi.
   ===================================================================== */
(function () {
  'use strict';
  const ui = { rows: [], poItems: [], po: '', q: '', sel: new Set(), targets: null, log: null };
  const AKSI = { spek: 'Ubah spesifikasi', pindah: 'Pindah PO', hapus: 'Hapus scan' };
  const dmyTs = s => { const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})/.exec(s || ''); return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}` : (s || ''); };
  const spec = x => `${x.deskripsi} · ${x.warna} · ${x.ukuran}${x.remarks ? ' · ' + x.remarks : ''}`;
  // v0.10.0: baris PO dibedakan juga oleh remarks
  const lineKey = x => [x.deskripsi, x.idWarna, x.idUkuran, x.remarks || ''].join('|');
  const rmk = r => r ? ` <span class="rmk-tag">${esc(r)}</span>` : '';

  /* ---------- cari ---------- */
  async function loadTargets() {
    if (ui.targets) return ui.targets;
    ui.targets = await api('scanTargets');
    $('#kPO').innerHTML = '<option value="">— atau pilih PO (tampilkan semua scan-nya) —</option>' +
      ui.targets.map(p => `<option value="${esc(p.noPO)}">${esc(p.noPO)} · ${esc(p.pelanggan)}</option>`).join('');
    return ui.targets;
  }
  async function search(btn) {
    // Cari kode produk = di semua PO (pilihan PO sebelumnya dikosongkan supaya tidak ikut menyaring).
    if ($('#kQ').value.trim()) $('#kPO').value = '';
    const q = $('#kQ').value.trim(), po = $('#kPO').value;
    if (!q && !po) return toast('Scan / ketik kode produk, atau pilih PO.', 'info');
    const r = await run(btn, () => api('scanSearch', q, po));
    if (!r) return;
    ui.rows = r.rows; ui.poItems = r.poItems; ui.q = q; ui.po = po; ui.sel = new Set();
    // satu kode yang cocok persis & bisa dikoreksi: langsung dicentang
    if (q && r.rows.length === 1 && !r.rows[0].noDN) ui.sel.add(r.rows[0].itemCode);
    render();
    $('#kQ').select();
  }
  function render() {
    const rows = ui.rows;
    $('#kSum').textContent = rows.length ? `${fmt(rows.length)} scan ditemukan · ${fmt(ui.sel.size)} dipilih` : '';
    $('#kBar').hidden = !rows.length;
    $$('#kBar [data-kact]').forEach(b => { b.disabled = !ui.sel.size; });
    if (!rows.length) {
      $('#kList').innerHTML = ui.q || ui.po ? `<div class="empty"><i class="fa-solid fa-magnifying-glass"></i><b>Tidak ada data scan</b>
        ${ui.q ? 'Kode ini belum pernah di-scan, atau ketik sebagian kode / batch.' : 'PO ini belum punya scan.'}</div>` : '';
      return;
    }
    const allOk = rows.filter(r => !r.noDN);
    $('#kList').innerHTML = `<div class="rtable"><table><thead><tr>
        <th style="width:34px"><input type="checkbox" id="kAll" aria-label="Pilih semua" ${allOk.length && allOk.every(r => ui.sel.has(r.itemCode)) ? 'checked' : ''}></th>
        <th>Kode produk</th><th>PO</th><th>Deskripsi</th><th>Warna</th><th>Ukuran</th><th>Di-scan</th><th>Status</th></tr></thead><tbody>
      ${rows.map(r => `<tr>
        <td><input type="checkbox" data-kc="${esc(r.itemCode)}" ${ui.sel.has(r.itemCode) ? 'checked' : ''} ${r.noDN ? 'disabled' : ''} aria-label="Pilih ${esc(r.itemCode)}"></td>
        <td class="mono">${esc(r.itemCode)}</td><td class="mono">${esc(r.noPO)}</td><td>${esc(r.deskripsi)}</td><td>${esc(r.warna)}</td><td><b>${esc(r.ukuran)}</b>${rmk(r.remarks)}</td>
        <td>${esc(dmyTs(r.waktu))}<br><small class="muted">${esc(r.operator)}</small></td>
        <td>${r.noDN ? `<span class="tag warn" title="Batalkan Surat Jalan dulu untuk mengoreksi">Di ${esc(r.noDN)}</span>` : r.poStatus === 'Exported' ? '<span class="tag warn">PO sudah export</span>' : '<span class="tag">Bisa dikoreksi</span>'}</td>
      </tr>`).join('')}</tbody></table></div>`;
  }
  /* ---------- v0.9.3: scan dengan kamera / scanner handheld ----------
     Biasa: hasil scan langsung dicari (sama seperti mengetik kode lalu Cari).
     "Kumpulkan beberapa scan" dicentang: setiap produk yang di-scan DITAMBAHKAN ke daftar dan langsung dicentang,
     supaya beberapa produk bisa dikoreksi sekaligus. */
  async function scan(text) {
    text = String(text || '').trim();
    if (!text || ui.busy) return;
    $('#kQ').value = text;
    if (!$('#kMulti').checked) return search($('#kGo'));
    ui.busy = true;
    try {
      const r = await api('scanSearch', text, '');
      // QR berisi alamat (url) atau kode: ambil yang paling cocok, bukan semua yang mirip
      let hit = r.rows.filter(x => x.itemCode === text || text.endsWith('/' + x.itemCode) || text.endsWith('=' + x.itemCode));
      if (!hit.length && r.rows.length === 1) hit = r.rows;
      if (!hit.length) { toast(r.rows.length ? `"${text}" cocok dengan ${r.rows.length} scan — ketik kode lengkap.` : `Kode "${text}" belum pernah di-scan.`, 'bad'); return; }
      if (ui.q !== '(kumpulan)') { ui.rows = []; ui.sel = new Set(); ui.poItems = []; }
      ui.q = '(kumpulan)'; ui.po = ''; $('#kPO').value = '';
      let added = 0;
      hit.forEach(x => {
        if (!ui.rows.some(y => y.itemCode === x.itemCode)) { ui.rows.unshift(x); added++; }
        if (!x.noDN) ui.sel.add(x.itemCode);
      });
      render();
      const x = hit[0];
      toast(added ? `${x.itemCode} ditambahkan${x.noDN ? ' (terkunci: ada di ' + x.noDN + ')' : ''}. Total ${ui.rows.length} produk.` : `${x.itemCode} sudah ada di daftar.`, added && !x.noDN ? 'ok' : 'info');
    } catch (e) { if (e.code !== 'AUTH') toast(e.message, 'bad'); }
    finally { ui.busy = false; $('#kQ').value = ''; }
  }
  /** Setelah koreksi dalam mode kumpulan: muat ulang data tiap produk di daftar (yang dihapus scan-nya hilang dari daftar). */
  async function refreshCollected() {
    const codes = ui.rows.map(r => r.itemCode);
    const res = await Promise.all(codes.map(c => api('scanSearch', c, '').then(r => r.rows.find(x => x.itemCode === c)).catch(() => null)));
    ui.rows = res.filter(Boolean); ui.sel = new Set();
    render();
  }
  window.COA_KOREKSI = { scan, busy: () => !!ui.busy };

  const selectedRows = () => ui.rows.filter(r => ui.sel.has(r.itemCode));
  const selInfo = () => {
    const s = selectedRows(), byPO = [...new Set(s.map(r => r.noPO))];
    const exported = s.some(r => r.poStatus === 'Exported');
    return `<div class="kv"><span>Produk dipilih <b>${fmt(s.length)}</b></span><span>PO <b>${esc(byPO.join(', '))}</b></span></div>
      ${exported ? '<div class="note">Sebagian produk berasal dari PO yang sudah di-export ke sistem verifikasi. Koreksi di sini tidak otomatis mengubah data yang sudah terkirim — sesuaikan juga di sistem tersebut bila perlu.</div>' : ''}`;
  };
  const reasonField = `<label class="f"><span>Alasan koreksi *</span><input class="input" id="kAlasan" placeholder="mis. operator salah pilih ukuran saat scan" autocomplete="off"></label>`;
  const lineOptions = (items, curKey) => items.map((x, i) => {
    const key = lineKey(x);
    return `<label class="opt" style="position:relative"><input type="radio" name="kLine" value="${i}" ${key === curKey ? 'disabled' : ''}>
      <span class="size">${esc(x.ukuran)}</span><span class="opt-t"><b>${esc(x.warna)}${rmk(x.remarks)}</b><small>${esc(x.deskripsi)}</small></span>
      <span class="opt-r"><b>${fmt(Math.max(0, x.sisa))}</b><small>sisa kuota</small></span></label>`;
  }).join('');

  async function doFix(aksi) {
    const s = selectedRows();
    if (!s.length) return;
    if (aksi === 'spek' && new Set(s.map(r => r.noPO)).size > 1) return toast('Untuk ubah spesifikasi, pilih produk dari satu PO saja (atau pakai "Pindah PO").', 'bad');
    let items = [], targets = null;
    if (aksi === 'spek') {
      const r = await run(null, () => api('scanSearch', '', s[0].noPO));
      if (!r) return;
      items = r.poItems;
    }
    if (aksi === 'pindah') { try { targets = await loadTargets(); } catch (e) { return toast(e.message, 'bad'); } }
    const curKey = new Set(s.map(lineKey)).size === 1 ? lineKey(s[0]) : '';
    const res = await modal({
      title: AKSI[aksi], icon: aksi === 'hapus' ? 'fa-trash' : aksi === 'pindah' ? 'fa-right-left' : 'fa-pen-to-square',
      tone: aksi === 'hapus' ? 'bad' : '', danger: aksi === 'hapus', wide: aksi !== 'hapus', sticky: true,
      confirmText: aksi === 'hapus' ? `Hapus ${s.length} scan` : 'Simpan koreksi',
      html: selInfo() + (aksi === 'spek'
        ? `<div class="sub-h">Ubah ke spesifikasi (PO ${esc(s[0].noPO)})</div><div class="opts">${lineOptions(items, curKey)}</div>`
        : aksi === 'pindah'
          ? `<label class="f"><span>PO tujuan *</span><select class="input" id="kTo"><option value="">— Pilih PO tujuan —</option>${targets.map((p, i) =>
              `<option value="${i}">${esc(p.noPO)} · ${esc(p.pelanggan)}</option>`).join('')}</select></label><div class="opts" id="kToLines"></div>`
          : '<div class="note">Scan produk ini dihapus. Produknya kembali berstatus "belum di-scan" dan bisa di-scan ulang ke PO yang benar.</div>')
        + reasonField,
      onOpen: d => {
        if (aksi === 'pindah') $('#kTo', d).onchange = e => {
          const p = targets[+e.target.value];
          $('#kToLines', d).innerHTML = p ? (p.items.length ? lineOptions(p.items, '') : '<p class="hint">PO ini belum punya item.</p>') : '';
        };
      },
      collect: d => {
        const alasan = $('#kAlasan', d).value.trim();
        if (alasan.length < 5) throw new Error('Isi alasan koreksi (minimal 5 huruf).');
        const body = { aksi, alasan, items: s.map(r => r.itemCode) };
        if (aksi === 'hapus') return body;
        const pick = $('input[name="kLine"]:checked', d);
        if (aksi === 'pindah') {
          const p = targets[+$('#kTo', d).value];
          if (!p) throw new Error('Pilih PO tujuan.');
          if (!pick) throw new Error('Pilih spesifikasi tujuan di PO tersebut.');
          const x = p.items[+pick.value];
          return Object.assign(body, { noPO: p.noPO, deskripsi: x.deskripsi, idWarna: x.idWarna, idUkuran: x.idUkuran, remarks: x.remarks || '' });
        }
        if (!pick) throw new Error('Pilih spesifikasi yang benar.');
        const x = items[+pick.value];
        return Object.assign(body, { deskripsi: x.deskripsi, idWarna: x.idWarna, idUkuran: x.idUkuran, remarks: x.remarks || '' });
      },
      action: body => api('scanFix', body)
    });
    if (!res) return;
    toast(res.message, 'ok');
    ui.targets = null; ui.log = null;
    if (ui.q === '(kumpulan)') await refreshCollected(); else await search();
    loadLog();
    if (typeof refreshActivePO === 'function' && can('scan')) refreshActivePO();
  }

  /* ---------- riwayat ---------- */
  async function loadLog() {
    const r = await run(null, () => api('scanFixLog', $('#kLogQ').value.trim()));
    if (!r) return;
    ui.log = r;
    const desc = x => x ? `${x.noPO} · ${spec(x)}` : '(dihapus)';
    $('#kLog').innerHTML = r.length ? r.map(x => `<div class="li">
        <div class="t"><b class="mono">${esc(x.itemCode)}</b> <span class="tag ${x.aksi === 'hapus' ? 'warn' : ''}">${esc(AKSI[x.aksi])}</span>
          <small style="display:block">${esc(desc(x.sebelum))} <i class="fa-solid fa-arrow-right"></i> ${esc(desc(x.sesudah))}</small>
          <small style="display:block">Alasan: ${esc(x.alasan)} · ${esc(x.oleh)} · ${esc(dmyTs(x.waktu))}</small></div></div>`).join('')
      : '<div class="empty"><b>Belum ada koreksi</b></div>';
  }

  /* ---------- halaman ---------- */
  function bind() {
    $('.pages').insertAdjacentHTML('beforeend', `
      <section id="page-koreksi" class="page" hidden>
        <div class="card">
          <form id="kForm" class="toolbar" autocomplete="off">
            <div class="search" style="flex:2;min-width:220px"><i class="fa-solid fa-barcode"></i>
              <input class="input" id="kQ" placeholder="Scan QR / ketik kode produk atau batch…" autocapitalize="none" spellcheck="false" enterkeyhint="search"></div>
            <select class="input" id="kPO" style="flex:1;min-width:200px"><option value="">— atau pilih PO —</option></select>
            <button class="btn primary" id="kGo" type="submit"><i class="fa-solid fa-magnifying-glass"></i> Cari</button>
          </form>
          <div class="row" style="margin-top:10px;gap:10px;flex-wrap:wrap;align-items:center">
            <button class="btn" id="kCam" type="button"><i class="fa-solid fa-camera"></i><span>Scan Kamera</span></button>
            <label class="qr-tog" style="display:inline-flex"><input type="checkbox" id="kMulti"><span><i class="fa-solid fa-layer-group"></i> Kumpulkan beberapa scan (koreksi sekaligus)</span></label>
            <button class="btn sm" id="kClear" type="button" hidden><i class="fa-solid fa-eraser"></i> Kosongkan daftar</button>
          </div>
          <div id="camBox3" hidden><div id="camView3"></div></div>
          <p class="hint" style="margin-top:8px"><i class="fa-solid fa-barcode"></i> Scanner handheld (USB / bluetooth) bisa langsung dipakai: arahkan dan tembak, tidak perlu mengetuk kolom dulu.
            Produk yang sudah tercantum di Surat Jalan aktif tidak bisa dikoreksi; batalkan Surat Jalannya dulu. Setiap koreksi tercatat di riwayat.</p>
        </div>
        <div class="card">
          <div class="page-bar"><p class="muted" id="kSum" style="font-size:13.5px"></p>
            <div class="row" id="kBar" hidden>
              <button class="btn" data-kact="spek" disabled><i class="fa-solid fa-pen-to-square"></i> Ubah spesifikasi</button>
              <button class="btn" data-kact="pindah" disabled><i class="fa-solid fa-right-left"></i> Pindah PO</button>
              <button class="btn t-bad" data-kact="hapus" disabled><i class="fa-solid fa-trash"></i> Hapus scan</button>
            </div></div>
          <div id="kList"><div class="empty"><i class="fa-solid fa-barcode"></i><b>Cari produk yang mau dikoreksi</b>Scan QR produknya, ketik kodenya, atau pilih PO untuk melihat semua scan.</div></div>
        </div>
        <div class="card">
          <div class="page-bar"><h3>Riwayat koreksi</h3>
            <div class="search" style="max-width:280px"><i class="fa-solid fa-magnifying-glass"></i><input class="input" id="kLogQ" type="search" placeholder="Cari kode produk…"></div></div>
          <div class="list" id="kLog" style="margin-top:8px"></div>
        </div>
      </section>`);
    // Enter (ketik manual / scanner handheld saat kolom sedang aktif): mode kumpulan menambah ke daftar, biasa = cari
    $('#kForm').onsubmit = e => { e.preventDefault(); if ($('#kMulti').checked && $('#kQ').value.trim()) scan($('#kQ').value); else search($('#kGo')); };
    $('#kCam').onclick = () => toggleCam('koreksi');
    $('#kMulti').onchange = e => {
      $('#kClear').hidden = !e.target.checked;
      toast(e.target.checked ? 'Mode kumpulan: scan beberapa produk, semuanya masuk daftar & tercentang.' : 'Mode biasa: setiap scan langsung dicari.', 'info');
      $('#kQ').focus();
    };
    $('#kClear').onclick = () => { ui.rows = []; ui.sel = new Set(); ui.q = ''; ui.po = ''; render(); $('#kList').innerHTML = ''; $('#kQ').focus(); };
    $('#kPO').onchange = () => { if ($('#kPO').value) { $('#kQ').value = ''; search($('#kGo')); } };
    $('#kList').addEventListener('change', e => {
      if (e.target.id === 'kAll') { ui.rows.filter(r => !r.noDN).forEach(r => e.target.checked ? ui.sel.add(r.itemCode) : ui.sel.delete(r.itemCode)); return render(); }
      const c = e.target.dataset.kc; if (!c) return;
      e.target.checked ? ui.sel.add(c) : ui.sel.delete(c);
      render();
    });
    $('#kBar').onclick = e => { const b = e.target.closest('[data-kact]'); if (b) doFix(b.dataset.kact); };
    let t = 0;
    $('#kLogQ').oninput = () => { clearTimeout(t); t = setTimeout(loadLog, 350); };
  }

  (window.COA_MODULES = window.COA_MODULES || []).push({
    bind,
    pages: [{ id: 'koreksi', group: 'Operasional', order: 3, perm: 'scan.koreksi', label: 'Koreksi Scan', icon: 'fa-pen-to-square', title: 'Koreksi Scan',
              sub: 'Betulkan scan yang salah: ubah warna/ukuran, pindah PO, atau hapus scan.',
              onShow: () => { loadTargets().catch(e => toast(e.message, 'bad')); loadLog(); setTimeout(() => $('#kQ').focus(), 150); } }]
  });
})();
