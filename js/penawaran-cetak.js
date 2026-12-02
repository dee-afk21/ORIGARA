/* =====================================================================
   Origara v0.9 — template cetak Surat Penawaran Harga (A4 tegak), format surat.
   Mengikuti contoh BTG (sheet PRINT "00. PENAWARAN HARGA.xls"):
     Tanggal / Nomor / Perihal / Kepada / Attn -> Dengan hormat + kalimat pembuka ->
     kotak per barang (Nama Produk, Spesifikasi bertingkat a. b. c. / i. ii., gambar di kanan, Qty, Harga) ->
     Keterangan a. b. c. -> kalimat penutup -> kota & tanggal, perusahaan, tanda tangan, nama - telepon, jabatan.
   Ditambah QR "e-stamp" (logo perusahaan di tengah) untuk cek keaslian dokumen lewat cek-dokumen.html.
   Berdiri sendiri (butuh COA_PRINT & COA_CERT dari js/sertifikat.js), dipakai oleh aplikasi dan pesan.html.
   ===================================================================== */
(function () {
  'use strict';
  const e = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const longDate = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${+m[3]} ${BULAN[+m[2] - 1]} ${m[1]}` : (iso || '-'); };
  const rp0 = n => Math.round(Number(n || 0)).toLocaleString('id-ID');
  const rpHarga = n => Number(n || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 });
  const qtyFmt = n => Number(n || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 });
  const UNIT = { 'UM.0021': 'pcs', 'UM.0019': 'set', 'UM.0017': 'lusin', 'UM.0018': 'unit', 'UM.0022': 'boks', 'UM.0037': 'karton' };
  const uom = c => UNIT[c] || (typeof window.unitName === 'function' ? window.unitName(c) : c);
  const ABC = 'abcdefghijklmnopqrstuvwxyz';
  const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii', 'xiii', 'xiv', 'xv', 'xvi', 'xvii', 'xviii', 'xix', 'xx'];
  const abc = i => i < 26 ? ABC[i] : ABC[Math.floor(i / 26) - 1] + ABC[i % 26];
  const DEF_PEMBUKA = 'Sehubungan dengan kebutuhan yang Bapak/Ibu informasikan sebelumnya, berikut kami sampaikan penawaran harga terbaik kami sebagai berikut:';
  const DEF_PENUTUP = 'Demikian penawaran ini kami sampaikan dan kami menunggu kabar baik dari Bapak/Ibu.';

  function terbilang(n) {
    n = Math.round(Math.abs(Number(n) || 0));
    const s = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
    const t = x => x < 12 ? s[x] : x < 20 ? t(x - 10) + ' belas' : x < 100 ? t(Math.floor(x / 10)) + ' puluh ' + t(x % 10)
      : x < 200 ? 'seratus ' + t(x - 100) : x < 1000 ? t(Math.floor(x / 100)) + ' ratus ' + t(x % 100)
      : x < 2000 ? 'seribu ' + t(x - 1000) : x < 1e6 ? t(Math.floor(x / 1000)) + ' ribu ' + t(x % 1000)
      : x < 1e9 ? t(Math.floor(x / 1e6)) + ' juta ' + t(x % 1e6)
      : x < 1e12 ? t(Math.floor(x / 1e9)) + ' miliar ' + t(x % 1e9) : t(Math.floor(x / 1e12)) + ' triliun ' + t(x % 1e12);
    const w = (n === 0 ? 'nol' : t(n)).replace(/\s+/g, ' ').trim() + ' rupiah';
    return w[0].toUpperCase() + w.slice(1);
  }

  /**
   * Spesifikasi (teks bebas) -> daftar bertingkat.
   *   "Desain: Coverall Onepiece"        -> butir utama a., b., c. (label : isi)
   *   "- Dada Kiri: Emblem Logo WCP"     -> sub-butir i., ii. di bawah butir utama sebelumnya (awali "-" atau spasi)
   *   "Kancing Snap Metal Golden Brass"  -> baris lanjutan isi butir sebelumnya (tanpa ":")
   */
  function parseSpec(text) {
    const out = [];
    String(text || '').split(/\r?\n/).forEach(raw => {
      if (!raw.trim()) return;
      const sub = /^(\s{2,}|\t|\s*[-•*]\s)/.test(raw);
      const line = raw.trim().replace(/^[-•*]\s*/, '');
      const k = line.indexOf(':');
      const lv = k > 0 && k <= 40 ? { label: line.slice(0, k).trim(), value: line.slice(k + 1).trim() } : { label: '', value: line };
      const last = out[out.length - 1];
      if (sub && last) last.subs.push(lv);
      else if (lv.label || !last) out.push(Object.assign(lv, { extra: [], subs: [] }));
      else if (last.subs.length) last.subs[last.subs.length - 1].value += '\n' + lv.value;
      else last.extra.push(lv.value);
    });
    return out;
  }
  function specHtml(text) {
    const L = parseSpec(text);
    if (!L.length) return '';
    const plain = L.every(x => !x.label && !x.subs.length);
    if (plain) return L.map(x => [x.value].concat(x.extra).map(v => `<div>${e(v)}</div>`).join('')).join('');
    // v0.9.1: huruf a. b. c. hanya untuk butir yang punya judul ("Judul: isi"). Baris tanpa judul ditulis apa adanya
    // (tanpa huruf, tanpa kolom judul kosong), sub-butirnya tetap i. ii. iii. tepat di bawahnya.
    const body = x => `${x.value ? `<div>${e(x.value)}</div>` : ''}${x.extra.map(v => `<div>${e(v)}</div>`).join('')}
        ${x.subs.length ? `<table class="sp2">${x.subs.map((s, j) => `<tr><td class="n">${ROMAN[j] || j + 1}.</td>${s.label
          ? `<td class="lb">${e(s.label)}</td><td class="c">:</td><td>` : '<td colspan="3">'}${e(s.value).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table>` : ''}`;
    let k = 0;
    return `<table class="sp">${L.map(x => x.label
      ? `<tr><td class="n">${abc(k++)}.</td><td class="lb">${e(x.label)}</td><td class="c">:</td><td>${body(x)}</td></tr>`
      : `<tr><td colspan="4">${body(x)}</td></tr>`).join('')}</table>`;
  }
  /** Keterangan / syarat: satu baris = satu butir a. b. c. (penomoran lama "1." / "a." / "-" di awal baris dibuang). */
  function syaratList(v) {
    const lines = String(v.syarat || '').split(/\r?\n/).map(s => s.trim().replace(/^([a-z0-9]{1,2}[.)]|[-•*])\s+/i, '')).filter(Boolean);
    // v0.9.2: masa berlaku tidak lagi ditambahkan di sini (dulu terlewat bila ada kata "berlaku" di keterangan);
    // sekarang selalu tampil di kepala surat ("Berlaku s/d").
    return lines;
  }

  /** Alamat halaman cek keaslian dokumen (satu folder dengan aplikasi). */
  function verifyUrl(kode) {
    if (!kode) return '';
    let base;
    try { base = new URL('cek-dokumen.html', document.baseURI).href; } catch (x) { return ''; }
    // &uji hanya saat uji lokal (PGlite)
    return base + '?k=' + encodeURIComponent(kode) + (new URLSearchParams(location.search).has('uji') ? '&uji' : '');
  }

  const CSS = `
    @page { size: A4 portrait; margin: 0; }
    .pnw { width: 210mm; min-height: 297mm; padding: 9mm 15mm 12mm; font: 10pt/1.38 Arial, Helvetica, sans-serif; color: #111; position: relative; box-sizing: border-box;
           -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .pnw * { box-sizing: border-box; }
    .pnw table { border-collapse: collapse; }
    .pnw td { vertical-align: top; padding: 0; }
    .pnw .hd { margin: 1mm 0 4mm 2mm; }
    .pnw .hd td { padding: .35mm 0; }
    .pnw .hd .k { width: 22mm; white-space: nowrap; } .pnw .hd .c { width: 4mm; }
    .pnw .hd .gap td { height: 3mm; }
    .pnw .hd .alm { font-size: 9pt; white-space: pre-line; max-width: 95mm; }
    .pnw .open { margin: 0 0 3mm 2mm; }
    .pnw .open p { margin: 0; }
    .pnw .box { border: .35mm solid #111; margin-bottom: 3mm; break-inside: avoid; page-break-inside: avoid; display: grid; grid-template-columns: 1fr auto; }
    .pnw .box .main { min-width: 0; }
    .pnw .box .pic { width: 46mm; border-left: .35mm solid #111; padding: 2mm; display: flex; align-items: center; justify-content: center; }
    .pnw .box .pic img { max-width: 100%; max-height: 70mm; object-fit: contain; display: block; }
    .pnw .row3 { display: grid; grid-template-columns: 25mm 4mm 1fr; padding: .7mm 1.5mm; }
    .pnw .row3.nm { font-weight: 700; border-bottom: .35mm solid #111; }
    .pnw .row3.q { font-weight: 700; border-top: .35mm solid #111; }
    .pnw .row3.h { font-weight: 700; border-top: .35mm solid #111; }
    .pnw .row3 .rp { display: inline-block; min-width: 8mm; }
    .pnw table.sp { width: 100%; }
    .pnw table.sp td { padding: .1mm 0; }
    .pnw table.sp .n { width: 5mm; } .pnw table.sp .lb { width: 23mm; white-space: nowrap; padding-right: 1mm; } .pnw table.sp .c { width: 3mm; }
    .pnw table.sp2 { width: 100%; }
    .pnw table.sp2 .n { width: 6mm; } .pnw table.sp2 .lb { width: 1%; white-space: nowrap; padding-right: 2mm; }
    .pnw .tot-wrap { display: grid; grid-template-columns: 1fr 78mm; gap: 6mm; margin: 1mm 0 3mm; break-inside: avoid; }
    .pnw table.tot { width: 100%; }
    .pnw .tot td { padding: 1mm 2mm; border: .3mm solid #999; text-align: right; }
    .pnw .tot tr.g td { font-weight: 800; background: #f1f3f5; }
    .pnw .says { font-style: italic; color: #333; align-self: end; }
    .pnw .ket { margin: 4mm 0 0; break-inside: avoid; }
    .pnw .ket b { display: block; margin: 0 0 1mm 2mm; }
    .pnw .ket table td { padding: .5mm 0; }
    .pnw .ket .n { width: 6mm; padding-left: 0; }
    .pnw .cat { margin: 3mm 0 0 2mm; white-space: pre-line; }
    .pnw .close { margin: 5mm 0 0 2mm; }
    .pnw .foot { display: flex; justify-content: space-between; align-items: flex-end; gap: 8mm; margin: 5mm 0 0 2mm; break-inside: avoid; page-break-inside: avoid; }
    .pnw .sign { min-width: 62mm; }
    .pnw .sign img { height: 24mm; max-width: 62mm; object-fit: contain; object-position: left center; display: block; margin: 1mm 0; }
    .pnw .sign .sp-ttd { height: 24mm; }
    .pnw .sign .nm { font-weight: 700; }
    .pnw .sign .jb { font-weight: 700; }
    .pnw .estamp { display: flex; gap: 2.5mm; align-items: center; border: .5mm solid #0b5d1e; border-radius: 2.5mm; padding: 2mm 2.5mm 2mm 2mm; color: #0b5d1e;
                   width: 74mm; background: linear-gradient(135deg, rgba(63,174,42,.06), rgba(11,93,30,.02)); position: relative; }
    .pnw .estamp::before { content: ''; position: absolute; inset: .8mm; border: .2mm dashed rgba(11,93,30,.45); border-radius: 1.8mm; pointer-events: none; }
    .pnw .estamp .qr { position: relative; width: 23mm; height: 23mm; flex: none; background: #fff; }
    .pnw .estamp .qr svg { width: 100%; height: 100%; display: block; }
    .pnw .estamp .qr .lg { position: absolute; left: 50%; top: 50%; width: 27%; height: 27%; transform: translate(-50%, -50%); background: #fff; border-radius: 50%; padding: 4%; }
    .pnw .estamp .qr .lg img { width: 100%; height: 100%; object-fit: contain; display: block; }
    .pnw .estamp .t { font-size: 7pt; line-height: 1.3; min-width: 0; }
    .pnw .estamp .t b { display: block; font-size: 8.4pt; letter-spacing: .15mm; }
    .pnw .estamp .t .no { font: 700 8pt 'Courier New', monospace; color: #111; margin-top: .8mm; display: block; }
    .pnw .estamp .t .kd { font: 7pt 'Courier New', monospace; color: #333; display: block; }
    .pnw .estamp .t .ck { color: #333; display: block; margin-top: .6mm; }
    .pnw .void { position: absolute; left: 0; right: 0; top: 115mm; text-align: center; font: 900 48pt Arial; color: rgba(217,45,32,.2); transform: rotate(-22deg); pointer-events: none; }
    .pnw .stamp { display: inline-block; border: .5mm solid #05875f; color: #05875f; font-weight: 800; padding: .3mm 2mm; border-radius: 1.5mm; font-size: 8.5pt; }`;

  function itemBox(l) {
    const spec = specHtml(l.spesifikasi);
    const nama = l.nama || [l.deskripsi, l.warna, l.ukuran].filter(Boolean).join(', ');
    return `<div class="box"><div class="main">
        <div class="row3 nm"><span>Nama Produk</span><span>:</span><span>${e(String(nama).toUpperCase())}</span></div>
        ${spec ? `<div class="row3"><span>Spesifikasi</span><span>:</span><div>${spec}</div></div>` : ''}
        <div class="row3 q"><span>Qty</span><span>:</span><span>${qtyFmt(l.qty)} ${e(uom(l.satuan))}</span></div>
        <div class="row3 h"><span>Harga</span><span>:</span><span><span class="rp">Rp</span> ${rpHarga(l.harga)} / ${e(uom(l.satuan))}${l.ketHarga ? ` (${e(l.ketHarga)})` : ''}</span></div>
      </div>${l.gambar ? `<div class="pic"><img src="${e(l.gambar)}" alt=""></div>` : ''}</div>`;
  }

  function estamp(r) {
    const v = r.pnw, url = verifyUrl(v.kodeVerif);
    if (!url) return '';
    const qr = window.COA_CERT && window.qrcode ? window.COA_CERT.qrSvg(url, '#0b3d17') : '';
    const kode = String(v.kodeVerif).toUpperCase().slice(0, 12).replace(/(.{4})(?=.)/g, '$1-');
    return `<div class="estamp">
      ${qr ? `<div class="qr">${qr}${r.logo ? `<span class="lg"><img src="${e(r.logo)}" alt=""></span>` : ''}</div>` : ''}
      <div class="t"><b>DOKUMEN TERVERIFIKASI</b>Diterbitkan secara elektronik oleh ${e((r.perusahaan || {}).nama || 'kami')}
        <span class="no">${e(v.no)}</span><span class="kd">Kode: ${e(kode)}</span>
        <span class="ck">Scan QR untuk cek keaslian &amp; isi dokumen.</span></div></div>`;
  }

  function page(r) {
    const v = r.pnw, p = r.perusahaan || {}, t = r.ttd || {};
    const K = window.COA_PRINT;
    const css = CSS + (K && K.KOP_CSS || '');
    const ket = syaratList(v);
    return { css, html: `<div class="pnw">
      ${K ? K.kop(r) : ''}
      ${v.status === 'Batal' ? '<div class="void">DIBATALKAN</div>' : ''}
      <table class="hd">
        <tr><td class="k">Tanggal</td><td class="c">:</td><td>${e(longDate(v.tanggal))}</td></tr>
        <tr><td class="k">Nomor</td><td class="c">:</td><td>${e(v.no)}</td></tr>
        ${v.perihal ? `<tr><td class="k">Perihal</td><td class="c">:</td><td>${e(v.perihal)}</td></tr>` : ''}
        ${v.berlaku ? `<tr><td class="k">Berlaku s/d</td><td class="c">:</td><td>${e(longDate(v.berlaku))}</td></tr>` : ''}
        ${v.status === 'Disetujui' ? `<tr><td class="k">Status</td><td class="c">:</td><td><span class="stamp">DISETUJUI · PO ${e(v.noPO)}</span></td></tr>` : ''}
        <tr class="gap"><td colspan="3"></td></tr>
        <tr><td class="k">Kepada</td><td class="c">:</td><td><b>${e(v.pelanggan)}</b>${v.alamatTagih ? `<div class="alm">${e(v.alamatTagih)}</div>` : ''}</td></tr>
        ${v.up ? `<tr><td class="k">Attn</td><td class="c">:</td><td><b>${e(v.up)}</b></td></tr>` : ''}
      </table>
      <div class="open"><p>Dengan hormat,</p><p>${e(v.pembuka || DEF_PEMBUKA)}</p></div>
      ${v.items.map(itemBox).join('')}
      ${v.tampilTotal ? `<div class="tot-wrap"><div class="says">Terbilang: ${e(terbilang(v.total))}</div>
        <table class="tot">
          <tr><td>Sub Total</td><td style="width:34mm">Rp ${rp0(v.subtotal)}</td></tr>
          <tr><td>DPP Nilai Lain (${e(v.rasioDpp)})</td><td>Rp ${rp0(v.dppLain)}</td></tr>
          <tr><td>PPN ${e(v.tarifPpn)}%</td><td>Rp ${rp0(v.ppn)}</td></tr>
          <tr class="g"><td>Total</td><td>Rp ${rp0(v.total)}</td></tr>
        </table></div>` : ''}
      ${ket.length ? `<div class="ket"><b>Keterangan :</b><table>${ket.map((s, i) => `<tr><td class="n">${abc(i)}.</td><td>${e(s)}</td></tr>`).join('')}</table></div>` : ''}
      ${v.catatan ? `<div class="cat"><b>Catatan:</b> ${e(v.catatan)}</div>` : ''}
      <p class="close">${e(v.penutup || DEF_PENUTUP)}</p>
      <div class="foot">
        <div class="sign">${e(p.kota ? p.kota + ', ' : '')}${e(longDate(v.tanggal))}<br>${e(p.nama || '')}
          ${r.ttdImg ? `<img src="${e(r.ttdImg)}" alt="">` : '<div class="sp-ttd"></div>'}
          <div class="nm">${e(t.nama || '')}${t.telepon ? ' - ' + e(t.telepon) : ''}</div><div class="jb">${e(t.jabatan || '')}</div></div>
        ${estamp(r)}
      </div>
    </div>` };
  }

  /** Buka jendela cetak. w = jendela yang sudah dibuka saat ketukan (agar tidak diblokir browser HP). */
  async function print(r, w) {
    if (r.pnw && r.pnw.kodeVerif && window.COA_CERT) {
      try { await window.COA_CERT.loadQR(); } catch (x) { /* tanpa internet: dokumen tetap dicetak, QR dilewati */ }
    }
    const pg = page(r);
    window.COA_PRINT.open('Surat Penawaran ' + r.pnw.no, [pg.html], pg.css, { win: w });
  }

  window.COA_PNW = { page, print, terbilang, longDate, rp0, uom, parseSpec, verifyUrl };
})();
