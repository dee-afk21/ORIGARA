/* =====================================================================
   Origara v0.7 — Surat Penawaran (pengganti Surat Pesanan).
   Untuk klien yang TIDAK menerbitkan PO:
     staf membuat penawaran (barang + harga) -> cetak / kirim PDF ke klien ->
     setelah klien setuju (chat / telepon) staf menekan "Disetujui klien" -> otomatis jadi PO.
   - Menu "Penawaran" (staf, hak akses pnw.kelola).
   - Menu "Penawaran Saya" (akun pelanggan): melihat penawaran, progres, Surat Jalan & invoice miliknya.
   Template cetak ada di js/penawaran-cetak.js (COA_PNW), dipakai juga oleh pesan.html.
   ===================================================================== */
(function () {
  'use strict';
  const ui = { list: null, mine: null, query: '', status: 'Menunggu', timer: 0 };
  const ST = { Menunggu: 'warn', Disetujui: 'ok', Ditolak: '', Batal: '' };
  const ST_LABEL = { Menunggu: 'Menunggu jawaban klien', Disetujui: 'Disetujui · jadi PO', Ditolak: 'Ditolak klien', Batal: 'Dibatalkan' };
  const JN = { PROFORMA: 'Proforma', INVOICE: 'Invoice', DP: 'Invoice DP', PELUNASAN: 'Invoice Pelunasan' };
  const dmy = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso || ''); };
  const plusDaysDMY = n => { const d = new Date(Date.now() + n * 864e5), p = x => String(x).padStart(2, '0'); return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`; };
  const totalQty = s => s.items.reduce((a, i) => a + Number(i.qty), 0);
  const itemsLine = s => s.items.slice(0, 3).map(i => `${[i.deskripsi, i.warna, i.ukuran].filter(Boolean).join(' ')} ×${qtyText(i.qty)}`).join(' · ') + (s.items.length > 3 ? ` · +${s.items.length - 3} baris` : '');
  const stTag = s => `<span class="tag ${ST[s.status] || ''}">${esc(ST_LABEL[s.status] || s.status)}</span>`;

  /* =====================================================================
     DAFTAR PENAWARAN (staf)
     ===================================================================== */
  async function loadList(btn) {
    if (!ui.list) $('#pnwList').innerHTML = '<div class="skel"></div><div class="skel"></div>';
    const list = await run(btn, () => api('listPNW', ui.query, ui.status));
    if (list) { ui.list = list; renderList(); }
  }
  function renderList() {
    const chips = [['Menunggu', 'Menunggu jawaban'], ['', 'Semua'], ['Disetujui', 'Disetujui'], ['Ditolak', 'Ditolak'], ['Batal', 'Dibatalkan']];
    $('#pnwChips').innerHTML = chips.map(c => `<button type="button" class="chip ${ui.status === c[0] ? 'on' : ''}" data-pst="${c[0]}">${c[1]}</button>`).join('');
    const list = ui.list || [];
    if (!list.length) {
      $('#pnwList').innerHTML = `<div class="card empty" style="grid-column:1/-1"><i class="fa-solid fa-file-signature"></i><b>${ui.query ? 'Tidak ditemukan' : 'Belum ada penawaran di sini'}</b>Tekan "Buat penawaran" untuk membuat Surat Penawaran baru.</div>`;
      return;
    }
    $('#pnwList').innerHTML = list.map(s => `
      <div class="rec" data-pnw="${esc(s.no)}">
        <div class="rec-h">
          <div class="t"><b class="mono">${esc(s.no)}</b><small>${esc(s.pelanggan)} · ${esc(dmy(s.tanggal))}</small></div>
          ${stTag(s)}
        </div>
        ${s.perihal ? `<p><b>${esc(s.perihal)}</b></p>` : ''}
        <p>${esc(itemsLine(s))}</p>
        <div class="tags">
          <span class="tag">${qtyText(totalQty(s))} qty</span>
          <span class="tag ok">Total ${rupiah(s.total)}</span>
          ${s.berlaku ? `<span class="tag ${s.kedaluwarsa ? 'warn' : ''}">${s.kedaluwarsa ? '<i class="fa-solid fa-clock"></i> Lewat masa berlaku ' : 'Berlaku s/d '}${esc(dmy(s.berlaku))}</span>` : ''}
          ${s.noPO ? `<span class="tag ok">PO ${esc(s.noPO)}</span>` : ''}
        </div>
        ${s.status === 'Ditolak' && s.alasan ? `<div class="note">Alasan: ${esc(s.alasan)}</div>` : ''}
        ${s.status === 'Batal' && s.alasan ? `<p class="hint">Dibatalkan: ${esc(s.alasan)}</p>` : ''}
        <div class="row" style="justify-content:flex-end;flex-wrap:wrap">
          <button class="btn sm" data-pact="print"><i class="fa-solid fa-print"></i> Cetak</button>
          ${s.status === 'Menunggu' ? `
            <button class="btn sm" data-pact="edit"><i class="fa-solid fa-pen"></i> Edit</button>
            <button class="btn sm t-ok" data-pact="ok"><i class="fa-solid fa-handshake"></i> Disetujui klien</button>
            <button class="btn sm icon t-bad" data-pact="tolak" title="Klien menolak" aria-label="Klien menolak"><i class="fa-solid fa-thumbs-down"></i></button>
            <button class="btn sm icon t-bad" data-pact="batal" title="Batalkan penawaran" aria-label="Batalkan penawaran"><i class="fa-solid fa-ban"></i></button>` : ''}
          ${s.status === 'Ditolak' || s.status === 'Batal' ? '<button class="btn sm" data-pact="buka"><i class="fa-solid fa-rotate-left"></i> Buka lagi</button>' : ''}
        </div>
        <small class="hint">Dibuat ${esc(s.dibuatOleh)}${s.diubahOleh ? ` · diubah ${esc(s.diubahOleh)}` : ''}${s.diprosesOleh ? ` · diproses ${esc(s.diprosesOleh)}` : ''}</small>
      </div>`).join('');
  }

  /* =====================================================================
     BUAT / EDIT PENAWARAN
     ===================================================================== */
  const SPEC_EX = 'Contoh:\nDesain: Coverall Onepiece\nBrand: Maleyo FR\nJenis Kain: 100% Cotton FR 7,5 oz\nWarna: Royal Blue\nBordir:\n- Dada Kiri: Emblem Logo WCP\n- Punggung: Logo WCP\nAksesoris: Zipper Metal #5 Double Head YKK\nKancing Snap Metal Golden Brass';
  const imgBox = src => src ? `<img src="${esc(src)}" alt="Gambar produk">` : '<span><i class="fa-regular fa-image" style="font-size:22px"></i><br>Belum ada gambar</span>';
  /** Satu barang = kartu: baris isian (deskripsi … harga) + rincian untuk surat (spesifikasi, catatan harga, gambar). */
  function itemRow(it = {}) {
    const hasDet = !!(it.spesifikasi || it.ketHarga || it.gambar);
    return `<div class="pnw-item" data-img="${esc(it.gambar || '')}">
      <div class="sp-row pnw-row">
        <input class="input s-desc" list="dlPnwDesc" value="${esc(it.deskripsi)}" placeholder="Nama produk / deskripsi" aria-label="Deskripsi barang">
        <input class="input s-warna" list="dlWarna" value="${esc(it.warna)}" placeholder="Warna (opsional)" aria-label="Warna" autocomplete="off">
        <input class="input s-size" list="dlUkuran" value="${esc(it.ukuran)}" placeholder="Ukuran (opsional)" aria-label="Ukuran" autocomplete="off">
        <input class="input s-qty num" type="text" inputmode="decimal" value="${it.qty != null ? esc(String(it.qty).replace('.', ',')) : ''}" placeholder="Qty" aria-label="Jumlah" autocomplete="off">
        <select class="input s-unit" aria-label="Satuan">${unitOptions(it.satuan || 'UM.0021')}</select>
        <div class="rp"><input class="input num s-price" inputmode="decimal" value="${it.harga ? esc(fmtPrice(it.harga)) : ''}" placeholder="Harga" aria-label="Harga satuan"></div>
        <button type="button" class="btn icon t-bad" data-rowdel aria-label="Hapus barang"><i class="fa-solid fa-trash"></i></button>
      </div>
      <details class="pnw-det" ${hasDet ? 'open' : ''}>
        <summary>Spesifikasi, gambar &amp; catatan harga <small>(tampil di surat)</small></summary>
        <div class="det-grid">
          <div class="col" style="gap:8px">
            <label class="f"><span>Spesifikasi <small class="hint">— satu baris satu butir "Judul: isi"; awali "-" untuk sub-butir</small></span>
              <textarea class="input s-spec" rows="7" placeholder="${esc(SPEC_EX)}">${esc(it.spesifikasi || '')}</textarea></label>
            <label class="f"><span>Catatan harga (opsional)</span><input class="input s-ket" maxlength="200" value="${esc(it.ketHarga || '')}" placeholder="mis. +50.000 untuk size 4L / XXXL ke atas"></label>
          </div>
          <div class="col" style="gap:6px">
            <span class="hint" style="font-weight:700">Gambar produk</span>
            <div class="pnw-img">${imgBox(it.gambar)}</div>
            <div class="row" style="gap:6px"><button type="button" class="btn sm block" data-imgpick><i class="fa-solid fa-upload"></i> Pilih</button>
              <button type="button" class="btn sm icon t-bad" data-imgdel title="Hapus gambar" aria-label="Hapus gambar"><i class="fa-solid fa-xmark"></i></button></div>
          </div>
        </div>
      </details>
    </div>`;
  }
  async function editPNW(no) {
    let cur = null;
    if (no) { const r = await run(null, () => api('getPNW', no)); if (!r) return; cur = r.pnw; }
    const custs = (state.lookup.pelanggan || []).filter(c => c.aktif !== false || (cur && c.id === cur.idPelanggan));
    let prep = null;
    const res = await modal({
      title: no ? `Edit ${no}` : 'Buat Surat Penawaran', text: no ? 'Perubahan tersimpan dengan nomor yang sama.' : 'Barang + harga yang ditawarkan ke klien.',
      icon: 'fa-file-signature', wide: true, xwide: true, sticky: true, noEnter: true, confirmText: no ? 'Simpan perubahan' : 'Simpan penawaran',
      html: `
        <div class="f2">
          <label class="f w2"><span>Pelanggan *</span><select class="input" id="pCust" ${no ? 'disabled' : ''}><option value="">— Pilih pelanggan —</option>${custs.map(c =>
            `<option value="${esc(c.id)}" ${cur && cur.idPelanggan === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
          <div class="f"><span>Tanggal penawaran *</span>${dateField('pTgl', cur ? dmy(cur.tanggal) : todayDMY())}</div>
          <div class="f"><span>Berlaku sampai</span>${dateField('pBerlaku', cur ? dmy(cur.berlaku) : plusDaysDMY(14))}</div>
          <label class="f"><span>Perihal</span><input class="input" id="pPerihal" value="${esc(cur ? cur.perihal : '')}" placeholder="mis. Penawaran Harga - Coverall Maleyo FR"></label>
          <label class="f"><span>Attn (u.p.)</span><input class="input" id="pUp" value="${esc(cur ? cur.up : '')}" placeholder="mis. Bpk Burhanuddin / Dept. Procurement"></label>
          <label class="f w2"><span>Kalimat pembuka <small class="hint">(setelah "Dengan hormat,")</small></span><textarea class="input" id="pBuka" rows="2">${esc(cur ? cur.pembuka : '')}</textarea></label>
        </div>
        <div class="sub-h">Barang & harga <button type="button" class="btn sm dashed" id="pAdd"><i class="fa-solid fa-plus"></i> Tambah barang</button></div>
        <div class="pnw-head" style="padding:0 11px"><div>Nama produk</div><div>Warna</div><div>Ukuran</div><div>Qty</div><div>Satuan</div><div>Harga satuan</div><div></div></div>
        <div id="pRows" style="display:grid;gap:10px">${cur ? cur.items.map(itemRow).join('') : itemRow()}</div>
        <p class="hint" id="pSum"></p>
        <input type="file" id="pImgFile" accept="image/png,image/jpeg,image/webp" hidden>
        <datalist id="dlPnwDesc"></datalist>
        <label class="qr-tog" style="display:inline-flex"><input type="checkbox" id="pTotal" ${cur && cur.tampilTotal ? 'checked' : ''}><span>Tampilkan tabel Sub Total, PPN &amp; Total di surat</span></label>
        <label class="f"><span>Keterangan <small class="hint">— satu baris = satu butir (a., b., c. otomatis)</small></span><textarea class="input" id="pSyarat" rows="6" placeholder="Pengiriman Barang : 3-4 minggu setelah DP kami terima.&#10;Pembayaran : DP 50%, Pelunasan sebelum barang dikirim.&#10;Harga di atas belum termasuk PPN&#10;Harga di atas sudah termasuk biaya pengiriman untuk area JABOTABEK.&#10;Purchase Order (PO) yang telah diterbitkan tidak dapat diubah atau dibatalkan.">${esc(cur ? cur.syarat : '')}</textarea></label>
        <p class="hint" style="margin-top:-6px">Bila tidak ada butir tentang masa berlaku, baris "Penawaran berlaku sampai dengan …" ditambahkan otomatis dari tanggal "Berlaku sampai".</p>
        <label class="f"><span>Kalimat penutup</span><textarea class="input" id="pTutup" rows="2">${esc(cur ? cur.penutup : '')}</textarea></label>
        <label class="f"><span>Catatan tambahan (opsional)</span><textarea class="input" id="pCat" rows="2">${esc(cur ? cur.catatan : '')}</textarea></label>
        <div id="pSigner"></div>`,
      onOpen: d => {
        const box = $('#pRows', d);
        let imgItem = null;
        const sum = () => {
          let q = 0, sub = 0;
          $$('.pnw-row', d).forEach(r => { const n = parseQty($('.s-qty', r).value) || 0, h = parsePrice($('.s-price', r).value); q += n; sub += Number.isFinite(h) ? Math.round(n * h * 100) / 100 : 0; });
          $('#pSum', d).textContent = `${$$('.pnw-row', d).length} barang · ${qtyText(q)} qty · subtotal ${rupiah(sub)} (PPN dihitung otomatis)`;
        };
        const loadPrep = async id => {
          prep = null; if (!id) return;
          try { prep = await api('pnwPrepare', id); } catch (e) { toast(e.message, 'bad'); return; }
          $('#dlPnwDesc', d).innerHTML = prep.deskripsi.map(x => `<option value="${esc(x)}"></option>`).join('');
          if (!no && !$('#pUp', d).value) $('#pUp', d).value = prep.pelanggan.up || '';
          if (!$('#pSyarat', d).value) $('#pSyarat', d).value = prep.syarat || '';
          if (!$('#pBuka', d).value) $('#pBuka', d).value = prep.pembuka || '';
          if (!$('#pTutup', d).value) $('#pTutup', d).value = prep.penutup || '';
          const s = prep.penandatangan || {};
          if (!no) $('#pSigner', d).innerHTML = `<div class="signer"><i class="fa-solid fa-signature" style="font-size:20px;color:var(--brand)"></i>
            <div style="flex:1;min-width:0">Ditandatangani: <b>${esc(s.nama || '(nama belum diisi)')}</b>${s.jabatan ? ' · ' + esc(s.jabatan) : ''}${s.telepon ? ' · ' + esc(s.telepon) : ''}
            <br><small class="hint">${s.sumber === 'user'
              ? (s.adaTtd ? 'Tanda tangan Anda sendiri.' : '<b style="color:var(--warn)">Anda belum mengunggah tanda tangan.</b> Tekan tombol akun / Keluar (pojok kanan atas) → "Tanda tangan &amp; jabatan saya".')
              : 'Penandatangan perusahaan (Pengaturan → Rekening & TTD).'} Dokumen juga diberi QR verifikasi keaslian.</small></div></div>`;
        };
        $('#pCust', d).onchange = e => loadPrep(e.target.value);
        if (cur) loadPrep(cur.idPelanggan);
        $('#pAdd', d).onclick = () => {
          const items = $$('.pnw-item', box), last = items[items.length - 1];
          box.insertAdjacentHTML('beforeend', itemRow(last ? { deskripsi: $('.s-desc', last).value, warna: $('.s-warna', last).value, satuan: $('.s-unit', last).value, harga: parsePrice($('.s-price', last).value) || '' } : {}));
          const nw = $$('.pnw-item', box); $('.s-size', nw[nw.length - 1]).focus(); sum();
        };
        box.addEventListener('click', e => {
          const it = e.target.closest('.pnw-item'); if (!it) return;
          if (e.target.closest('[data-rowdel]') && $$('.pnw-item', box).length > 1) { it.remove(); sum(); }
          else if (e.target.closest('[data-imgpick]')) { imgItem = it; $('#pImgFile', d).click(); }
          else if (e.target.closest('[data-imgdel]')) { it.dataset.img = ''; $('.pnw-img', it).innerHTML = imgBox(''); }
        });
        $('#pImgFile', d).onchange = async e => {
          const f = e.target.files[0], it = imgItem; e.target.value = ''; imgItem = null;
          if (!f || !it) return;
          try {
            let data = await window.coaShrinkImage(f, 800, 'image/jpeg', .85);
            if (data.length > 480000) data = await window.coaShrinkImage(f, 560, 'image/jpeg', .78);
            if (data.length > 480000) throw new Error('Gambar terlalu besar. Pakai gambar yang lebih sederhana.');
            it.dataset.img = data; $('.pnw-img', it).innerHTML = imgBox(data);
          } catch (x) { toast(x.message, 'bad'); }
        };
        box.addEventListener('input', sum); sum();
      },
      collect: d => {
        const id = $('#pCust', d).value;
        if (!id) throw new Error('Pilih pelanggan.');
        const v = k => $('#' + k, d).value.trim();
        if (!validDMY(v('pTgl'))) throw new Error('Tanggal penawaran tidak valid. Format: DD/MM/YYYY.');
        if (v('pBerlaku') && !validDMY(v('pBerlaku'))) throw new Error('Tanggal berlaku tidak valid. Format: DD/MM/YYYY.');
        const items = $$('.pnw-item', d).map((r, i) => {
          const w = $('.s-warna', r).value.trim(), z = $('.s-size', r).value.trim(), q = parseQty($('.s-qty', r).value);
          const it = { deskripsi: $('.s-desc', r).value.trim(), idWarna: w ? idOf('warna', w) : '', idUkuran: z ? idOf('ukuran', z) : '',
                       qtyTarget: Number.isFinite(q) ? String(q) : '', satuan: $('.s-unit', r).value, harga: parsePrice($('.s-price', r).value),
                       spesifikasi: $('.s-spec', r).value.replace(/\s+$/, ''), ketHarga: $('.s-ket', r).value.trim(), gambar: r.dataset.img || '' };
          if (!it.deskripsi) throw new Error(`Isi deskripsi barang baris ke-${i + 1}.`);
          if (!Number.isFinite(q) || q <= 0) { $('.s-qty', r).classList.add('invalid'); throw new Error(`Isi jumlah barang baris ke-${i + 1} (boleh desimal, maks. 2 angka di belakang koma).`); }
          if (!Number.isFinite(it.harga) || it.harga <= 0) { $('.s-price', r).classList.add('invalid'); throw new Error(`Isi harga barang baris ke-${i + 1}.`); }
          return it;
        });
        return { no: no || '', idPelanggan: id, tanggal: v('pTgl'), berlaku: v('pBerlaku'), perihal: v('pPerihal'), up: v('pUp'), syarat: v('pSyarat'), catatan: v('pCat'),
                 pembuka: v('pBuka'), penutup: v('pTutup'), tampilTotal: $('#pTotal', d).checked, items };
      },
      action: data => api('savePNW', data)
    });
    if (!res) return;
    toast(res.message, 'ok');
    if (!no) { ui.status = 'Menunggu'; ui.query = ''; $('#pnwSearch').value = ''; }
    loadList();
    modal({
      title: 'Penawaran tersimpan', text: res.no, icon: 'fa-circle-check', tone: 'ok', noConfirm: true, cancelText: 'Tutup',
      html: `<p class="hint">Cetak / simpan PDF lalu kirim ke klien. Setelah klien setuju, tekan "Disetujui klien" pada penawaran ini.</p>
             <button type="button" class="btn primary block" data-p><i class="fa-solid fa-print"></i> Cetak Surat Penawaran</button>`,
      onOpen: (d, finish) => { $('[data-p]', d).onclick = () => { printPNW(res.no); finish(null); }; }
    });
  }

  /* =====================================================================
     STATUS: DISETUJUI (JADI PO) / DITOLAK / BATAL / BUKA LAGI
     ===================================================================== */
  async function approve(no) {
    const s = (ui.list || []).find(x => x.no === no); if (!s) return;
    // Bisa di-scan QR? Perlu warna + ukuran dan jumlah bulat.
    const qrOK = i => !!(i.idWarna && i.idUkuran) && Number.isInteger(Number(i.qty));
    const defJenis = s.items.every(qrOK) ? 'PRODUKSI' : s.items.some(qrOK) ? 'CAMPUR' : 'TANPA_QR';
    const seg = (j, icon, label, sub) => `<button type="button" data-jenis="${j}" class="${j === defJenis ? 'on' : ''}"><i class="fa-solid ${icon}"></i><b>${label}</b><small>${sub}</small></button>`;
    const res = await modal({
      title: `Klien menyetujui ${no}?`, text: `${s.pelanggan} · total ${rupiah(s.total)}`, icon: 'fa-handshake', tone: 'ok', wide: true,
      confirmText: 'Setujui & buat PO',
      html: `
        ${s.kedaluwarsa ? '<div class="note">Penawaran ini sudah lewat masa berlaku. Pastikan harga masih sesuai.</div>' : ''}
        <div class="f"><span>Jenis PO *</span><div class="jenis-seg" id="aJenis">
          ${seg('PRODUKSI', 'fa-qrcode', 'Produksi', 'Semua di-scan QR')}${seg('TANPA_QR', 'fa-boxes-stacked', 'Tanpa QR', 'Bahan baku / trading')}${seg('CAMPUR', 'fa-layer-group', 'Campur', 'Pilih per barang')}
        </div></div>
        <div class="f2">
          <label class="f"><span>Nomor PO</span><input class="input mono" id="aPO" value="${esc(no)}"></label>
          <div class="f"><span>Tanggal PO (tanggal klien setuju) *</span>${dateField('aTgl', todayDMY())}</div>
          <label class="f a-qr"><span>MOP *</span><input class="input" id="aMOP" placeholder="mis. MCTG/26/13048"></label>
          <div class="f a-qr"><span>Tanggal produksi *</span>${dateField('aProd', todayDMY())}</div>
        </div>
        <div class="list" style="padding:0">${s.items.map((i, n) => `<div class="li"><div class="t"><b>${esc(i.deskripsi)}</b><small>${[i.warna, i.ukuran].filter(Boolean).map(esc).join(' · ')}${i.warna || i.ukuran ? ' · ' : ''}${qtyText(i.qty)} × ${rupiah(i.harga)}</small></div>
          <label class="qr-tog a-tog" style="grid-column:auto"><input type="checkbox" class="a-qrline" data-n="${n}" ${qrOK(i) ? 'checked' : ''}><span><i class="fa-solid fa-qrcode"></i> Pakai QR</span></label></div>`).join('')}</div>
        <p class="hint">Barang, jumlah, harga, dan satuan ikut menjadi PO. Nomor PO bawaan = nomor penawaran (tampil di invoice dan XML Coretax sebagai nomor PO).
          Barang ber-QR wajib punya warna &amp; ukuran dan jumlah bulat — bila belum, edit penawarannya dulu.</p>`,
      onOpen: d => {
        const apply = j => {
          $$('#aJenis [data-jenis]', d).forEach(b => b.classList.toggle('on', b.dataset.jenis === j));
          $$('.a-qr', d).forEach(el => { el.hidden = j === 'TANPA_QR'; });
          $$('.a-tog', d).forEach(el => { el.style.display = j === 'CAMPUR' ? 'inline-flex' : 'none'; });
        };
        $('#aJenis', d).onclick = e => { const b = e.target.closest('[data-jenis]'); if (b) apply(b.dataset.jenis); };
        apply(defJenis);
      },
      collect: d => {
        const jenis = ($('#aJenis .on', d) || {}).dataset.jenis || 'PRODUKSI';
        const mop = $('#aMOP', d).value.trim(), tgl = $('#aTgl', d).value, prod = $('#aProd', d).value;
        if (!validDMY(tgl)) throw new Error('Tanggal PO tidak valid.');
        if (jenis !== 'TANPA_QR') {
          if (!mop) throw new Error('MOP wajib diisi.');
          if (!validDMY(prod)) throw new Error('Tanggal produksi tidak valid.');
        }
        const qr = $$('.a-qrline', d).map(c => c.checked);
        if (jenis === 'CAMPUR' && (qr.every(Boolean) || !qr.some(Boolean))) throw new Error('Jenis Campur: centang sebagian barang sebagai "Pakai QR", jangan semua atau tidak sama sekali.');
        return { no, noPO: $('#aPO', d).value.trim(), jenis, mop: jenis === 'TANPA_QR' ? '' : mop, tglPO: tgl, tglProduksi: jenis === 'TANPA_QR' ? '' : prod, qr };
      },
      action: data => api('approvePNW', data)
    });
    if (!res) return;
    toast(res.message, 'ok');
    if (res.activePO) { state.activePO = res.activePO; if (typeof renderPOSelect === 'function') renderPOSelect(); }
    loadList();
  }
  async function setStatus(no, st) {
    const cfg = {
      Ditolak: { title: `Klien menolak ${no}?`, icon: 'fa-thumbs-down', confirm: 'Tandai ditolak', label: 'Alasan klien menolak *', need: true },
      Batal: { title: `Batalkan ${no}?`, icon: 'fa-ban', confirm: 'Batalkan penawaran', label: 'Alasan (opsional)', need: false },
      Menunggu: { title: `Buka lagi ${no}?`, icon: 'fa-rotate-left', confirm: 'Buka lagi', label: '', need: false }
    }[st];
    const res = await modal({
      title: cfg.title, icon: cfg.icon, tone: st === 'Menunggu' ? '' : 'bad', danger: st !== 'Menunggu', confirmText: cfg.confirm,
      text: st === 'Menunggu' ? 'Penawaran kembali berstatus "Menunggu jawaban klien" dan bisa diedit lagi.' : '',
      html: cfg.label ? `<label class="f"><span>${cfg.label}</span><input class="input" id="sAl" placeholder="${st === 'Ditolak' ? 'mis. harga terlalu tinggi' : ''}"></label>` : '',
      collect: d => { const v = cfg.label ? $('#sAl', d).value.trim() : ''; if (cfg.need && !v) throw new Error('Isi alasannya.'); return v; },
      action: al => api('pnwStatus', no, st, al)
    });
    if (res) { toast(res.message, 'ok'); loadList(); }
  }

  /* =====================================================================
     CETAK
     ===================================================================== */
  async function printPNW(no) {
    let w = null;
    try { w = window.open('', '_blank'); } catch (e) { w = null; }
    if (w) w.document.write('<p style="font:16px Arial;padding:24px">Menyiapkan dokumen…</p>');
    try { await COA_PNW.print(await api('getPNW', no), w); }
    catch (e) { if (w) w.close(); if (e.code !== 'AUTH') toast(e.message, 'bad'); }
  }

  /* =====================================================================
     PENAWARAN SAYA (akun pelanggan)
     ===================================================================== */
  async function loadMine(btn) {
    if (!ui.mine) $('#myList').innerHTML = '<div class="skel"></div><div class="skel"></div>';
    const list = await run(btn, () => api('listPNW', '', ''));
    if (list) { ui.mine = list; renderMine(); }
  }
  function renderMine() {
    $('#myWho').textContent = state.user.pelanggan || '';
    const list = ui.mine || [];
    if (!list.length) {
      $('#myList').innerHTML = '<div class="card empty" style="grid-column:1/-1"><i class="fa-solid fa-file-signature"></i><b>Belum ada penawaran</b>Penawaran dari kami akan muncul di sini.</div>';
      return;
    }
    $('#myList').innerHTML = list.map(s => {
      const pr = s.progres || { target: 0, selesai: 0, dikirim: 0 };
      const pct = pr.target ? Math.min(100, Math.round(pr.selesai * 100 / pr.target)) : 0;
      return `<div class="rec" data-pnw="${esc(s.no)}">
        <div class="rec-h"><div class="t"><b class="mono">${esc(s.no)}</b><small>${esc(dmy(s.tanggal))}${s.perihal ? ' · ' + esc(s.perihal) : ''}</small></div>
          <span class="tag ${ST[s.status] || ''}">${esc({ Menunggu: 'Menunggu persetujuan Anda', Disetujui: 'Disetujui', Ditolak: 'Ditolak' }[s.status] || s.status)}</span></div>
        <p>${esc(itemsLine(s))}</p>
        <div class="tags"><span class="tag">${qtyText(totalQty(s))} qty</span><span class="tag ok">Total ${rupiah(s.total)}</span>${s.berlaku ? `<span class="tag">Berlaku s/d ${esc(dmy(s.berlaku))}</span>` : ''}</div>
        ${s.status === 'Disetujui' ? `
          <div class="tags"><span class="tag ok">No. PO ${esc(s.noPO)}</span></div>
          <div><small class="hint">Progres ${qtyText(pr.selesai)} / ${qtyText(pr.target)} · dikirim ${qtyText(pr.dikirim)}</small><div class="bar ${pct >= 100 ? 'full' : ''}"><i style="width:${pct}%"></i></div></div>
          ${(s.suratJalan || []).length ? `<div class="sub-h">Pengiriman</div>${s.suratJalan.map(d => `<div class="row" style="justify-content:space-between;flex-wrap:wrap"><span class="mono">${esc(d.no)} · ${esc(dmy(d.tanggal))} · ${qtyText(d.qty)} barang</span><span class="row"><button class="btn sm" data-myp="dn:${esc(d.no)}">Surat Jalan</button><button class="btn sm" data-myp="pl:${esc(d.no)}">Packing List</button></span></div>`).join('')}` : ''}
          ${(s.tagihan || []).length ? `<div class="sub-h">Tagihan</div>${s.tagihan.map(v => `<div class="row" style="justify-content:space-between"><span><span class="mono">${esc(v.no)}</span> · ${esc(JN[v.jenis] || v.jenis)} · ${rupiah(v.total)}</span><button class="btn sm" data-myp="inv:${esc(v.no)}"><i class="fa-solid fa-print"></i></button></div>`).join('')}` : ''}` : ''}
        ${s.status === 'Ditolak' && s.alasan ? `<div class="note">Alasan: ${esc(s.alasan)}</div>` : ''}
        <div class="row" style="justify-content:flex-end"><button class="btn sm" data-myp="pnw:${esc(s.no)}"><i class="fa-solid fa-print"></i> Cetak penawaran</button></div>
      </div>`;
    }).join('');
  }

  /* =====================================================================
     HALAMAN & EVENT
     ===================================================================== */
  const PAGES_HTML = `
    <section id="page-pesanan" class="page" hidden>
      <div class="card" style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;justify-content:space-between">
        <div><h2 id="myWho"></h2><p class="muted" style="font-size:13.5px">Penawaran harga dari kami, status persetujuan, produksi, pengiriman, dan tagihan.</p></div>
        <button class="btn icon" id="btnReloadMy" title="Muat ulang" aria-label="Muat ulang"><i class="fa-solid fa-rotate"></i></button>
      </div>
      <div class="grid-cards" id="myList"></div>
    </section>
    <section id="page-pnw" class="page" hidden>
      <div class="page-bar">
        <div class="search" style="max-width:360px"><i class="fa-solid fa-magnifying-glass"></i><input class="input" id="pnwSearch" type="search" placeholder="Cari nomor, pelanggan, perihal, PO…"></div>
        <div class="row"><button class="btn icon" id="btnReloadPNW" title="Muat ulang" aria-label="Muat ulang"><i class="fa-solid fa-rotate"></i></button>
          <button class="btn primary" id="btnNewPNW"><i class="fa-solid fa-plus"></i> Buat penawaran</button></div>
      </div>
      <div class="chips" id="pnwChips"></div>
      <div class="grid-cards" id="pnwList"></div>
      <p class="hint"><b>Alur:</b> buat penawaran → cetak / simpan PDF dan kirim ke klien → setelah klien setuju tekan <b>Disetujui klien</b> → otomatis menjadi PO dan bisa langsung di-scan.
        Klien juga bisa melihat penawarannya lewat link pelanggan (menu Pelanggan → ikon <i class="fa-solid fa-link"></i>).</p>
    </section>`;

  function bind() {
    $('.pages').insertAdjacentHTML('beforeend', PAGES_HTML);
    $('#btnNewPNW').onclick = () => editPNW(null);
    $('#btnReloadPNW').onclick = e => loadList(e.currentTarget);
    $('#pnwSearch').oninput = e => { clearTimeout(ui.timer); ui.timer = setTimeout(() => { ui.query = e.target.value.trim(); loadList(); }, 350); };
    $('#pnwChips').onclick = e => { const b = e.target.closest('[data-pst]'); if (b) { ui.status = b.dataset.pst; loadList(); } };
    $('#pnwList').onclick = e => {
      const b = e.target.closest('[data-pact]'); if (!b) return;
      const no = b.closest('[data-pnw]').dataset.pnw;
      ({ print: printPNW, edit: editPNW, ok: approve, tolak: n => setStatus(n, 'Ditolak'), batal: n => setStatus(n, 'Batal'), buka: n => setStatus(n, 'Menunggu') })[b.dataset.pact](no);
    };
    $('#btnReloadMy').onclick = e => loadMine(e.currentTarget);
    $('#myList').onclick = e => {
      const p = e.target.closest('[data-myp]'); if (!p) return;
      const i = p.dataset.myp.indexOf(':'), k = p.dataset.myp.slice(0, i), no = p.dataset.myp.slice(i + 1);
      if (k === 'pnw') return printPNW(no);
      if (k === 'inv') return COA_INV.print(no);
      return COA_DOC.printDN(no, k);
    };
  }

  (window.COA_MODULES = window.COA_MODULES || []).push({
    bind,
    pages: [
      { id: 'pesanan', group: 'Portal', customer: true, perm: 'sp.pesan', label: 'Penawaran Saya', icon: 'fa-file-signature', title: 'Penawaran & Pesanan Saya',
        sub: 'Penawaran dari kami, progres produksi, pengiriman, dan tagihan.', onShow: () => loadMine() },
      { id: 'pnw', group: 'Pesanan', order: 1, perm: 'pnw.kelola', label: 'Penawaran', icon: 'fa-file-signature', title: 'Surat Penawaran',
        sub: 'Untuk klien tanpa PO: kirim penawaran, setelah disetujui klien otomatis jadi PO.', onShow: () => loadList() }
    ]
  });
})();
