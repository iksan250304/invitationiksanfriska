/* Admin undangan. Semua akses data lewat Store (js/store.js); file ini tidak menyentuh localStorage/Appwrite langsung. */
(() => {
const $ = s => document.querySelector(s);
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const merge = (a, b) => { for (const k in b) a[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? merge(a[k] || {}, b[k]) : b[k]; return a; };
const get = p => p.split('.').reduce((a, k) => a == null ? a : a[k], cfg);
const set = (p, v) => { const k = p.split('.'); let o = cfg; while (k.length > 1) o = o[k.shift()]; o[k[0]] = v; };
const toast = (m, ms = 2200) => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), ms); };
const download = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 500); };
const copy = async t => { try { await navigator.clipboard.writeText(t); } catch (_) { const x = document.createElement('textarea'); x.value = t; document.body.append(x); x.select(); document.execCommand('copy'); x.remove(); } toast('Disalin'); };
/* error tampil lengkap (pesan asli dari server) dan menetap di banner merah sampai berhasil menyimpan lagi */
const showErr = msg => { const b = $('#errbar'); b.textContent = msg; b.hidden = false; };
const clearErr = () => { $('#errbar').hidden = true; };
const fail = (e, m) => { console.error(e); const msg = (m ? m + ': ' : '') + ((e && e.message) || 'kesalahan tidak dikenal'); toast(msg, 7000); showErr(msg); };

/* ---------- state ---------- */
let cfg = clone(DEFAULT_CONFIG), tab = 'konten', dirty = false, links = [];
const cache = { rsvp: null, wishes: null };
const markDirty = () => { dirty = true; $('#savebar').hidden = false; };
const clearDirty = () => { dirty = false; $('#savebar').hidden = true; };
addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- skema field ---------- */
const GROUPS = [
  ['Mempelai', [['couple.monogram', 'Monogram (contoh W&O)'], ['couple.order', 'Urutan tampil', 'sel'], ['couple.brideNick', 'Nama panggilan wanita'], ['couple.brideFull', 'Nama lengkap wanita'], ['couple.brideParents', 'Orang tua wanita', 'ta'], ['couple.groomNick', 'Nama panggilan pria'], ['couple.groomFull', 'Nama lengkap pria'], ['couple.groomParents', 'Orang tua pria', 'ta']]],
  ['Ayat & kalimat penutup', [['verse.arabic', 'Ayat (Arab)', 'ta'], ['verse.translation', 'Terjemahan', 'ta'], ['verse.source', 'Sumber ayat'], ['closing.quote', 'Kalimat penutup', 'ta']]],
  ['Jadwal & lokasi', [['event.displayDate', 'Tanggal tampilan'], ['event.countdownISO', 'Target countdown', 'dt'], ['event.akadTitle', 'Judul akad'], ['event.akadTime', 'Jam akad'], ['event.resepsiTitle', 'Judul resepsi'], ['event.resepsiTime', 'Jam resepsi'], ['event.venueName', 'Nama venue'], ['event.venueAddress', 'Alamat lengkap', 'ta'], ['event.mapsUrl', 'Tautan Google Maps']]],
  ['Kisah kami', [['story.quote', 'Kutipan', 'ta'], ['story.paragraph1', 'Paragraf 1', 'ta'], ['story.paragraph2', 'Paragraf 2', 'ta'], ['story.badgeText', 'Teks badge']]],
  ['Media sosial', [['media.instagramUrl', 'Instagram'], ['media.tiktokUrl', 'TikTok']]]
];
const PHOTOS = [['couple.bridePhoto', 'Foto mempelai wanita', 'portrait'], ['couple.groomPhoto', 'Foto mempelai pria', 'portrait'], ['media.closingPhoto', 'Foto penutup', 'wide'], ['media.heroIllustration', 'Ilustrasi hero (kosong = bawaan)', 'wide']];

/* ---------- komponen ---------- */
const field = ([p, l, t]) => {
  const v = get(p) ?? '';
  if (t === 'ta') return `<label class="f full">${l}<textarea data-p="${p}" rows="3">${esc(v)}</textarea></label>`;
  if (t === 'sel') return `<label class="f">${l}<select data-p="${p}"><option value="bride"${v === 'bride' ? ' selected' : ''}>Wanita dulu</option><option value="groom"${v === 'groom' ? ' selected' : ''}>Pria dulu</option></select></label>`;
  return `<label class="f">${l}<input data-p="${p}" type="${t === 'dt' ? 'datetime-local' : 'text'}" value="${esc(v)}"></label>`;
};
const media = (target, label, v, kind = 'image', ratio = '') => {
  const up = String(v).startsWith('data:');
  const thumb = kind === 'image' ? (v ? `<img src="${esc(v)}" alt="" loading="lazy" decoding="async">` : '<span>Belum ada foto</span>') : '<span>♪</span>';
  return `<div class="media ${ratio}"><div class="thumb">${thumb}</div><div class="mfields">
    <label class="f">${label}<input ${target} value="${esc(up ? '' : v)}" placeholder="${up ? '(file terunggah)' : 'Tempel URL gambar'}" inputmode="url" autocapitalize="off" spellcheck="false"></label>
    ${kind === 'audio' && v && parseMusic(v).t === 'audio' ? `<audio controls src="${esc(v)}"></audio>` : ''}
    <div class="row"><label class="btn sm">Unggah<input type="file" hidden accept="${kind === 'image' ? 'image/*' : 'audio/*'}" data-kind="${kind}" ${target.replace('data-p', 'data-up').replace('data-g', 'data-gup')}></label>
    ${target.startsWith('data-p') ? `<button class="btn sm ghost" data-clear="${target.slice(8, -1)}">Kosongkan</button>` : ''}</div></div></div>`;
};
const musicInfo = v => {
  const m = parseMusic(v), note = t => `<p class="muted">${t}</p>`;
  if (!v) return note('Belum ada lagu.');
  if (m.t === 'youtube') return note('Terdeteksi: <b>YouTube</b>. Diputar tanpa tampilan video; tombol mute tersedia.');
  if (m.t === 'spotify') return note('Terdeteksi: <b>Spotify</b>. Pemutar Spotify tampil di bagian musik; tamu yang belum login Spotify hanya mendengar cuplikan 30 detik, dan tombol mute tidak tersedia.');
  return note('Terdeteksi: <b>file audio</b>.');
};
const giftCard = () => { const a = cfg.gift.accounts; return card(`Tanda kasih <span class="hint">(${a.length}/${MAX_ACCOUNTS} rekening)</span>`,
  `<p class="muted">Tambah sampai ${MAX_ACCOUNTS} rekening atau e-wallet. Rekening dengan nomor kosong tidak ditampilkan.</p>`
  + (a.map((x, i) => `<div class="acc-row"><div class="row" style="justify-content:space-between"><b>Rekening ${i + 1}</b><span class="row"><button class="btn sm" data-amv="${i}:-1" ${i ? '' : 'disabled'}>↑</button><button class="btn sm" data-amv="${i}:1" ${i < a.length - 1 ? '' : 'disabled'}>↓</button><button class="btn sm danger" data-adel="${i}">Hapus</button></span></div>
    <div class="grid"><label class="f">Bank / E-Wallet<input data-a="${i}.bankName" value="${esc(x.bankName)}"></label><label class="f">Nomor rekening<input data-a="${i}.accountNumber" value="${esc(x.accountNumber)}" inputmode="numeric"></label><label class="f full">Atas nama<input data-a="${i}.accountHolder" value="${esc(x.accountHolder)}"></label></div></div>`).join('') || '<p class="empty">Belum ada rekening.</p>')
  + `<button class="btn" id="aadd" ${a.length >= MAX_ACCOUNTS ? 'disabled' : ''}>+ Tambah rekening</button>`); };
const card = (title, body) => `<div class="card"><h2>${title}</h2>${body}</div>`;

/* ---------- panel ---------- */
const TABS = { konten: 'Konten', foto: 'Foto & Musik', tamu: 'Link Tamu', rsvp: 'RSVP', ucapan: 'Ucapan' };
const ICONS = {
  konten: '<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>',
  foto: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg>',
  tamu: '<svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/></svg>',
  rsvp: '<svg viewBox="0 0 24 24"><path d="M22 11.1V12a10 10 0 1 1-5.9-9.1"/><path d="m9 11 3 3L22 4"/></svg>',
  ucapan: '<svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>'
};
const panels = {
  konten: () => `<div class="banner"><div><small>Jangan lupa</small><b>Bagikan undangan ke para tamu</b></div><button class="btn light" data-tab="tamu" type="button">Buka Link Tamu</button></div>` + GROUPS.map(([t, f]) => card(t, `<div class="grid">${f.map(field).join('')}</div>`)).join('') + giftCard(),
  foto: () => card('Foto', `<div class="photos">${PHOTOS.map(([p, l, r]) => media(`data-p="${p}"`, l, get(p) || '', 'image', r)).join('')}</div>`)
    + card('Galeri', `${cfg.gallery.map((u, i) => `<div class="gitem">${media(`data-g="${i}"`, 'Foto ' + (i + 1), u, 'image', 'gal')}<div class="row gbtn"><button class="btn sm" data-gmv="${i}:-1" ${i ? '' : 'disabled'}>↑</button><button class="btn sm" data-gmv="${i}:1" ${i < cfg.gallery.length - 1 ? '' : 'disabled'}>↓</button><button class="btn sm danger" data-gdel="${i}">Hapus</button></div></div>`).join('') || '<p class="empty">Belum ada foto.</p>'}<button class="btn" id="gadd">+ Tambah foto</button>`)
    + card('Musik', `<p class="muted">Tempel tautan <b>YouTube</b> atau <b>Spotify</b>, atau unggah file MP3 (maks ${Math.round(Store.limits.audio / 1e6)} MB).</p>` + media('data-p="media.musicUrl"', 'Tautan atau file lagu', get('media.musicUrl') || '', 'audio', 'aud') + musicInfo(get('media.musicUrl'))),
  tamu: () => guestPanel(),
  rsvp: () => {
    if (!cache.rsvp) return card('RSVP', '<p class="empty">Memuat…</p>');
    const seen = new Set(), l = cache.rsvp.filter(x => { const k = x.name.toLowerCase(); return seen.has(k) ? false : seen.add(k); }), h = l.filter(x => x.status === 'hadir');
    return card('Ringkasan', `<div class="stats"><div class="stat"><i class="ic c1"><svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></i><div><small>Konfirmasi</small><b>${l.length}</b></div></div><div class="stat"><i class="ic c2"><svg viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></svg></i><div><small>Hadir</small><b>${h.length}</b></div></div><div class="stat"><i class="ic c3"><svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg></i><div><small>Total tamu</small><b>${h.reduce((a, x) => a + (+x.pax || 0), 0)}</b></div></div><div class="stat"><i class="ic c4"><svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg></i><div><small>Berhalangan</small><b>${l.length - h.length}</b></div></div></div>
      <div class="row"><button class="btn" id="csv">Ekspor CSV</button><button class="btn ghost" data-refresh="rsvp">Muat ulang</button></div>`)
      + card('Daftar', l.length ? `<div class="scroll"><table class="rt"><tr><th>Nama</th><th>Status</th><th>Tamu</th><th>Waktu</th><th></th></tr>${l.map(x => `<tr><td data-l="Nama">${esc(x.name)}</td><td data-l="Status">${esc(x.status)}</td><td data-l="Tamu">${x.pax}</td><td data-l="Waktu">${new Date(x.time).toLocaleString('id-ID')}</td><td><button class="btn sm danger" data-rd="${esc(x.id)}">Hapus</button></td></tr>`).join('')}</table></div>` : '<p class="empty">Belum ada data.</p>');
  },
  ucapan: () => !cache.wishes ? card('Ucapan', '<p class="empty">Memuat…</p>')
    : card('Ucapan & doa', `<div class="row"><button class="btn ghost" data-refresh="wishes">Muat ulang</button></div>` + (cache.wishes.map(x => `<div class="item"><span><b>${esc(x.name)}</b><br>${esc(x.msg)}<br><small>${new Date(x.time).toLocaleString('id-ID')}</small></span><button class="btn sm danger" data-wd="${esc(x.id)}">Hapus</button></div>`).join('') || '<p class="empty">Belum ada ucapan.</p>'))
};
const render = () => {
  $('#tabs').innerHTML = Object.entries(TABS).map(([k, v]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}"${k === tab ? ' aria-current="page"' : ''}>${ICONS[k]}<span>${v}</span></button>`).join('');
  $('#pageTitle').textContent = TABS[tab];
  $('#panel').innerHTML = panels[tab]();
};
const setMenu = o => { document.body.classList.toggle('menu-open', o); document.body.classList.toggle('nolock', o && innerWidth <= 900); $('#burger').setAttribute('aria-expanded', o); $('#burger').setAttribute('aria-label', o ? 'Tutup menu' : 'Buka menu'); $('#scrim').hidden = !o; };
$('#burger').onclick = () => setMenu(!document.body.classList.contains('menu-open'));
$('#closeMenu').onclick = $('#scrim').onclick = () => setMenu(false);
addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
addEventListener('resize', () => { if (innerWidth > 900) setMenu(false); });
const loadList = async (kind, force) => {
  if (cache[kind] && !force) return;
  cache[kind] = null; if (tab === (kind === 'rsvp' ? 'rsvp' : 'ucapan')) render();
  try { cache[kind] = await (kind === 'rsvp' ? Store.listRsvp() : Store.listWishes()); } catch (e) { cache[kind] = []; fail(e, 'Gagal memuat data'); }
  if (tab === (kind === 'rsvp' ? 'rsvp' : 'ucapan')) render();
};
const go = t => { tab = t; setMenu(false); render(); scrollTo(0, 0); if (t === 'rsvp') loadList('rsvp'); if (t === 'ucapan') loadList('wishes'); };

/* ---------- link tamu: impor Excel / CSV / PDF / teks, template WA yang bisa diubah ---------- */
const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (_) { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} }, del(k) { try { localStorage.removeItem(k); } catch (_) {} } };
let guests = []; try { guests = JSON.parse(LS.get('guest_list', '[]')) || []; } catch (_) { guests = []; }
/* tiap tamu punya pihak: 'bride' (wanita), 'groom' (pria), atau '' (daftar lama, belum ditentukan) */
guests = guests.map(g => ({ n: g.n, p: g.p || '', s: g.s === 'bride' || g.s === 'groom' ? g.s : '' }));
const SIDES = { bride: { label: 'Pihak wanita', cls: 'w', mark: 'W', param: 'wanita' }, groom: { label: 'Pihak pria', cls: 'p', mark: 'P', param: 'pria' }, none: { label: 'Belum ditentukan', cls: 'n', mark: '?', param: '' } };
let side = LS.get('guest_side', 'bride'); if (!SIDES[side]) side = 'bride';
const sideOf = g => g.s || 'none';
const saveGuests = () => LS.set('guest_list', JSON.stringify(guests));
const baseUrl = () => LS.get('guest_base', new URL('index.html', location.href).href);
const linkOf = g => `${baseUrl()}?to=${encodeURIComponent(g.n).replace(/%20/g, '+')}${g.s ? '&pihak=' + SIDES[g.s].param : ''}`;
const waNum = p => { let d = String(p || '').replace(/\D/g, ''); if (!d) return ''; if (d.startsWith('0')) d = '62' + d.slice(1); else if (d.startsWith('8')) d = '62' + d; return d; };
const textOf = (g, tpl) => {
  const c = cfg.couple, A = g.s || (c.order === 'groom' ? 'groom' : 'bride'), B = A === 'bride' ? 'groom' : 'bride';
  return String(tpl ?? cfg.invite.waTemplate).replaceAll('{nama}', g.n).replaceAll('{link}', linkOf(g)).replaceAll('{pasangan}', `${c[A + 'Nick']} & ${c[B + 'Nick']}`).replaceAll('{tanggal}', cfg.event.displayDate);
};
const waHref = g => `https://wa.me/${waNum(g.p)}?text=${encodeURIComponent(textOf(g))}`;
const sample = () => guests.find(g => sideOf(g) === side) || { n: 'Nama Tamu', p: '', s: side === 'none' ? '' : side };

const loadScript = (() => { const c = {}; return src => c[src] || (c[src] = new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete c[src]; no(new Error('Pustaka pembaca file gagal dimuat. Cek koneksi internet lalu coba lagi.')); }; document.head.append(s); })); })();
const XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
const PDF_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', PDF_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

const HEAD = /^(no\.?|nomor|nama|nama tamu|tamu|guest|name|daftar|daftar tamu|undangan|hp|no\.? ?hp|telp|telepon|phone|wa|whatsapp|kontak|keterangan|alamat|status|jumlah)$/i;
const JUNK = /daftar|list|undangan|pernikahan|resepsi|halaman|page\s*\d/i;
const PH = /(?:\+?62|0)8[\d\s().-]{7,14}\d/;
const NAMEH = /^(nama|name|nama tamu|tamu|guest)\b/i, PHONEH = /\b(hp|no\.? ?hp|telp|telepon|phone|wa|whatsapp|kontak)\b/i;
const cleanName = s => String(s ?? '').replace(/\s+/g, ' ').replace(/^\s*\d+\s*[.)\-:]\s+/, '').replace(/^[\-•*·]\s*/, '').trim();
const okName = s => s.length > 1 && s.length < 120 && /\p{L}/u.test(s) && !HEAD.test(s);

const fromRows = rows => {
  rows = rows.filter(r => Array.isArray(r) && r.some(c => String(c ?? '').trim()));
  if (!rows.length) return [];
  const hi = rows.slice(0, 10).findIndex(r => r.some(c => NAMEH.test(String(c ?? '').trim())));
  let nc = -1, pc = -1, start = 0;
  if (hi >= 0) { const h = rows[hi].map(c => String(c ?? '').trim()); nc = h.findIndex(c => NAMEH.test(c)); pc = h.findIndex(c => PHONEH.test(c)); start = hi + 1; }
  else {
    const w = Math.max(...rows.map(r => r.length)); let bs = 0;
    for (let c = 0; c < w; c++) {
      const sc = rows.filter(r => { const v = String(r[c] ?? '').trim(); return okName(cleanName(v)) && !PH.test(v) && !/^[\d\s+()-]+$/.test(v); }).length;
      if (sc > bs) { bs = sc; nc = c; }
      if (rows.filter(r => PH.test(String(r[c] ?? ''))).length > rows.length / 2) pc = c;
    }
  }
  if (nc < 0) return [];
  return rows.slice(start).map(r => ({ n: cleanName(r[nc]), p: pc >= 0 ? String(r[pc] ?? '').replace(/[^\d+]/g, '') : '' })).filter(g => okName(g.n));
};
const fromText = txt => String(txt).split(/\r?\n/).map(line => {
  const m = line.match(PH), p = m ? m[0].replace(/[^\d+]/g, '') : '';
  const seg = line.replace(PH, ' ').split(/[,;\t|]/).map(cleanName).find(s => okName(s) && !/^[\d\s+()-]+$/.test(s));
  return seg ? { n: seg, p } : null;
}).filter(Boolean);
const fromPdf = async file => {
  await loadScript(PDF_URL); pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER;
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise, out = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent(), lines = [];
    tc.items.forEach(it => { if (!it.str.trim()) return; const y = it.transform[5]; let L = lines.find(l => Math.abs(l.y - y) < 3); if (!L) lines.push(L = { y, it: [] }); L.it.push({ x: it.transform[4], w: it.width, s: it.str.trim() }); });
    lines.sort((a, b) => b.y - a.y).forEach(L => {
      L.it.sort((a, b) => a.x - b.x); const segs = []; let prev = null;
      L.it.forEach(t => { if (prev && t.x - (prev.x + prev.w) < 12) segs[segs.length - 1] += ' ' + t.s; else segs.push(t.s); prev = t; });
      const ph = segs.map(s => (s.match(PH) || [''])[0]).find(Boolean) || '';
      const nm = segs.map(s => cleanName(s.replace(PH, ' '))).find(s => okName(s) && !/^[\d\s+()-]+$/.test(s));
      if (nm && !(segs.length === 1 && JUNK.test(nm) && nm.split(' ').length >= 3)) out.push({ n: nm, p: ph.replace(/[^\d+]/g, '') });
    });
  }
  return out;
};
const readGuestFile = async f => {
  const ext = (f.name.split('.').pop() || '').toLowerCase();
  if (ext === 'pdf') return fromPdf(f);
  if (ext === 'txt') return fromText(await f.text());
  await loadScript(XLSX_URL);
  const wb = ext === 'csv' ? XLSX.read(await f.text(), { type: 'string' }) : XLSX.read(await f.arrayBuffer(), { type: 'array' });
  return wb.SheetNames.flatMap(n => fromRows(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: '' })));
};
const addGuests = list => {
  const seen = new Set(guests.map(g => g.n.toLowerCase())); let added = 0, skipped = 0;
  const s = side === 'none' ? 'bride' : side;
  list.forEach(g => { const k = g.n.toLowerCase(); if (seen.has(k)) { skipped++; return; } seen.add(k); guests.push({ n: g.n, p: g.p || '', s }); added++; });
  saveGuests(); return { added, skipped };
};
const report = ({ added, skipped }, src) => toast(added ? `${added} tamu ditambahkan ke ${SIDES[side === 'none' ? 'bride' : side].label.toLowerCase()} dari ${src}${skipped ? `, ${skipped} nama ganda dilewati` : ''}.` : skipped ? 'Semua nama sudah ada di daftar.' : 'Tidak ada nama terbaca.', 4200);
const importFile = async f => {
  toast('Membaca ' + f.name + '…', 8000);
  try {
    const list = await readGuestFile(f);
    if (!list.length) return toast(/\.pdf$/i.test(f.name) ? 'Tidak ada nama terbaca. PDF hasil scan/foto tidak bisa dibaca, pakai Excel/CSV.' : 'Tidak ada nama terbaca. Pastikan ada kolom "Nama".', 6000);
    report(addGuests(list), f.name); render();
  } catch (e) { fail(e, 'Gagal membaca file'); }
};
const guestRow = (g, i) => {
  const k = sideOf(g), other = g.s === 'bride' ? ['groom', 'Pindah ke pria'] : g.s === 'groom' ? ['bride', 'Pindah ke wanita'] : null;
  return `<div class="guest" data-gn="${esc(g.n.toLowerCase())}"><div class="gn"><span class="sidetag ${SIDES[k].cls}">${SIDES[k].label}</span><b>${esc(g.n)}${g.p ? `<span class="tag">${esc(g.p)}</span>` : ''}</b><small>${esc(linkOf(g))}</small></div>
  <div class="gact"><button class="btn sm" data-gcl="${i}">Salin Link</button><button class="btn sm" data-gct="${i}">Salin Teks</button><a class="btn sm wa" href="${esc(waHref(g))}" target="_blank" rel="noopener">Kirim WA</a>${other ? `<button class="btn sm ghost" data-gmove="${i}:${other[0]}">${other[1]}</button>` : `<button class="btn sm ghost" data-gmove="${i}:bride">Ke wanita</button><button class="btn sm ghost" data-gmove="${i}:groom">Ke pria</button>`}<button class="btn sm danger" data-gdel2="${i}" aria-label="Hapus ${esc(g.n)}">Hapus</button></div></div>`;
};
const sidePicker = () => {
  const cnt = k => guests.filter(g => sideOf(g) === k).length, keys = ['bride', 'groom'].concat(cnt('none') ? ['none'] : []);
  return `<div class="sides" role="group" aria-label="Pilih pihak tamu">${keys.map(k => `<button type="button" class="side-b ${SIDES[k].cls}" data-side="${k}" aria-pressed="${k === side}"><i>${SIDES[k].mark}</i><span><b>${SIDES[k].label}</b><small>${cnt(k)} tamu</small></span></button>`).join('')}</div>
  <p class="side-note">Tamu ${side === 'none' ? 'lama' : `<b>${SIDES[side].label.toLowerCase()}</b>`} mendapat link sendiri${side === 'none' ? '. Pindahkan ke salah satu pihak agar link-nya ikut pihak itu.' : `. Di undangan mereka, nama ${side === 'bride' ? 'mempelai wanita' : 'mempelai pria'} tampil lebih dulu.`}</p>`;
};
const guestPanel = () => {
  const shown = guests.map((g, i) => [g, i]).filter(([g]) => sideOf(g) === side), SL = SIDES[side].label;
  return card('Pihak tamu', sidePicker())
  + card(`Impor daftar tamu <span class="hint">(${SL.toLowerCase()})</span>`, `<p class="muted">Unggah file daftar tamu, tiap nama otomatis dapat link sendiri. Format: <b>Excel (.xlsx/.xls)</b>, <b>CSV</b>, <b>PDF</b> berisi teks, atau <b>TXT</b>. Kolom <b>Nama</b> dikenali otomatis; kolom <b>HP/WA</b> (opsional) dipakai untuk tombol Kirim WA langsung ke nomor tamu.</p>
    <label class="drop-zone" id="dz"><svg viewBox="0 0 24 24"><path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg><b>Pilih file atau seret ke sini</b><small>.xlsx · .xls · .csv · .pdf · .txt</small><input id="gfile" type="file" accept=".xlsx,.xls,.csv,.pdf,.txt" hidden></label>
    <label class="f" style="margin-top:16px">Atau ketik / tempel nama <span class="hint">(satu per baris, boleh diikuti nomor HP)</span><textarea id="gpaste" rows="4" placeholder="Bpk. Budi Santoso&#10;Ibu Siti, 0812xxxxxxx"></textarea></label>
    <button class="btn primary" id="gaddtxt" type="button">Tambah ke daftar</button>`)
  + card('Template pesan WhatsApp', `<p class="muted">Ubah teks sesuka Anda. Tekan tombol di bawah untuk menyisipkan data otomatis; tiap tamu mendapat pesan dengan namanya sendiri.</p>
    <div class="chips">${['{nama}', '{link}', '{pasangan}', '{tanggal}'].map(k => `<button class="chip-b" type="button" data-ins="${k}">${k}</button>`).join('')}</div>
    <textarea id="tpl" rows="8" aria-label="Template pesan WhatsApp">${esc(cfg.invite.waTemplate)}</textarea>
    <h3>Pratinjau <span class="hint">(${esc(sample().n)})</span></h3><div class="preview" id="tplPrev">${esc(textOf(sample()))}</div>
    <div class="row"><button class="btn primary" id="tplsave" type="button">Simpan template</button><button class="btn ghost" id="tplreset" type="button">Kembalikan bawaan</button></div>`)
  + card(`Daftar tamu ${SL.toLowerCase()} <span class="hint">(${shown.length})</span>`, `<label class="f">URL halaman undangan<input id="base" value="${esc(baseUrl())}" inputmode="url"></label>`
    + (shown.length ? `<div class="gtools"><input id="gq" type="search" placeholder="Cari nama tamu…" aria-label="Cari nama tamu"><button class="btn sm" id="gcsv" type="button">Ekspor CSV</button><button class="btn sm danger" id="gclear" type="button">Kosongkan</button></div>${shown.map(([g, i]) => guestRow(g, i)).join('')}` : `<p class="empty">Belum ada tamu di ${SL.toLowerCase()}. Unggah file atau tempel nama di atas.</p>`));
};
const insertAt = (el, txt) => { const s = el.selectionStart ?? el.value.length, e = el.selectionEnd ?? s; el.value = el.value.slice(0, s) + txt + el.value.slice(e); el.focus(); el.selectionStart = el.selectionEnd = s + txt.length; el.dispatchEvent(new Event('input', { bubbles: true })); };
const saveTpl = async () => {
  const b = $('#tplsave'); b.disabled = true;
  try { await Store.saveConfig(cfg); clearDirty(); clearErr(); LS.del('wa_tpl'); toast('Template tersimpan'); }
  catch (e) { LS.set('wa_tpl', cfg.invite.waTemplate); fail(e, 'Template belum tersimpan di server (tersimpan sementara di perangkat ini)'); }
  b.disabled = false;
};

/* ---------- aksi ---------- */
const upload = async (file, kind, apply) => {
  if (kind === 'audio' && file.size > Store.limits.audio) return toast(`Audio terlalu besar (maks ${Math.round(Store.limits.audio / 1e6)} MB).`);
  toast('Mengunggah…');
  try { apply(await Store.upload(file, kind)); markDirty(); render(); toast('Terunggah. Klik Simpan.'); } catch (e) { fail(e, 'Gagal mengunggah'); }
};
document.addEventListener('error', e => { const i = e.target; if (i.tagName === 'IMG' && i.closest('.thumb')) i.replaceWith(Object.assign(document.createElement('span'), { textContent: 'Gambar tidak bisa dimuat. Cek URL-nya.', className: 'bad' })); }, true);
document.addEventListener('input', e => {
  const t = e.target, p = t.dataset.p, g = t.dataset.g, ac = t.dataset.a;
  if (t.id === 'tpl') { cfg.invite.waTemplate = t.value; LS.set('wa_tpl', t.value); markDirty(); const pv = $('#tplPrev'); if (pv) pv.textContent = textOf(sample()); return; }
  if (t.id === 'base') { LS.set('guest_base', t.value.trim()); return; }
  if (t.id === 'gq') { const q = t.value.trim().toLowerCase(); document.querySelectorAll('.guest[data-gn]').forEach(r => { r.hidden = !!q && !r.dataset.gn.includes(q); }); return; }
  if (ac) { const [i, k] = ac.split('.'); cfg.gift.accounts[+i][k] = t.value; } else if (p) set(p, t.value); else if (g != null) cfg.gallery[+g] = t.value; else return;
  markDirty();
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'base') return render();
  const f = t.files && t.files[0]; if (!f) return;
  if (t.id === 'gfile') { importFile(f); t.value = ''; return; }
  if (t.dataset.up) upload(f, t.dataset.kind, u => set(t.dataset.up, u));
  else if (t.dataset.gup != null) upload(f, 'image', u => cfg.gallery[+t.dataset.gup] = u);
  t.value = '';
});
['dragover', 'dragleave', 'drop'].forEach(ev => document.addEventListener(ev, e => {
  const z = e.target.closest && e.target.closest('#dz'); if (!z) return; e.preventDefault();
  z.classList.toggle('over', ev === 'dragover');
  if (ev === 'drop' && e.dataTransfer.files[0]) importFile(e.dataTransfer.files[0]);
}));
document.addEventListener('click', async e => {
  const t = e.target.closest('button,a,label'); if (!t) return; const d = t.dataset;
  try {
    if (d.tab) go(d.tab);
    else if (d.clear) { set(d.clear, ''); markDirty(); render(); }
    else if (t.id === 'gadd') { cfg.gallery.push(''); markDirty(); render(); }
    else if (t.id === 'aadd') { if (cfg.gift.accounts.length < MAX_ACCOUNTS) { cfg.gift.accounts.push({ bankName: '', accountNumber: '', accountHolder: '' }); markDirty(); render(); } }
    else if (d.adel != null) { cfg.gift.accounts.splice(+d.adel, 1); markDirty(); render(); }
    else if (d.amv) { const [i, s] = d.amv.split(':').map(Number), a = cfg.gift.accounts; [a[i], a[i + s]] = [a[i + s], a[i]]; markDirty(); render(); }
    else if (d.gdel != null) { cfg.gallery.splice(+d.gdel, 1); markDirty(); render(); }
    else if (d.gmv) { const [i, s] = d.gmv.split(':').map(Number); [cfg.gallery[i], cfg.gallery[i + s]] = [cfg.gallery[i + s], cfg.gallery[i]]; markDirty(); render(); }
    else if (d.ins) insertAt($('#tpl'), d.ins);
    else if (t.id === 'tplsave') await saveTpl();
    else if (t.id === 'tplreset') { if (confirm('Kembalikan template ke teks bawaan?')) { cfg.invite.waTemplate = DEFAULT_CONFIG.invite.waTemplate; LS.set('wa_tpl', cfg.invite.waTemplate); markDirty(); render(); } }
    else if (t.id === 'gaddtxt') { const v = $('#gpaste').value; const r = addGuests(fromText(v)); report(r, 'teks'); if (r.added) render(); }
    else if (d.gcl != null) copy(linkOf(guests[+d.gcl]));
    else if (d.gct != null) copy(textOf(guests[+d.gct]));
    else if (d.side) { side = d.side; LS.set('guest_side', side); render(); }
    else if (d.gmove) { const [i, to] = d.gmove.split(':'); guests[+i].s = to; saveGuests(); side = to; LS.set('guest_side', side); render(); toast('Dipindah ke ' + SIDES[to].label.toLowerCase()); }
    else if (d.gdel2 != null) { guests.splice(+d.gdel2, 1); saveGuests(); render(); }
    else if (t.id === 'gclear') { if (confirm(`Hapus semua tamu di ${SIDES[side].label.toLowerCase()}?`)) { guests = guests.filter(g => sideOf(g) !== side); if (!guests.some(g => sideOf(g) === 'none') && side === 'none') side = 'bride'; saveGuests(); render(); } }
    else if (t.id === 'gcsv') {
      const q = v => { v = String(v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
      const rows = guests.filter(g => sideOf(g) === side);
      download(`link-tamu-${SIDES[side].param || 'lama'}.csv`, ['Nama,Pihak,No WA,Link,Teks WA', ...rows.map(g => [g.n, SIDES[sideOf(g)].label, g.p, linkOf(g), textOf(g)].map(q).join(','))].join('\n'), 'text/csv');
    }
    else if (d.refresh) loadList(d.refresh, true);
    else if (d.rd != null) { if (confirm('Hapus data RSVP ini?')) { await Store.deleteRsvp(d.rd); cache.rsvp = cache.rsvp.filter(x => String(x.id) !== d.rd); render(); } }
    else if (d.wd != null) { if (confirm('Hapus ucapan ini?')) { await Store.deleteWish(d.wd); cache.wishes = cache.wishes.filter(x => String(x.id) !== d.wd); render(); } }
    else if (t.id === 'csv') {
      const q = v => { v = String(v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
      download('rsvp.csv', ['Nama,Status,Tamu,Waktu', ...cache.rsvp.map(x => [x.name, x.status, x.pax, x.time].map(q).join(','))].join('\n'), 'text/csv');
    }
  } catch (err) { fail(err); }
});
$('#save').onclick = async () => {
  const b = $('#save'); b.disabled = true;
  try { await Store.saveConfig(cfg); clearDirty(); clearErr(); LS.del('wa_tpl'); toast('Tersimpan'); } catch (e) { fail(e, 'Gagal menyimpan'); }
  b.disabled = false;
};
$('#discard').onclick = async () => { { const sv = await Store.loadConfig(); cfg = normalizeGift(merge(clone(DEFAULT_CONFIG), sv), sv); } clearDirty(); render(); toast('Perubahan dibatalkan'); };

/* ---------- login & start ---------- */
const start = async () => {
  $('#login').hidden = true; $('#app').hidden = false; 
  try { { const sv = await Store.loadConfig(); cfg = normalizeGift(merge(clone(DEFAULT_CONFIG), sv), sv); } } catch (e) { fail(e, 'Konten tersimpan gagal dimuat, memakai default'); }
  { const lt = LS.get('wa_tpl', null); if (lt != null && lt !== cfg.invite.waTemplate) { cfg.invite.waTemplate = lt; markDirty(); } }
  go(tab);
};
const boot = async () => {
  $('#loginFields').innerHTML = Store.auth.fields.map(f => `<label class="f">${f.label}<input name="${f.name}" type="${f.type}" ${f.inputmode ? `inputmode="${f.inputmode}"` : ''} autocomplete="off" required></label>`).join('');
  if (!Store.ready()) { $('#loginInfo').textContent = (Store.hint || 'Backend belum dikonfigurasi. Cek js/config.js.'); $('#loginForm button').disabled = true; return; }
  $('#loginInfo').textContent = 'Masuk dengan akun admin.';
  if (await Store.auth.check()) start();
};
$('#loginForm').onsubmit = async e => {
  e.preventDefault(); const b = e.target.querySelector('button'); b.disabled = true; $('#err').textContent = '';
  try { await Store.auth.login(Object.fromEntries(new FormData(e.target))); start(); } catch (x) { $('#err').textContent = x.message; }
  b.disabled = false;
};
$('#logout').onclick = async () => { await Store.auth.logout(); location.reload(); };
boot();
})();