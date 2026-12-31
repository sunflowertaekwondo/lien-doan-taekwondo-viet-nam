// check.mjs (v2) - kiem tra website VTF truoc/sau khi deploy.
// Dung: node check.mjs [BASE_URL]   (mac dinh http://localhost:8700 ; vd https://sunflowertaekwondo.github.io/lien-doan-taekwondo-viet-nam)
// Can Chrome: dat CHROME_PATH neu khac duong dan mac dinh. EXPECT_SITE_URL: dia chi that (canonical/og phai bat dau bang no).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = (process.argv[2] || 'http://localhost:8700').replace(/\/$/, '');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME_PATH || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome');
const PAGES = ['/', '/gioi-thieu', '/quyen-han-nhiem-vu', '/co-cau-to-chuc', '/lich-thi-dau', '/dai-hoi-the-thao-toan-quoc-2026', '/khoa-hlv-2026', '/hoi-vien', '/dieu-le', '/van-ban', '/tin-tuc', '/lien-he', '/quyen-rieng-tu'];
const ORIGIN = new URL(BASE).origin, basePath = new URL(BASE).pathname.replace(/\/$/, '');
const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); };
const EXPECT = (process.env.EXPECT_SITE_URL || '').replace(/\/$/, '');

const b = await chromium.launch({ executablePath: CHROME, headless: true });
// Moi ngu canh: yeu cau toi may chu noi dung (Apps Script) tra ve "khong co chinh sua" -> kiem tra luon chay tren noi dung goc cua ban build, khong phu thuoc noi dung dang luu tren Google Sheet
const CMS_HOST = /^script\.google(usercontent)?\.com$/;
{
  const nc = b.newContext.bind(b);
  b.newContext = async (...a) => {
    const ctx = await nc(...a);
    await ctx.route(/^https:\/\/script\.google(usercontent)?\.com\//, r => r.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, rev: 0, fields: {}, lists: {} }) }));
    return ctx;
  };
}
const errors = [], bad = [], external = new Set(), structure = [], ldErrors = [];
const links = new Map();
// 320px = dien thoai nho / phong to 400% (WCAG 1.4.10)
for (const [vp, size] of [['desktop', { width: 1440, height: 900 }], ['tablet', { width: 820, height: 1180 }], ['ipad', { width: 768, height: 1024 }], ['mobile', { width: 390, height: 844 }], ['mobile-nho', { width: 320, height: 640 }]]) {
  const ctx = await b.newContext({ viewport: size, ...(/mobile/.test(vp) ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  await ctx.route(/kaspersky-labs|kis\.v2\.scr/, r => r.abort()); // phan mem diet virus tren may chen script vao trang HTTPS
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`${vp} ${page.url()} :: ${e.message}`));
  page.on('response', r => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  // yeu cau do phan mem diet virus tren may tu chen (khong phai do website goi) -> bo qua
  page.on('request', r => { const u = new URL(r.url()); if (/^https?:/.test(u.protocol) && u.origin !== ORIGIN && !/kaspersky-labs|kis\.v2\.scr/.test(u.host) && !CMS_HOST.test(u.host)) external.add(u.host); });
  const overflow = [];
  for (const p of PAGES) {
    const resp = await page.goto(BASE + p, { waitUntil: 'load', timeout: 60000 });
    if (!resp || resp.status() !== 200) bad.push(`${resp && resp.status()} ${p}`);
    await page.evaluate(() => document.fonts.ready);
    const r = await page.evaluate(() => {
      const hs = [...document.querySelectorAll('main h1, main h2, main h3, main h4')].filter(h => h.offsetParent !== null || h.closest('details')).map(h => +h.tagName[1]);
      let jump = null; for (let i = 1; i < hs.length; i++) if (hs[i] > hs[i - 1] + 1) { jump = `h${hs[i - 1]}→h${hs[i]}`; break; }
      return {
        // clientWidth (khong dung innerWidth: tren gia lap dien thoai, innerWidth gian theo noi dung nen khong bat duoc tran ngang)
        sw: document.documentElement.scrollWidth, iw: document.documentElement.clientWidth,
        font: getComputedStyle(document.querySelector('h1')).fontFamily,
        fontOk: document.fonts.check('700 20px "Be Vietnam Pro"', 'Đội tuyển Việt Nam Ữ Ặ ỹ'),
        lang: document.documentElement.lang, h1: document.querySelectorAll('h1').length, jump,
        imgNoAlt: [...document.querySelectorAll('img:not([alt])')].length,
        dupIds: (ids => ids.filter((x, i) => ids.indexOf(x) !== i))([...document.querySelectorAll('[id]')].map(e => e.id)),
        btnNoName: [...document.querySelectorAll('button')].filter(x => !(x.getAttribute('aria-label') || x.textContent.trim())).length,
        links: [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')),
        canonical: (document.querySelector('link[rel=canonical]') || {}).href || null,
        ogImage: (document.querySelector('meta[property="og:image"]') || {}).content || null,
        lds: [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => s.textContent),
      };
    });
    if (r.sw > r.iw) overflow.push(`${p} (${r.sw}>${r.iw})`);
    if (vp === 'desktop') {
      if (!r.fontOk || !/Be Vietnam Pro/.test(r.font) || r.lang !== 'vi') bad.push(`font/lang ${p}: ${r.font} ok=${r.fontOk} lang=${r.lang}`);
      if (r.h1 !== 1 || r.jump || r.imgNoAlt || r.btnNoName || r.dupIds.length) structure.push(`${p}: h1=${r.h1}${r.jump ? ' nhảy ' + r.jump : ''}${r.imgNoAlt ? ' ảnh thiếu alt=' + r.imgNoAlt : ''}${r.btnNoName ? ' nút không tên=' + r.btnNoName : ''}${r.dupIds.length ? ' trùng id=' + r.dupIds.join(',') : ''}`);
      if (!r.canonical || !/^https:\/\//.test(r.ogImage || '')) structure.push(`${p}: thiếu canonical/og:image tuyệt đối`);
      else if (EXPECT && !(r.canonical.startsWith(EXPECT + '/') && r.ogImage.startsWith(EXPECT + '/'))) structure.push(`${p}: canonical/og:image không thuộc ${EXPECT}`);
      for (const t of r.lds) { try { const j = JSON.parse(t); if (!j['@type']) ldErrors.push(`${p}: thiếu @type`); } catch (e) { ldErrors.push(`${p}: JSON-LD lỗi ${e.message}`); } }
      for (const h of r.links) if (!links.has(h)) links.set(h, p);
    }
  }
  check(`Không tràn ngang (${vp} ${size.width}px)`, overflow.length === 0, overflow.join(', '));
  await ctx.close();
}
check('Mọi trang trả 200, font Be Vietnam Pro đủ dấu tiếng Việt, lang=vi', bad.length === 0, bad.slice(0, 5).join(' | '));
check('Không gọi dịch vụ bên ngoài ngoài máy chủ nội dung của Liên đoàn (font tự host, không theo dõi)', external.size === 0, [...external].join(', '));
check('Mỗi trang đúng 1 h1, tiêu đề không nhảy cấp, ảnh có alt, nút có tên, không trùng id, có canonical + og:image', structure.length === 0, structure.slice(0, 4).join(' | '));
check('Dữ liệu có cấu trúc (JSON-LD) hợp lệ trên mọi trang', ldErrors.length === 0, ldErrors.slice(0, 3).join(' | '));

// lien ket noi bo + anchor + PDF
// kiem tra dung href nhu trinh duyet se goi: site o duong dan con thi moi lien ket phai mang duong dan con
const internal = [...links.keys()].filter(h => h.startsWith('/') && !h.startsWith('//'));
const broken = [];
for (const h of internal) {
  const [p, hash] = h.split('#');
  if (basePath && !(p === basePath || p.startsWith(basePath + '/'))) { broken.push(`thiếu ${basePath}: ${h}`); continue; }
  const res = await fetch(ORIGIN + (p || '/'), { signal: AbortSignal.timeout(60000) });
  if (res.status !== 200) { await res.body?.cancel(); broken.push(`${res.status} ${h}`); continue; }
  const ct = res.headers.get('content-type') || '';
  if (/\.pdf$/.test(p) && !/application\/pdf/.test(ct)) broken.push(`sai MIME ${h}`);
  if (hash && /html/.test(ct)) { if (!(await res.text()).includes(`id="${hash}"`)) broken.push(`thiếu #${hash} trên ${p}`); }
  else await res.body?.cancel();
}
check(`${internal.length} liên kết nội bộ (kể cả #anchor, PDF, RSS) đều hợp lệ`, broken.length === 0, broken.slice(0, 5).join(' | '));

// van ban quan ly the thao (data/van-ban-qlnn.json): moi muc co hang tren trang /van-ban, PDF phuc vu dung tung byte voi tep goc, khong trung
{
  const vb = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'van-ban-qlnn.json'), 'utf8')).vanBan, page = await (await fetch(BASE + '/van-ban')).text(), bad = [];
  for (const v of vb) {
    const r = await fetch(`${BASE}/docs/${v.pdf}`), buf = Buffer.from(await r.arrayBuffer()), src = fs.readFileSync(path.join(HERE, 'data', 'docs', v.pdf));
    if (r.status !== 200 || buf.subarray(0, 5).toString() !== '%PDF-' || !buf.equals(src)) bad.push(v.so);
    if (!page.includes(`/docs/${v.pdf}`)) bad.push('thiếu hàng ' + v.so);
  }
  check(`Văn bản quản lý thể thao: ${vb.length} văn bản có hàng trên trang /van-ban, PDF phục vụ đúng từng byte, số hiệu và tệp không trùng`, vb.length >= 1 && bad.length === 0 && new Set(vb.map(v => v.so)).size === vb.length && new Set(vb.map(v => v.pdf)).size === vb.length, bad.join(', '));
}

// tab Dieu le & Van ban: moi tep PDF co du 2 nut - Xem (mo tab moi) va Tai ve (thuoc tinh download)
{
  const bad = []; let n = 0;
  for (const p of ['/dieu-le', '/van-ban']) {
    const html = await (await fetch(BASE + p)).text(), by = new Map();
    for (const m of html.matchAll(/<a\s[^>]*href="(\/docs\/[^"]+\.pdf)"[^>]*>/g)) {
      const e = by.get(m[1]) || { xem: 0, dl: 0 };
      if (/\sdownload(\s|=|>)/.test(m[0])) e.dl++; else if (/target="_blank"/.test(m[0])) e.xem++;
      by.set(m[1], e);
    }
    for (const [f, e] of by) { n++; if (e.xem < 1 || e.dl < 1) bad.push(`${p} ${f}`); }
  }
  check(`Tab Điều lệ & Văn bản: ${n} tệp PDF đều có đủ nút Xem (mở tab mới) và Tải về (download)`, n >= 4 && bad.length === 0, bad.join(' | '));
}

// tep may doc: sitemap, robots, RSS, manifest, service worker, anh chia se
{
  const txt = async p => { const r = await fetch(BASE + p); return { s: r.status, t: await r.text(), ct: r.headers.get('content-type') || '' }; };
  const sm = await txt('/sitemap.xml'), rb = await txt('/robots.txt'), rss = await txt('/rss.xml'), mf = await txt('/manifest.webmanifest'), sw = await txt('/sw.js');
  const locs = [...sm.t.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  check('sitemap.xml liệt kê đủ trang, robots.txt trỏ sitemap', sm.s === 200 && PAGES.every(p => locs.some(l => l.endsWith(p === '/' ? '/' : p))) && /Sitemap: https?:\/\/.+sitemap\.xml/.test(rb.t), `${locs.length} URL`);
  check('RSS hợp lệ', rss.s === 200 && /<rss version="2.0"/.test(rss.t) && /<channel>[\s\S]*<\/channel>/.test(rss.t));
  let mfOk = false, icons = 0;
  try { const j = JSON.parse(mf.t); icons = j.icons.length; mfOk = j.name && j.icons.length >= 3; for (const ic of j.icons) { const r = await fetch(ORIGIN + ic.src); if (r.status !== 200) mfOk = false; } } catch {}
  const swOk = sw.s === 200 && /const VERSION = PREFIX \+ '[0-9a-f]{10}';/.test(sw.t) && !/__(VERSION|BASE|PRECACHE)__/.test(sw.t);
  check('Manifest ứng dụng (PWA) hợp lệ, icon tải được; service worker đã điền phiên bản', mfOk && swOk, `${icons} icon`);
  const og = await fetch(BASE + '/img/og-dieu-le.jpg');
  check('Ảnh chia sẻ mạng xã hội tải được', og.status === 200 && /image\/jpe?g/.test(og.headers.get('content-type') || ''));
}

// tuong tac: che do toi, tim kiem Dieu le, hoi dap, menu mobile
{
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/kaspersky-labs|kis\.v2\.scr/, r => r.abort());
  const page = await ctx.newPage();
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.click('.theme-toggle');
  const dark = await page.evaluate(() => ({ t: document.documentElement.dataset.theme, bg: getComputedStyle(document.body).backgroundColor }));
  await page.reload({ waitUntil: 'load' });
  const kept = await page.evaluate(() => document.documentElement.dataset.theme);
  check('Chuyển giao diện tối hoạt động và được ghi nhớ', dark.t === 'dark' && kept === 'dark', `${dark.bg}`);
  await page.goto(BASE + '/dieu-le?q=hoi%20phi', { waitUntil: 'load' }); await page.waitForTimeout(300);
  const s = await page.evaluate(() => ({ st: document.getElementById('dl-status').textContent, marks: [...new Set([...document.querySelectorAll('.charter-body mark')].map(m => m.textContent.toLowerCase()))], copy: document.querySelectorAll('.copy-link').length }));
  check('Tìm "hoi phi" (không dấu) trong Điều lệ khớp đúng cụm "hội phí"', /Tìm thấy \d+ điều/.test(s.st) && s.marks.length === 1 && s.marks[0] === 'hội phí', `${s.st} ${JSON.stringify(s.marks)}`);
  check('Có nút sao chép liên kết cho đủ 29 điều', s.copy === 29, String(s.copy));
  const faq = await (await fetch(BASE + '/hoi-vien')).text();
  const faqLd = [...faq.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1])).find(j => j['@type'] === 'FAQPage');
  check('Trang Hội viên có Hỏi đáp + FAQPage JSON-LD (8 câu)', faqLd && faqLd.mainEntity.length === 8);
  await ctx.close();
  const m = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const mp = await m.newPage();
  await mp.goto(BASE + '/', { waitUntil: 'load' });
  await mp.click('.nav-toggle'); await mp.waitForTimeout(400);
  const nav = await mp.evaluate(() => { const n = document.getElementById('site-nav').getBoundingClientRect(), all = document.querySelectorAll('#site-nav .nav-link'); return { h: Math.round(n.height), total: all.length, links: [...all].filter(a => { const x = a.getBoundingClientRect(); return x.height > 0 && x.bottom <= innerHeight; }).length }; });
  check(`Menu mobile mở toàn màn hình, hiện đủ ${nav.total} mục`, nav.h > 600 && nav.total >= 6 && nav.links === nav.total, JSON.stringify(nav));
  const trapped = [];
  // focus o trong header, hoac roi ra thanh trinh duyet (body) - khong duoc vao main/footer dang bi menu che
  for (let i = 0; i < 14; i++) { await mp.keyboard.press('Tab'); trapped.push(await mp.evaluate(() => !document.activeElement.closest('main, .site-footer, .to-top'))); }
  check('Menu mobile đang mở: phím Tab không lọt xuống nội dung bị che', trapped.every(Boolean), trapped.join(','));
  await m.close();
}

// lich thi dau tren web khop du lieu (data/lich-thi-dau.json): giai theo cong van + su kien khac, KHONG trung, bang 12 thang, bo loc theo nhom
{
  const LTD = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'lich-thi-dau.json'), 'utf8'));
  const L = LTD.lich.slice().sort((x, y) => y.nam - x.nam)[0], duKien = L.trangThai === 'Dự kiến';
  const NHOM = ['Giải quốc gia', 'Quốc tế tại Việt Nam', 'Hoạt động của Liên đoàn', 'Quốc tế ở nước ngoài'], CV_NHOM = { 'Quốc gia': NHOM[0], 'Quốc tế': NHOM[1] };
  const want = [
    ...L.giai.map(g => ({ id: `giai-${L.nam}-${g.tt}`, nhom: CV_NHOM[g.cap], ten: g.ten, thang: g.thang, st: duKien ? 'Dự kiến' : '', tags: [], src: [], rows: { [duKien ? 'Thời gian dự kiến' : 'Thời gian']: g.thoiGian, 'Địa điểm': g.diaDiem, ...(g.boSung ? { [g.boSung.nhan]: g.boSung.noiDung } : {}), ...(g.ghiChu ? { 'Ghi chú': g.ghiChu } : {}) } })),
    ...(L.khac || []).map(k => ({ id: `giai-${L.nam}-${k.id}`, nhom: k.nhom, ten: k.ten, thang: k.thang, st: k.trangThai, tags: k.noiDung || [], src: k.nguon.filter(s => s.url).map(s => s.url), rows: { 'Thời gian': k.thoiGian, 'Địa điểm': k.diaDiem || 'Đang cập nhật', ...(k.ghiChu ? { 'Ghi chú': k.ghiChu } : {}) } })),
  ];
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route(/kaspersky-labs|kis\.v2\.scr/, r => r.abort());
  const page = await ctx.newPage();
  await page.goto(BASE + '/lich-thi-dau', { waitUntil: 'load' });
  const sort = o => JSON.stringify(Object.entries(o).sort());
  const got = await page.$$eval(`#nam-${L.nam} .event`, els => els.map(e => ({
    id: e.id, nhom: e.dataset.cap, ten: e.querySelector('h4').textContent.trim(), month: e.closest('.tl-month').id,
    rows: Object.fromEntries([...e.querySelectorAll('dl > div')].filter(d => !d.querySelector('.ev-tags')).map(d => [d.querySelector('dt').textContent.trim(), d.querySelector('dd').textContent.trim()])),
    st: ((e.querySelector('.st') || {}).textContent || '').trim(), tags: [...e.querySelectorAll('.ev-tags li')].map(x => x.textContent.trim()),
    links: [...e.querySelectorAll('.ev-src a')].map(a => ({ href: a.href, ok: a.target === '_blank' && /noopener/.test(a.rel) })),
  })));
  const byId = new Map(got.map(g => [g.id, g])), bad = [];
  for (const w of want) {
    const g = byId.get(w.id);
    if (!g) { bad.push('thiếu ' + w.id); continue; }
    if (g.nhom !== w.nhom) bad.push(`${w.id}: nhóm "${g.nhom}"`);
    if (g.ten !== w.ten) bad.push(`${w.id}: tên`);
    if (sort(g.rows) !== sort(w.rows)) bad.push(`${w.id}: nội dung ${JSON.stringify(g.rows).slice(0, 80)}`);
    if (g.st !== w.st) bad.push(`${w.id}: trạng thái "${g.st}"`);
    if (JSON.stringify(g.tags) !== JSON.stringify(w.tags)) bad.push(`${w.id}: nội dung thi`);
    if (JSON.stringify(g.links.map(x => x.href)) !== JSON.stringify(w.src) || !g.links.every(x => x.ok)) bad.push(`${w.id}: nguồn`);
    if (g.month !== `thang-${L.nam}-${w.thang.slice(5)}`) bad.push(`${w.id}: tháng`);
  }
  check(`Lịch ${L.nam} trên web khớp dữ liệu: ${want.length} sự kiện (${L.giai.length} theo công văn + ${(L.khac || []).length} khác), từng trường, trạng thái, nguồn, tháng`, bad.length === 0 && got.length === want.length, bad.slice(0, 2).join(' / ') || `${got.length} thẻ`);
  // khong trung: id, ten; giai CJ Vietnam Open (cong van + lich WT) chi mot the
  const cj = await page.$$eval(`#nam-${L.nam} .event`, els => els.filter(e => /CJ Vietnam Open|Việt Nam mở rộng/i.test(e.textContent)).length);
  const allIds = await page.$$eval('[id]', els => els.map(e => e.id));
  check(`Lịch ${L.nam} không trùng sự kiện (id, tên, giải CJ Vietnam Open chỉ một thẻ) và không trùng id trên trang`, new Set(got.map(g => g.ten.toLowerCase())).size === got.length && new Set(got.map(g => g.id)).size === got.length && new Set(allIds).size === allIds.length && (L.nam !== 2027 || cj === 1), `${got.length} thẻ, CJ=${cj}, id trang ${allIds.length}`);
  // bang tong quan: so lieu theo nhom + 12 thang (cham mau, lien ket toi thang)
  const ov = await page.evaluate(nam => ({
    stats: [...document.querySelectorAll(`#nam-${nam} .ln-stats li`)].map(li => [li.querySelector('span').textContent.trim(), Number(li.querySelector('b').textContent)]),
    strip: [...document.querySelectorAll(`#nam-${nam} .ln-months .ln-m`)].map(li => ({ m: li.dataset.m, empty: li.classList.contains('is-empty'), dots: li.querySelectorAll('.ln-dot').length, href: li.querySelector('a') && li.querySelector('a').getAttribute('href') })),
    heads: [...document.querySelectorAll(`#nam-${nam} .tl-month`)].map(m => [m.id, Number(m.querySelector('.tl-n').textContent.match(/\d+/)[0]), m.querySelectorAll('.event').length]),
  }), L.nam);
  const statOk = ov.stats.length === 5 && ov.stats[0][1] === want.length && NHOM.every((n, i) => ov.stats[i + 1][0] === n && ov.stats[i + 1][1] === want.filter(w => w.nhom === n).length);
  const stripOk = ov.strip.length === 12 && ov.strip.every(s => { const n = want.filter(w => w.thang === s.m).length; return s.dots === n && s.empty === (n === 0) && (n === 0 ? !s.href : ov.heads.some(h => '#' + h[0] === s.href)); }) && ov.heads.every(h => h[1] === h[2]);
  check(`Bảng tổng quan ${L.nam}: số liệu theo 4 nhóm khớp dữ liệu, 12 tháng có chấm màu và liên kết đúng tháng`, statOk && stripOk, JSON.stringify({ stats: ov.stats.map(s => s[1]), dots: ov.strip.map(s => s.dots) }));
  // bo loc: moi nhom ra dung so su kien, thang het su kien bi lam mo, "Tat ca" tra lai du
  const nMonths = new Set(want.map(w => w.thang)).size, filt = [];
  for (const n of NHOM) {
    await page.click(`#nam-${L.nam} .seg button[data-cap="${n}"]`);
    filt.push(await page.evaluate(([nam, n]) => { const sec = document.getElementById('nam-' + nam), shown = [...sec.querySelectorAll('.event')].filter(e => !e.hidden); return { n: shown.length, all: shown.every(e => e.dataset.cap === n), off: sec.querySelectorAll('.ln-m.is-off').length, status: sec.querySelector('.cal-status').textContent }; }, [L.nam, n]));
  }
  await page.click(`#nam-${L.nam} .seg button[data-cap=""]`);
  const all = await page.evaluate(nam => { const sec = document.getElementById('nam-' + nam); return { shown: [...sec.querySelectorAll('.event')].filter(e => !e.hidden).length, off: sec.querySelectorAll('.ln-m.is-off').length }; }, L.nam);
  const filtOk = NHOM.every((n, i) => { const w = want.filter(x => x.nhom === n); return filt[i].n === w.length && filt[i].all && filt[i].status.includes(`Đang hiện ${w.length} `) && filt[i].off === nMonths - new Set(w.map(x => x.thang)).size; }) && all.shown === want.length && all.off === 0;
  check(`Bộ lọc lịch ${L.nam} theo 4 nhóm ra đúng số sự kiện (${filt.map(f => f.n).join('/')}), tháng hết sự kiện được làm mờ, "Tất cả" trả lại đủ ${all.shown}`, filtOk, JSON.stringify({ filt: filt.map(f => [f.n, f.off]), all }));
  const local = await page.evaluate(ids => ids.map(([id, schema]) => { const e = document.getElementById(id); return !!e && !!e.querySelector(`a[href="${schema}"][target="_blank"]`); }), (LTD.giaiKhac || []).map(g => [`giai-${g.batDau.slice(0, 4)}-${g.id}`, g.schema]));
  check(`Lịch giải địa phương: ${local.length} giải có nút link schema đúng`, local.every(Boolean), JSON.stringify(local));
  // danh sach trong tai giai dia phuong: lien ket #...-trong-tai mo bang, the giai chiem ca hang, du nguoi dung thu tu
  const withTT = (LTD.giaiKhac || []).filter(g => g.trongTai?.danhSach?.length);
  const p2 = await ctx.newPage();
  const ttOk = [];
  for (const g of withTT) {
    const id = `giai-${g.batDau.slice(0, 4)}-${g.id}-trong-tai`;
    await p2.goto(BASE + '/lich-thi-dau#' + id, { waitUntil: 'load' });
    const r = await p2.evaluate(id => {
      const d = document.getElementById(id), ev = d && d.closest('.event');
      return d && { open: d.open, wide: ev.getBoundingClientRect().width === ev.parentElement.getBoundingClientRect().width, rows: [...d.querySelectorAll('tbody tr')].map(tr => [...tr.cells].map(c => c.textContent.trim()).join(' | ')) };
    }, id);
    const rows = g.trongTai.danhSach.map(t => [t.tt, t.ten + t.ghiChu, t.donVi].join(' | '));
    ttOk.push(!!r && r.open && r.wide && JSON.stringify(r.rows) === JSON.stringify(rows));
  }
  check(`Danh sách trọng tài giải địa phương đủ và đúng (${withTT.map(g => g.trongTai.danhSach.length).join(', ')} người), liên kết # mở bảng`, ttOk.every(Boolean), JSON.stringify(ttOk));
  await ctx.close();
}

// trang Dai hoi The thao toan quoc X: du lieu khop data/dai-hoi-x-2026.json, SportsEvent, moc thoi gian
{
  const DH = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'dai-hoi-x-2026.json'), 'utf8'));
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route(/kaspersky-labs|kis\.v2\.scr/, r => r.abort());
  const page = await ctx.newPage();
  await page.goto(BASE + '/dai-hoi-the-thao-toan-quoc-2026', { waitUntil: 'load' });
  const r = await page.evaluate(() => ({
    ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent)).find(j => j['@type'] === 'SportsEvent'),
    weights: document.querySelectorAll('#noi-dung-thi-dau .chips.wc li').length,
    teams: document.querySelectorAll('#noi-dung-thi-dau .docs-table tbody tr').length,
    days: [...document.querySelectorAll('.prog-day')].map(d => d.querySelectorAll('.prog-items li').length),
    ext: [...document.querySelectorAll('a[href^="https://docs.google.com/"]')].every(a => a.target === '_blank' && /noopener/.test(a.rel)),
    marked: document.querySelectorAll('.ms-list li.is-past, .ms-list li.is-next').length,
    btc: document.querySelectorAll('#ban-to-chuc-trong-tai table.roster:not(#tt-list) tbody tr').length,
    portal: [...document.querySelectorAll('a[href^="https://congthongtindaihoi.indivisys.vn/"]')].filter(a => a.target === '_blank' && /noopener/.test(a.rel)).map(a => a.href),
    btt: [...document.querySelectorAll('#tt-list tbody tr')].map(tr => tr.cells[1].textContent.trim()),
    hc: { tab: Boolean(document.querySelector('nav.tabs a[href="#trao-huy-chuong"]')), nhom: document.querySelectorAll('#trao-huy-chuong .grid.g2 .card').length, buoc: document.querySelectorAll('#trao-huy-chuong ol.numlist li').length,
      img: [...document.querySelectorAll('#trao-huy-chuong figure img')].filter(i => i.alt.length > 40 && i.getAttribute('width') && i.getAttribute('height') && /^\/img\/.+\.webp$/.test(i.getAttribute('src'))).map(i => i.getAttribute('src')),
      pdf: [...document.querySelectorAll('#trao-huy-chuong a[href$=".pdf"], #tai-lieu a[href$=".pdf"]')].map(x => x.getAttribute('href')) },
    order: { tabs: [...document.querySelectorAll('nav.tabs a')].map(x => x.getAttribute('href').slice(1)), secs: [...document.querySelectorAll('main section[id]')].map(x => x.id), flow: [...document.querySelectorAll('#tong-quan ol.dh-flow a[href^="#"], #chuong-trinh a[href^="#"]')].map(x => x.getAttribute('href').slice(1)) },
    kd: { tab: Boolean(document.querySelector('nav.tabs a[href="#khan-dai"]')), legend: document.querySelectorAll('#khan-dai .kd-legend li').length,
      figs: [...document.querySelectorAll('#khan-dai figure img')].filter(i => i.alt.length > 40 && i.getAttribute('width') && i.getAttribute('height') && /^\/img\/.+\.webp$/.test(i.getAttribute('src'))).map(i => i.getAttribute('src')) },
    text: document.querySelector('main').innerText,
  }));
  const kdImgs = await Promise.all(r.kd.figs.map(async u => (await page.request.get(BASE + u)).ok()));
  const hcFiles = await Promise.all([...r.hc.img, DH.nguon.huyChuong.pdf].map(async u => (await page.request.get(BASE + u)).ok()));
  const want = [DH.checkIn.gio, DH.schema.hanChotChu, DH.sanTap.lienHe.dienThoai, ...DH.lienHeBtc.map(c => c.dienThoai), ...DH.quyen, ...DH.theThuc.slice(1),
    ...DH.huyChuong.buoc1.nhom.flatMap(g => [g.ten, ...g.y]), ...DH.huyChuong.buoc2.cacBuoc, ...DH.huyChuong.luuY, DH.huyChuong.buoc1.hoanTat.ghiChu,
    ...DH.khanDai.kinhGui, DH.khanDai.moDau, ...DH.khanDai.phanKhu.flatMap(k => [k.khan, k.danhCho]), DH.khanDai.loiVao.noiDung, ...DH.khanDai.dungKhuVuc.map(([k, v]) => `${k}: ${v}`), DH.khanDai.camOn];
  const missing = want.filter(w => !r.text.includes(w));
  const ok = r.ld && r.ld.startDate === DH.batDau && r.ld.endDate === DH.ketThuc && r.weights === 16 && r.teams === DH.doiKhangDongDoi.length
    && r.days.join(',') === DH.chuongTrinh.map(d => d.muc.length).join(',') && r.ext && r.marked > 0 && missing.length === 0
    && r.btc === DH.banToChuc.thanhVien.length && r.btt.join('|') === DH.banTrongTai.thanhVien.map(t => t.ten).join('|')
    && [DH.congThongTin.url, ...DH.congThongTin.trang.map(t => t[1])].every(u => r.portal.includes(u)) // Cong thong tin Dai hoi
    && r.kd.tab && r.kd.legend === DH.khanDai.phanKhu.length && r.kd.figs.length === DH.khanDai.hinh.length && kdImgs.every(Boolean)
    && r.order.tabs.length >= 12 && r.order.tabs.join('|') === r.order.secs.filter(i => r.order.tabs.includes(i)).join('|') && r.order.flow.length >= 8 && r.order.flow.every(i => r.order.secs.includes(i)) // thu tu tab = thu tu muc; lien ket lo trinh tro dung muc
    && r.hc.tab && r.hc.nhom === DH.huyChuong.buoc1.nhom.length + 1 && r.hc.buoc === DH.huyChuong.buoc2.cacBuoc.length && r.hc.img.length === 1 && r.hc.pdf.filter(h => h === DH.nguon.huyChuong.pdf).length >= 2 && hcFiles.every(Boolean); // phan khu khan dai: chu giai, 2 so do tai duoc
  check('Trang Đại hội Thể thao toàn quốc X: khớp dữ liệu Điều lệ, Sổ tay, QĐ Ban Tổ chức + Ban Trọng tài; SportsEvent, mốc thời gian; phân khu khán đài và 2 sơ đồ; hướng dẫn trao huy chương; thứ tự mục theo lộ trình', ok, missing.length ? 'thiếu: ' + missing.slice(0, 3).join(' / ') : `${r.weights} hạng cân, ${r.teams} đồng đội, ${r.days.length} ngày, BTC ${r.btc}, trọng tài ${r.btt.length}`);
  await ctx.close();
}

// muc Phong chong doping tren trang Dai hoi X: khop data/doping-dai-hoi-x.json (So tay cua Tieu ban Kiem tra Doping)
{
  const DP = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'doping-dai-hoi-x.json'), 'utf8'));
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route(/kaspersky-labs|kis\.v2\.scr/, r => r.abort());
  const page = await ctx.newPage();
  await page.goto(BASE + '/dai-hoi-the-thao-toan-quoc-2026', { waitUntil: 'load' });
  const r = await page.evaluate(() => {
    const S = '#phong-chong-doping', q = s => [...document.querySelectorAll(S + ' ' + s)];
    const ids = new Set([...document.querySelectorAll('[id]')].map(e => e.id));
    return {
      tab: Boolean(document.querySelector('nav.tabs a.hot[href="#phong-chong-doping"]')),
      callout: Boolean(document.querySelector('#tong-quan a.dp-callout[href="#phong-chong-doping"]')),
      motto: (q('.dp-motto')[0]?.textContent || '').replace(/\s+/g, ' ').trim(),
      keys: q('.dp-key').length, nav: q('.dp-nav a').map(a => a.getAttribute('href').slice(1)), ids: [...ids],
      nuoc: q('#dp-nuoc-tieu .dp-steps > li').length, mau: q('#dp-mau .dp-steps > li').length, sub: q('details.dp-sub').length, tieuban: q('table.roster tbody tr').length,
      img: q('figure img, .dp-cover img').filter(i => i.alt.length > 40 && i.getAttribute('width') && i.getAttribute('height') && /^\/img\/.+\.webp$/.test(i.getAttribute('src'))).map(i => i.getAttribute('src')),
      pdf: [...document.querySelectorAll(S + ' a[href^="/docs/"]')].map(a => a.getAttribute('href')),
      ext: q('a[href^="https://"]').filter(a => !(a.target === '_blank' && /noopener/.test(a.rel))).length,
      links: q('a.dp-link').map(a => a.href),
      mail: q('a[href^="mailto:"]').map(a => a.getAttribute('href')),
      text: (document.querySelector(S)?.textContent || '').replace(/\s+/g, ' '),
      overflow: document.documentElement.scrollWidth > innerWidth,
    };
  });
  const files = await Promise.all([DP.nguon.pdf, ...r.img].map(async u => (await page.request.get(BASE + u)).ok()));
  const norm = t => t.replace(/\s+/g, ' ');
  const want = [...DP.dieuCanNho.map(c => c.noiDung), ...DP.phamVi.map(x => x[1]), ...DP.tue.yeuCau, ...DP.tue.loiKhuyen.slice(0, 4), DP.tue.luuYBtc,
    ...DP.thongBao.the.flatMap(c => c.y), ...DP.layMau.nuocTieu.buoc.flatMap(b => [b.ten, ...b.y]), ...DP.layMau.mau.buoc.flatMap(b => [b.ten, ...b.y]), ...DP.layMau.mau.thongSo.map(x => x[1]),
    ...DP.quyen.quyen, ...DP.quyen.nghiaVu, ...DP.quyen.trachNhiemThuoc, ...DP.quyen.tranh, DP.quyen.khauHieuCuoi, ...DP.quyen.khuyenCao.y,
    ...DP.danhMuc.luuY, ...DP.danhMuc.nhom.flatMap(n => n.muc.flatMap(m => [m.ten, ...m.doan.flatMap(d => d.p ? [d.p] : d.ul.filter(x => typeof x === 'string'))])),
    ...DP.hauQua.the.map(c => c.moTa), ...DP.hauQua.quanLy.doan, ...DP.tieuBan.thanhVien.flatMap(t => [t[1], t[2]]), ...DP.tieuBan.thongDiep.doan,
    ...DP.chuVietTat.map(x => x[1]), ...DP.khaiNiem.map(x => x[1])].map(norm);
  const missing = want.filter(w => !r.text.includes(w));
  const nMuc = DP.danhMuc.nhom.reduce((n, g) => n + g.muc.length, 0);
  const ok = r.tab && r.callout && r.motto.toLowerCase() === 'play true' && r.keys === DP.dieuCanNho.length && r.nav.every(i => r.ids.includes(i)) && r.nav.length >= 8
    && r.nuoc === DP.layMau.nuocTieu.buoc.length && r.mau === DP.layMau.mau.buoc.length && r.sub === nMuc && r.tieuban === DP.tieuBan.thanhVien.length
    && r.img.length === 4 && r.pdf.length >= 3 && r.pdf.every(h => h === DP.nguon.pdf) && files.every(Boolean) && r.ext === 0
    && DP.lienKet.every(l => r.links.includes(l.url)) && r.mail.includes('mailto:' + DP.tue.lienHe.hoiDongEmail) && r.mail.includes('mailto:' + DP.tue.lienHe.email)
    && missing.length === 0 && !r.overflow;
  check('Mục Phòng chống doping (Sổ tay): khớp dữ liệu từng chữ, 4 điều cần nhớ, hạn TUE, 6 + 7 bước lấy mẫu, danh mục cấm, hậu quả, Tiểu ban; hình có mô tả, PDF + 4 liên kết chính thức mở tab mới', ok,
    missing.length ? 'thiếu: ' + missing.slice(0, 3).join(' / ') : JSON.stringify({ tab: r.tab, callout: r.callout, keys: r.keys, nuoc: r.nuoc, mau: r.mau, sub: r.sub, img: r.img.length, pdf: r.pdf.length, ext: r.ext, ov: r.overflow }));
  await ctx.close();
}

// muc Ky cuong, ky luat thi dau (Cong van 263/CMKT): khop data/dai-hoi-x-2026.json, co tep PDF
{
  const DH = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'dai-hoi-x-2026.json'), 'utf8'));
  const KC = DH.kyCuong, CV = DH.nguon.congVan263;
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route(/kaspersky-labs|kis\.v2\.scr/, r => r.abort());
  const page = await ctx.newPage();
  await page.goto(BASE + '/dai-hoi-the-thao-toan-quoc-2026', { waitUntil: 'load' });
  const r = await page.evaluate(() => {
    const S = '#ky-cuong-thi-dau';
    return {
      tab: Boolean(document.querySelector('nav.tabs a[href="#ky-cuong-thi-dau"]')), cards: document.querySelectorAll(S + ' .kc-card').length, warn: document.querySelectorAll(S + ' .kc-warn').length,
      pdf: [...document.querySelectorAll('a[href^="/docs/"][href*="cv263"]')].map(a => a.getAttribute('href')), links: [...document.querySelectorAll('main a[href="#ky-cuong-thi-dau"]')].length,
      text: (document.querySelector(S)?.textContent || '').replace(/\s+/g, ' '),
    };
  });
  const pdfOk = (await page.request.get(BASE + CV.pdf)).ok();
  const norm = t => t.replace(/\s+/g, ' ');
  const want = [CV.so, CV.ngay, CV.trichYeu, KC.kinhGui, KC.moDau, KC.ketThuc, KC.nguoiKy.ten, KC.nguoiKy.chucVu, ...KC.noiNhan, ...KC.muc.flatMap(m => [m.ten, ...m.y])].map(norm);
  const missing = want.filter(w => !r.text.includes(w));
  const ok = r.tab && r.cards === KC.muc.length && r.warn === KC.muc.filter(m => m.nhan === 'canh-bao').length && r.pdf.length >= 3 && r.pdf.every(h => h === CV.pdf) && pdfOk && r.links >= 4 && missing.length === 0;
  check('Mục Kỷ cương, kỷ luật thi đấu (Công văn 263/CMKT): khớp dữ liệu từng chữ, 4 nội dung, tệp PDF tải được, liên kết từ Tổng quan và Quy định', ok,
    missing.length ? 'thiếu: ' + missing.slice(0, 3).join(' / ') : JSON.stringify({ tab: r.tab, cards: r.cards, warn: r.warn, pdf: r.pdf.length, links: r.links, pdfOk }));
  await ctx.close();
}

// muc Huong dan loi vao nha thi dau: khop data/dai-hoi-x-2026.json, 3 tuyen, 3 anh ban do, video tai duoc va tua duoc (Range), lien ket tu Khan dai, Chuong trinh va lo trinh
{
  const DH = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'dai-hoi-x-2026.json'), 'utf8'));
  const LV = DH.loiVaoNhaThiDau;
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route(/kaspersky-labs|kis\.v2\.scr/, r => r.abort());
  const page = await ctx.newPage();
  await page.goto(BASE + '/dai-hoi-the-thao-toan-quoc-2026', { waitUntil: 'load' });
  const r = await page.evaluate(() => {
    const S = '#loi-vao-nha-thi-dau';
    const v = document.querySelector(S + ' video');
    return {
      tab: Boolean(document.querySelector('nav.tabs a[href="#loi-vao-nha-thi-dau"]')),
      routes: [...document.querySelectorAll(S + ' article.lv-route')].map(a => a.id),
      imgs: [...document.querySelectorAll(S + ' .lv-fig img')].map(i => ({ src: i.getAttribute('src'), altLen: i.alt.length, w: i.getAttribute('width'), h: i.getAttribute('height') })),
      video: v ? { src: v.querySelector('source')?.getAttribute('src'), poster: v.getAttribute('poster'), controls: v.controls, label: v.getAttribute('aria-label') } : null,
      links: [...document.querySelectorAll('main a[href="#loi-vao-nha-thi-dau"]')].length,
      kdPointer: Boolean(document.querySelector('#khan-dai a.kd-more[href="#loi-vao-nha-thi-dau"]')),
      text: (document.querySelector(S)?.textContent || '').replace(/\s+/g, ' '),
    };
  });
  const imgOk = await Promise.all(r.imgs.map(async i => (await page.request.get(BASE + i.src)).ok()));
  const posterOk = r.video ? (await page.request.get(BASE + r.video.poster)).ok() : false;
  // video: tep that, dung kieu video/mp4, tra ve 206 khi xin mot doan (de tren dien thoai tua duoc)
  const rg = r.video ? await page.request.get(BASE + r.video.src, { headers: { Range: 'bytes=0-1023' } }) : null;
  const rgBody = rg ? await rg.body() : Buffer.alloc(0);
  const videoOk = Boolean(rg) && rg.status() === 206 && /video\/mp4/.test(rg.headers()['content-type'] || '') && rgBody.length === 1024 && rgBody.subarray(4, 8).toString() === 'ftyp';
  const norm = t => t.replace(/\s+/g, ' ');
  const want = [LV.gioiThieu, LV.video.chuThich, ...LV.tuyen.flatMap(t => [t.ten, t.nhom, t.nhanMau, t.nhanBanDo, ...t.buoc])].map(norm);
  const missing = want.filter(w => !r.text.includes(w));
  const ok = r.tab && r.routes.join(',') === LV.tuyen.map(t => 'loi-vao-' + t.so).join(',') && r.imgs.length === LV.tuyen.length
    && r.imgs.every((i, k) => i.altLen > 60 && i.w === String(LV.tuyen[k].hinh.w) && i.h === String(LV.tuyen[k].hinh.h) && i.src === `/img/${LV.tuyen[k].hinh.file}.webp`) && imgOk.every(Boolean)
    && r.video && r.video.controls && r.video.src === `/video/${LV.video.file}.mp4` && r.video.poster === `/img/${LV.video.bia}.webp` && posterOk && videoOk
    && r.links >= 3 && r.kdPointer && missing.length === 0;
  check('Mục Hướng dẫn lối vào nhà thi đấu: khớp dữ liệu từng chữ, 3 tuyến (đỏ, xanh, vàng) kèm bản đồ, video tải và tua được (Range), liên kết từ Khán đài, Chương trình và lộ trình', ok,
    missing.length ? 'thiếu: ' + missing.slice(0, 3).join(' / ') : JSON.stringify({ tab: r.tab, routes: r.routes.length, imgs: r.imgs.length, imgOk, posterOk, videoOk, links: r.links, kdPointer: r.kdPointer }));
  await ctx.close();
}

// trang Khoa dao tao, boi duong HLV toan quoc 2026: khop data/khoa-hlv-2026.json tung chu, 3 su kien, 4 lien ket tkdvn1996.net dung dich (mo tab moi), 5 lop, 2 bang phi, 2 buoc dang ky + dem nguoc, 7 ngay lich (khong ghi thu), bo Ong/Ba, ten mien phu khoahlv.tkdai.vn chuyen huong trong vercel.json
{
  const K = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'khoa-hlv-2026.json'), 'utf8'));
  const VJ = JSON.parse(fs.readFileSync(path.join(HERE, 'vercel.json'), 'utf8'));
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route(/kaspersky-labs|kis\.v2\.scr/, r => r.abort());
  const page = await ctx.newPage();
  await page.goto(BASE + '/khoa-hlv-2026', { waitUntil: 'load' });
  const r = await page.evaluate(() => {
    const flat = e => (e ? e.textContent : '').replace(/\s+/g, ' ').trim();
    const tabs = [...document.querySelectorAll('nav.tabs a')].map(x => x.getAttribute('href').slice(1));
    const secs = [...document.querySelectorAll('main section[id]')].map(x => x.id);
    return {
      h1: flat(document.querySelector('h1')),
      tabsOk: tabs.length === 9 && secs.filter(s => tabs.includes(s)).join(',') === tabs.join(','),
      events: document.querySelectorAll('.kh-ev').length,
      ext: [...document.querySelectorAll('main a[href^="https://tkdvn1996.net/"]')].map(a => ({ href: a.getAttribute('href'), blank: a.target === '_blank', rel: a.rel })),
      lops: [...document.querySelectorAll('.kh-lop')].map(x => x.id),
      fees: [...document.querySelectorAll('.kh-fee tbody tr')].length,
      counts: [...document.querySelectorAll('.kh-count')].map(x => ({ han: x.dataset.han, t: x.textContent.trim(), hidden: x.hidden })),
      days: [...document.querySelectorAll('.kh-day')].map(x => x.id),
      photos: [...document.querySelectorAll('main .kh-photo img, main .kh-gal-i img')].map(i => ({ src: i.getAttribute('src'), altLen: i.alt.length, w: i.getAttribute('width'), h: i.getAttribute('height') })),
      dayHeads: [...document.querySelectorAll('.kh-day-h')].map(flat).join(' | '),
      emblem: (() => { const i = document.querySelector('.kh-hero .kh-emblem img'); return i ? { src: i.getAttribute('src'), altLen: i.alt.length } : null; })(),
      text: flat(document.querySelector('main')),
    };
  });
  // bieu trung ky niem 30 nam (tu tep PDF goc 'logo 30Y.pdf' cua nguoi quan tri) o phan dau trang
  // quy trinh 6 buoc dang ky (ban huong dan 11/12/2026): du 6 the buoc, so do buoc tro dung the, link cong hoi vien
  const dkOk = await page.evaluate(() => document.querySelectorAll('#dang-ky article.kh-dk').length === 6 && [...document.querySelectorAll('.kh-flow a')].map(a => a.getAttribute('href')).join() === '#dk-b1,#dk-b2,#dk-b3,#dk-b4,#dk-b5,#dk-b6' && Boolean(document.querySelector('#dk-b3 a[href="https://tkdvn1996.net/thi"][target="_blank"]')) && Boolean(document.querySelector('#dk-b2 a[href="https://vtf-kiemtra-thongtin.vercel.app/"][target="_blank"]')) && Boolean(document.querySelector('#dk-b5 a[href="https://forms.gle/fUS6dpxPe9nxNFDk8"][target="_blank"]')) && Boolean(document.querySelector('#dk-b6 a[href="https://forms.gle/8VEgxaMakB1PDroS8"][target="_blank"]')) && Boolean(document.querySelector('#dk-b6 a[href="tel:0974538532"]')) && Boolean(document.querySelector('#dk-b6 .kh-count[data-han="2026-12-18T12:00:00+07:00"]')) && !document.querySelector('#dang-ky a[href*="\u0111k27"]'));
  const emblemOk = Boolean(r.emblem) && r.emblem.src === '/img/vtf-30-nam-bieu-trung.webp' && r.emblem.altLen > 30 && (await page.request.get(BASE + r.emblem.src)).ok();
  const norm = t => String(t).replace(/\s+/g, ' ').trim();
  const nd = x => typeof x === 'string' ? [x] : [x.t, ...x.y];
  const want = [K.tieuDe, K.tieuDePhu, K.kyNiem, K.thoiGian, K.diaDiem.ten, K.diaDiem.diaChi, ...K.doiTuong, ...K.dieuKienChung,
    ...K.lop.flatMap(l => [l.ten, l.duocCap, l.noiDung, ...l.the.flat()]), K.kinhPhi.lienDoan, K.kinhPhi.diaPhuong,
    ...[K.kinhPhi.khoaHoc, K.kinhPhi.thiDang].flatMap(t => [t.tieuDe, ...t.cot, ...t.dong.flat()]), ...K.noiDung.lyThuyet, ...K.noiDung.thucHanh,
    ...K.giangVien.moi, ...K.giangVien.lienDoan, K.dangKy.buoc[0].hanChu, K.dangKy.mangTheo, K.huongDanDangKy.moTa, K.huongDanDangKy.ketThuc, K.huongDanDangKy.nhacNho, K.huongDanDangKy.hoTro.soChu, K.huongDanDangKy.hoTro.ten,
    ...K.huongDanDangKy.buoc.flatMap(b => [b.ngan, b.tomTat, b.nhom, b.ten, b.hanChu, ...(b.y || []), ...(b.noiDung || []), ...(b.luuY && b.luuYTieuDe ? b.luuY.flat() : []), b.luuYTieuDe, ...(b.viSao ? [b.viSao.tieuDe, ...b.viSao.noiDung] : []), b.hinh && b.hinh.chuThich, ...(b.con || []).flat(), b.conTieuDe, b.sauTieuDe, ...(b.sau || []).flat(), b.traCuu, b.hoSoTieuDe, ...(b.hoSo || []).flat(), b.link && b.link.nhan, b.link && b.link.ghiChu, b.lienHe && b.lienHe.nhan, b.lienHe && b.lienHe.soChu, b.lienHe && b.lienHe.ten, typeof b.luuY === "string" ? b.luuY : "", b.noiNhan, b.anhTieuDe, b.mauAnh]),
    K.dangKy.hotline.so, K.dangKy.hotline.ten, ...K.lich.flatMap(d => [d.nhom, ...d.dong.flatMap(x => [...x.gio, ...x.noiDung.flatMap(nd), ...x.nguoi])]),
    ...K.vanBan.trichYeu, ...K.vanBan.canCu, K.vanBan.moDau, ...K.vanBan.ketLuan, K.vanBan.nguoiKy, ...K.vanBan.noiNhan,
    ...K.suKien.flatMap(s => [s.ten, s.moc]), K.thiDang.tieuDe, K.thiDang.thoiGian, K.thiDang.diaDiem, K.thiDang.luuY, ...K.thiDang.ky.map(k => k.ten), ...Object.values(K.lienKet).flatMap(l => [l.nhan, l.ghiChu || ''])].filter(Boolean).map(norm);
  const missing = want.filter(w => !r.text.includes(w));
  const urls = [...Object.values(K.lienKet).map(l => l.url), ...K.thiDang.ky.flatMap(k => [k.ds, k.dangKy])];
  const extOk = urls.every(u => r.ext.some(a => a.href === u)) && r.ext.every(a => urls.includes(a.href) && a.blank && /noopener/.test(a.rel))
    && urls.every(u => /^https:\/\/tkdvn1996\.net\/(dangky\/khoahoc|khoahoc\?id=1[01]|thi|kythidang\?ma=2026_QGIA-[456]|dangky\/thidang\?ma=2026_QGIA-[456])$/.test(u));
  const honor = /(^|[\s(,;])(Ông|Bà|Cô|Thầy) [A-ZĐÂÊÔƠƯ]/.test(r.text);
  // thu trong tuan tinh tu ngay (van ban goc ghi thu theo lich nam 2025: 19/12/2026 la Thu Bay, khong phai Thu 6)
  const THU = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  const thuOf = iso => THU[new Date(iso + 'T00:00:00Z').getUTCDay()];
  const heads = r.dayHeads.split(' | ');
  const weekdayOk = thuOf('2026-12-19') === 'Thứ Bảy' && heads.length === K.lich.length
    && K.lich.every((d, i) => heads[i].startsWith(`${d.ngay.slice(8, 10)}/${d.ngay.slice(5, 7)} ${thuOf(d.ngay)} `));
  const countOk = r.counts.length >= 3 && r.counts.every(c => !c.hidden && /^(Còn \d+ ngày|Hạn chót: (ngày mai|hôm nay)|Đã hết hạn)$/.test(c.t));
  // khoahlv.tkdai.vn la du an Vercel rieng (KHOA_HLV_SITE=1); vercel.json KHONG duoc chuyen huong ten mien nay sang tkdai.vn
  const redirOk = !JSON.stringify(VJ).includes(K.tenMien);
  const HA = K.hinhAnh, photoWant = [HA.tieuBieu, ...HA.thuVien];
  const photosMatch = r.photos.length === photoWant.length && photoWant.every((h, i) => r.photos[i].src === `/img/${h.file}.webp` && r.photos[i].altLen > 60 && r.photos[i].w === String(h.w) && r.photos[i].h === String(h.h));
  const photosOk = photosMatch && (await Promise.all(r.photos.map(async p => (await page.request.get(BASE + p.src)).ok()))).every(Boolean);
  for (const t of [HA.tieuDe, HA.moTa.replace(/\s*\(bấm vào hình để xem cỡ lớn\)\.?$/, ''), HA.tieuBieu.chuThich, ...HA.thuVien.map(h => h.chuThich)]) if (!r.text.includes(t)) missing.push(t);
  // lien ket toi trang khoa HLV tu trang chu va Lich thi dau (chi khi khoa hoc chua ket thuc theo gio Viet Nam)
  const homeHtml = await (await page.request.get(BASE + '/')).text(), lichHtml = await (await page.request.get(BASE + '/lich-thi-dau')).text();
  const vnToday = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);
  const khHref = /href="[^"]*\/khoa-hlv-2026"/;
  const khLinksOk = vnToday > K.ketThuc || (khHref.test(homeHtml) && khHref.test(lichHtml));
  const thiOk = await page.evaluate(() => document.querySelectorAll('#thi-thang-dang ~ .kh-thi .kh-thi-k').length === 3 && Boolean(document.querySelector('.kh-ev a[href="#thi-thang-dang"]')));
  const ok = thiOk && dkOk && emblemOk && khLinksOk && photosOk && r.h1 === K.tieuDe && r.tabsOk && r.events === K.suKien.length && extOk && r.lops.join(',') === K.lop.map(l => 'lop-' + l.id).join(',')
    && r.fees === K.kinhPhi.khoaHoc.dong.length + K.kinhPhi.thiDang.dong.length && countOk && r.days.length === K.lich.length && weekdayOk && !honor && redirOk && missing.length === 0;
  check('Trang Khóa HLV toàn quốc 2026: khớp dữ liệu từng chữ, 3 sự kiện, 4 liên kết tkdvn1996.net đúng đích, 5 lớp, 2 bảng phí, đếm ngược hạn chót, 7 ngày lịch đúng thứ theo lịch 2026, không có Ông/Bà, ảnh khóa trước, có liên kết từ trang chủ và Lịch thi đấu, khoahlv.tkdai.vn không bị chuyển hướng về tkdai.vn', ok,
    missing.length ? 'thiếu: ' + missing.slice(0, 3).join(' / ') : JSON.stringify({ dkOk, emblemOk, khLinksOk, photosOk, photos: r.photos.length, h1: r.h1 === K.tieuDe, tabsOk: r.tabsOk, events: r.events, extOk, lops: r.lops.length, fees: r.fees, countOk, counts: r.counts.map(c => c.t), days: r.days.length, weekdayOk, honor, redirOk }));
  await ctx.close();
}

// muc Le Khai mac Dai hoi 21/11/2026: khop data/dai-hoi-x-2026.json tung chu, lich trinh 3 moc, 3 khu cho ngoi (so ghe va tong), 2 so do + 2 ap phich tai duoc, chu giai ban do, lien ket quy dinh (Drive), tab giua San tap va Check-in, dem nguoc, the nhac o Tong quan, lien ket tu Chuong trinh, Khan dai va lo trinh
{
  const DH = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'dai-hoi-x-2026.json'), 'utf8'));
  const LK = DH.leKhaiMac, SDK = LK.soDoSuKien, SSK = LK.soDoSanKhau, QD = LK.quyDinh, AP = LK.apPhich;
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route(/kaspersky-labs|kis\.v2\.scr/, r => r.abort());
  const page = await ctx.newPage();
  await page.goto(BASE + '/dai-hoi-the-thao-toan-quoc-2026', { waitUntil: 'load' });
  const r = await page.evaluate(() => {
    const S = '#le-khai-mac';
    const tabs = [...document.querySelectorAll('nav.tabs a')].map(x => x.getAttribute('href').slice(1));
    const secs = [...document.querySelectorAll('main section[id]')].map(x => x.id);
    const flat = li => li.textContent.replace(/\s+/g, ' ').trim();
    const km = document.querySelector(S + ' .km-count-t');
    const reg = document.querySelector(S + ' .km-reg a');
    return {
      tabs: [tabs.indexOf('san-tap'), tabs.indexOf('le-khai-mac'), tabs.indexOf('check-in')],
      secs: [secs.indexOf('san-tap'), secs.indexOf('le-khai-mac'), secs.indexOf('check-in')],
      zones: [...document.querySelectorAll(S + ' .km-zones li')].map(li => ({ cls: ([...li.classList].find(c => /^km-(do|luc|xanh)$/.test(c)) || '').slice(3), text: flat(li) })),
      bars: [...document.querySelectorAll(S + ' .km-bar rect')].map(x => Number(x.getAttribute('width'))),
      tl: [...document.querySelectorAll(S + ' .km-tl li')].map(flat),
      imgs: [...document.querySelectorAll(S + ' img')].map(i => ({ src: i.getAttribute('src'), altLen: i.alt.length, w: i.getAttribute('width'), h: i.getAttribute('height') })),
      legend: [...document.querySelectorAll(S + ' .km-lg li')].map(flat),
      chips: [...document.querySelectorAll(S + ' .km-chips li')].map(flat),
      reg: reg ? { href: reg.getAttribute('href'), blank: reg.target === '_blank', rel: reg.rel } : null,
      count: km ? km.textContent.trim() : '',
      callout: Boolean(document.querySelector('#tong-quan a.km-callout[href="#le-khai-mac"]')),
      links: ['#chuong-trinh', '#khan-dai', '#tong-quan .dh-flow'].map(p => Boolean(document.querySelector(p + ' a[href="#le-khai-mac"]'))),
      text: flat(document.querySelector(S) || document.body),
    };
  });
  const imgOk = (await Promise.all(r.imgs.map(async i => (await page.request.get(BASE + i.src)).ok()))).every(Boolean);
  const norm = t => t.replace(/\s+/g, ' ');
  const tong = LK.choNgoi.khu.reduce((s, k) => s + k.ghe, 0);
  const so = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const want = [LK.tieuDe, ...LK.gioiThieu, LK.chuongTrinh.tieuDe, ...LK.chuongTrinh.buoc.flatMap(x => [x.gio, x.ten, x.ghiChu]), LK.choNgoi.tieuDe, LK.choNgoi.moTa,
    ...LK.choNgoi.khu.flatMap(k => [k.ten, so(k.ghe), k.noiDung]), `${so(tong)} ghế`, SDK.tieuDe, SDK.hinh.chuThich, SDK.chuGiaiTieuDe, ...SDK.chuGiai.flatMap(g => [g.nhom, ...g.muc.map(m => m.ten)]),
    SSK.tieuDe, SSK.moTa, SSK.hinh.chuThich, ...SSK.khu.map(k => k.ten), LK.luuY.tieuDe, ...LK.luuY.muc, QD.tieuDe, QD.moTa, QD.nhan, AP.tieuDe, ...AP.hinh.map(h => h.chuThich), LK.ketThuc,
    LK.diaDiemTen, LK.diaChi].filter(Boolean).map(norm);
  const missing = want.filter(w => !r.text.includes(w));
  const imgsWant = [SDK.hinh, SSK.hinh, ...AP.hinh];
  const imgsMatch = r.imgs.length === imgsWant.length && imgsWant.every((h, i) => r.imgs[i].src === `/img/${h.file}.webp` && r.imgs[i].altLen > 60 && r.imgs[i].w === String(h.w) && r.imgs[i].h === String(h.h));
  const zonesOk = r.zones.length === 3 && r.zones.map(z => z.cls).join(',') === LK.choNgoi.khu.map(k => k.mau).join(',') && r.zones.every((z, i) => z.text.includes(so(LK.choNgoi.khu[i].ghe)) && z.text.includes(LK.choNgoi.khu[i].ten))
    && r.bars.join(',') === LK.choNgoi.khu.map(k => k.ghe).join(',');
  const adjacent = r.tabs[0] >= 0 && r.tabs[1] === r.tabs[0] + 1 && r.tabs[2] === r.tabs[1] + 1 && r.secs[1] === r.secs[0] + 1 && r.secs[2] === r.secs[1] + 1;
  const regOk = r.reg && r.reg.href === QD.url && /^https:\/\/drive\.google\.com\/drive\/folders\//.test(QD.url) && r.reg.blank && /noopener/.test(r.reg.rel);
  const tlOk = r.tl.length === LK.chuongTrinh.buoc.length && r.tl.every((t, i) => t.includes(LK.chuongTrinh.buoc[i].gio) && t.includes(LK.chuongTrinh.buoc[i].ten));
  const legendN = SDK.chuGiai.reduce((s, g) => s + g.muc.length, 0);
  const ok = adjacent && zonesOk && tlOk && imgsMatch && imgOk && regOk && r.legend.length === legendN && r.chips.length === SSK.khu.length
    && /^(Còn \d+ ngày|Ngày mai|Hôm nay|Đang diễn ra|Đã diễn ra)$/.test(r.count) && r.links.every(Boolean) && r.callout && missing.length === 0;
  check('Mục Lễ Khai mạc: khớp dữ liệu từng chữ, lịch trình 3 mốc, 3 khu chỗ ngồi (số ghế, tổng), 2 sơ đồ + 2 áp phích, chú giải bản đồ, liên kết quy định khán giả, tab giữa Sân tập và Check-in, đếm ngược, thẻ nhắc ở Tổng quan, liên kết từ Chương trình, Khán đài và lộ trình', ok,
    missing.length ? 'thiếu: ' + missing.slice(0, 3).join(' / ') : JSON.stringify({ adjacent, zonesOk, tlOk, imgsMatch, imgOk, regOk, legend: r.legend.length, chips: r.chips.length, count: r.count, links: r.links, callout: r.callout }));
  await ctx.close();
}

// muc Diem danh HLV & VDV qua ung dung: khop data/dai-hoi-x-2026.json tung chu, 3 buoc dang nhap (do, xanh, ngoc), 2 lien ket tai ung dung dung dich, hinh huong dan, tab ngay truoc Loi vao, lien ket tu Loi vao, Chuong trinh va lo trinh
{
  const DH = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'dai-hoi-x-2026.json'), 'utf8'));
  const DD = DH.diemDanhUngDung;
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route(/kaspersky-labs|kis\.v2\.scr/, r => r.abort());
  const page = await ctx.newPage();
  await page.goto(BASE + '/dai-hoi-the-thao-toan-quoc-2026', { waitUntil: 'load' });
  const r = await page.evaluate(() => {
    const S = '#diem-danh-ung-dung';
    const tabs = [...document.querySelectorAll('nav.tabs a')].map(x => x.getAttribute('href').slice(1));
    const secs = [...document.querySelectorAll('main section[id]')].map(x => x.id);
    const steps = [...document.querySelectorAll(S + ' article.dv-step')];
    const img = document.querySelector(S + ' .dd-fig img');
    return {
      tabBeforeLv: tabs[tabs.indexOf('diem-danh-ung-dung') + 1] === 'loi-vao-nha-thi-dau' && secs[secs.indexOf('diem-danh-ung-dung') + 1] === 'loi-vao-nha-thi-dau',
      steps: steps.map(a => a.id),
      colors: steps.map(a => ([...a.classList].find(c => /^lv-(ngoc|xanh|do|vang)$/.test(c)) || '').slice(3)),
      stores: [...document.querySelectorAll(S + ' .dd-btns a')].map(a => ({ href: a.getAttribute('href'), blank: a.target === '_blank', rel: a.rel })),
      img: img ? { src: img.getAttribute('src'), altLen: img.alt.length, w: img.getAttribute('width'), h: img.getAttribute('height') } : null,
      links: [...document.querySelectorAll('main a[href="#diem-danh-ung-dung"]')].length,
      lvPointer: Boolean(document.querySelector('#loi-vao-luu-y a[href="#diem-danh-ung-dung"]')),
      text: (document.querySelector(S)?.textContent || '').replace(/\s+/g, ' '),
    };
  });
  const imgOk = r.img ? (await page.request.get(BASE + r.img.src)).ok() : false;
  const norm = t => t.replace(/\s+/g, ' ');
  const want = [...DD.phoiHop.noiDung, DD.phoiHop.tieuDe, DD.dangNhap.tieuDe, DD.diemDanh.tieuDe, ...DD.diemDanh.noiDung, DD.hinh.chuThich,
    ...DD.dangNhap.buoc.flatMap(t => [t.ten, ...t.noiDung, ...(t.taiKhoan || []).map(([k, v]) => k + ': ' + v), t.luuY || '', t.ghiChu || ''])].filter(Boolean).map(norm);
  const missing = want.filter(w => !r.text.includes(w));
  const ids = DD.dangNhap.buoc.map(t => 'diem-danh-' + t.so);
  const storeOk = r.stores.length === 2 && r.stores[0].href === DD.ungDung.ios.url && r.stores[1].href === DD.ungDung.android.url && r.stores.every(s => s.blank && /noopener/.test(s.rel))
    && /^https:\/\/apps\.apple\.com\//.test(DD.ungDung.ios.url) && /^https:\/\/play\.google\.com\/store\/apps\/details\?id=/.test(DD.ungDung.android.url);
  const ok = r.tabBeforeLv && r.steps.join(',') === ids.join(',') && r.colors.join(',') === DD.dangNhap.buoc.map(t => t.mau).join(',') && storeOk
    && r.img && r.img.src === `/img/${DD.hinh.file}.webp` && r.img.altLen > 60 && r.img.w === String(DD.hinh.w) && r.img.h === String(DD.hinh.h) && imgOk
    && r.links >= 3 && r.lvPointer && missing.length === 0;
  check('Mục Điểm danh HLV & VĐV qua ứng dụng: khớp dữ liệu từng chữ, 3 bước đăng nhập (đỏ, xanh, ngọc), 2 liên kết tải ứng dụng (App Store, CH Play), hình hướng dẫn, tab ngay trước Lối vào, liên kết từ Lối vào, Chương trình và lộ trình', ok,
    missing.length ? 'thiếu: ' + missing.slice(0, 3).join(' / ') : JSON.stringify({ tabBeforeLv: r.tabBeforeLv, steps: r.steps.length, colors: r.colors, storeOk, imgOk, links: r.links, lvPointer: r.lvPointer }));
  await ctx.close();
}

// muc Quy trinh 4 buoc dieu phoi VDV vao san thi dau: khop data/dai-hoi-x-2026.json tung chu, 4 buoc (ngoc, xanh, do, vang), video tai va tua duoc (Range), tab ngay sau Loi vao, lien ket tu Loi vao, Chuong trinh va lo trinh
{
  const DH = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'dai-hoi-x-2026.json'), 'utf8'));
  const DV = DH.dieuPhoiVdv;
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route(/kaspersky-labs|kis\.v2\.scr/, r => r.abort());
  const page = await ctx.newPage();
  await page.goto(BASE + '/dai-hoi-the-thao-toan-quoc-2026', { waitUntil: 'load' });
  const r = await page.evaluate(() => {
    const S = '#dieu-phoi-vdv';
    const v = document.querySelector(S + ' video');
    const tabs = [...document.querySelectorAll('nav.tabs a')].map(x => x.getAttribute('href').slice(1));
    const secs = [...document.querySelectorAll('main section[id]')].map(x => x.id);
    const steps = [...document.querySelectorAll(S + ' article.dv-step')];
    return {
      tabAfterLv: tabs[tabs.indexOf('loi-vao-nha-thi-dau') + 1] === 'dieu-phoi-vdv' && secs[secs.indexOf('loi-vao-nha-thi-dau') + 1] === 'dieu-phoi-vdv',
      steps: steps.map(a => a.id),
      colors: steps.map(a => ([...a.classList].find(c => /^lv-(ngoc|xanh|do|vang)$/.test(c)) || '').slice(3)),
      keyLinks: [...document.querySelectorAll(S + ' .lv-key a')].map(a => a.getAttribute('href').slice(1)),
      video: v ? { src: v.querySelector('source')?.getAttribute('src'), poster: v.getAttribute('poster'), controls: v.controls, label: v.getAttribute('aria-label') } : null,
      links: [...document.querySelectorAll('main a[href="#dieu-phoi-vdv"]')].length,
      lvPointer: Boolean(document.querySelector('#loi-vao-luu-y a[href="#dieu-phoi-vdv"]')),
      text: (document.querySelector(S)?.textContent || '').replace(/\s+/g, ' '),
    };
  });
  const posterOk = r.video ? (await page.request.get(BASE + r.video.poster)).ok() : false;
  // video: tep that, dung kieu video/mp4, tra ve 206 khi xin mot doan (de tren dien thoai tua duoc)
  const rg = r.video ? await page.request.get(BASE + r.video.src, { headers: { Range: 'bytes=0-1023' } }) : null;
  const rgBody = rg ? await rg.body() : Buffer.alloc(0);
  const videoOk = Boolean(rg) && rg.status() === 206 && /video\/mp4/.test(rg.headers()['content-type'] || '') && rgBody.length === 1024 && rgBody.subarray(4, 8).toString() === 'ftyp';
  const norm = t => t.replace(/\s+/g, ' ');
  const want = [DV.gioiThieu, DV.video.chuThich, DV.chuc, ...DV.buoc.flatMap(t => [t.ten, t.nhan + ': ' + t.ky, ...t.noiDung]), ...DV.canNho].map(norm);
  const missing = want.filter(w => !r.text.includes(w));
  const ids = DV.buoc.map(t => 'dieu-phoi-' + t.so);
  const ok = r.tabAfterLv && r.steps.join(',') === ids.join(',') && r.colors.join(',') === DV.buoc.map(t => t.mau).join(',') && r.keyLinks.join(',') === ids.join(',')
    && r.video && r.video.controls && r.video.src === `/video/${DV.video.file}.mp4` && r.video.poster === `/img/${DV.video.bia}.webp` && posterOk && videoOk
    && r.links >= 3 && r.lvPointer && missing.length === 0;
  check('Mục Quy trình 4 bước điều phối VĐV vào sân thi đấu: khớp dữ liệu từng chữ, 4 bước (ngọc, xanh, đỏ, vàng), video tải và tua được (Range), tab ngay sau Lối vào, liên kết từ Lối vào, Chương trình và lộ trình', ok,
    missing.length ? 'thiếu: ' + missing.slice(0, 3).join(' / ') : JSON.stringify({ tabAfterLv: r.tabAfterLv, steps: r.steps.length, colors: r.colors, keyLinks: r.keyLinks.length, posterOk, videoOk, links: r.links, lvPointer: r.lvPointer }));
  await ctx.close();
}

// trang quan tri /admin.html: dang nhap, quet phan tu, xem truoc truc tiep, luu, khoi lap, anh, video, loc XSS (voi may chu Code.gs that)
{ const { checkAdmin } = await import('./check-admin.mjs'); await checkAdmin({ b, BASE, ORIGIN, check }); }

// doc khi mat mang (service worker)
{
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.route(/kaspersky-labs|kis\.v2\.scr/, r => r.abort());
  const page = await ctx.newPage();
  await page.goto(BASE + '/', { waitUntil: 'load' });
  const ready = await page.evaluate(() => 'serviceWorker' in navigator && navigator.serviceWorker.ready.then(() => true));
  await page.goto(BASE + '/dieu-le?q=hoi', { waitUntil: 'load' });
  await page.waitForTimeout(800);
  // setOffline cua Playwright khong chan yeu cau cua service worker, nen kiem tra bo nho dem dung khoa ma sw.js tra khi mat mang
  const st = await page.evaluate(async bp => ({
    ctrl: !!navigator.serviceWorker.controller,
    offline: !!(await caches.match(bp + '/offline')),
    visited: !!(await caches.match(location.origin + bp + '/dieu-le')),
    perQuery: (await Promise.all((await caches.keys()).map(async k => (await (await caches.open(k)).keys()).filter(r => r.url.includes('?')).length))).reduce((a, b) => a + b, 0),
  }), basePath);
  check('Đọc khi mất mạng: trang đã xem và trang ngoại tuyến có trong bộ nhớ đệm (không lưu riêng từng ?q=)', ready && st.ctrl && st.offline && st.visited && st.perQuery === 0, JSON.stringify(st));
  await ctx.close();
}

// bang tra cuu danh sach phong dang cap VDV 2026 (bai tin + data/phong-cap-2026.json): du dong tung phan, loc theo ten (go khong dau) / don vi, dien thoai khong tran ngang
{
  const PC = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'phong-cap-2026.json'), 'utf8'));
  const URLP = '/tin-tuc/phong-dang-cap-van-dong-vien-taekwondo-nam-2026';
  const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  const all = PC.phan.flatMap(p => p.ds);
  const pick = PC.phan[2].ds[99], unit = PC.phan[0].ds[PC.phan[0].ds.length - 1][6];
  const sameName = all.filter(r => fold(r.join(' ')).includes(fold(pick[1]))).length;
  const sameUnit = all.filter(r => fold(r.join(' ')).includes(fold(unit))).length;
  for (const [vp, size] of [['desktop', { width: 1280, height: 800 }], ['mobile', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: size, ...(vp === 'mobile' ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
    await ctx.route(/kaspersky-labs|kis\.v2\.scr/, r => r.abort());
    const page = await ctx.newPage();
    const resp = await page.goto(BASE + URLP, { waitUntil: 'load' });
    const count = () => page.evaluate(() => ({ rows: [...document.querySelectorAll('#tra-cuu tbody tr')].filter(tr => !tr.hidden).length, groups: [...document.querySelectorAll('#tra-cuu [data-filter-group]')].filter(g => !g.hidden).length, status: document.getElementById('tc-status').textContent }));
    const r0 = await page.evaluate(() => ({ per: [...document.querySelectorAll('#tra-cuu table')].map(t => t.tBodies[0].rows.length), first: document.querySelector('#tra-cuu tbody tr td:nth-child(2)')?.textContent, over: document.documentElement.scrollWidth > innerWidth + 1 }));
    await page.fill('#tc-q', fold(pick[1]));
    const r1 = await count();
    await page.fill('#tc-q', unit);
    const r2 = await count();
    await page.fill('#tc-q', 'zzqxw');
    const r3 = await count();
    await page.fill('#tc-q', '');
    const r4 = await count();
    const ok = resp.status() === 200 && r0.per.join() === PC.phan.map(p => p.tong).join() && r0.first === PC.phan[0].ds[0][1] && !r0.over
      && r1.rows === sameName && r1.rows >= 1 && /Có \d+ người khớp/.test(r1.status) && r2.rows === sameUnit && r3.rows === 0 && r3.groups === 0 && r4.rows === all.length && r4.groups === PC.phan.length;
    check(`Tra cứu phong đẳng cấp 2026 (${vp}): ${PC.phan.map(p => p.tong).join(' + ')} dòng, lọc theo tên không dấu / đơn vị, không tràn ngang`, ok, JSON.stringify({ per: r0.per, over: r0.over, ten: [pick[1], r1.rows, sameName], donVi: [unit, r2.rows, sameUnit], rong: r3, xoa: r4.rows }));
    await ctx.close();
  }
}

// toan van Dieu le khop tung tu voi ban trich tu PDF
{
  const ctx = await b.newContext(); const page = await ctx.newPage();
  await page.goto(BASE + '/dieu-le', { waitUntil: 'domcontentloaded' });
  const shown = await page.$eval('.charter-body', e => [...e.querySelectorAll('.chuong h2, .dieu')].map(x => x.innerText).join('\n'));
  const words = s => s.normalize('NFC').replace(/[.,;:()"“”–\-]/g, ' ').split(/\s+/).filter(Boolean);
  let src = fs.readFileSync(path.join(HERE, 'data', 'dieu-le.txt'), 'utf8').normalize('NFC');
  src = src.split(/\r?\n/).filter(l => !/^=+ TRANG \d+ =+$/.test(l.trim()) && !/^\s*\d+\s*$/.test(l)).join('\n');
  src = src.slice(src.indexOf('Chương I'));
  const a = words(shown), w = words(src);
  let diff = -1; for (let i = 0; i < Math.max(a.length, w.length); i++) if (a[i] !== w[i]) { diff = i; break; }
  check('Toàn văn Điều lệ trên web khớp từng từ với văn bản PDF', diff < 0, diff < 0 ? `${a.length} từ` : `lệch tại từ ${diff}: web="${a.slice(diff, diff + 5).join(' ')}" pdf="${w.slice(diff, diff + 5).join(' ')}"`);
  await ctx.close();
}
// muc Ket qua thi dau (data/ket-qua-dai-hoi-x.json): du noi dung, tung dong huy chuong, bang tong sap, anh dung noi dung va khong dung lai
{
  const KQ = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'ket-qua-dai-hoi-x.json'), 'utf8'));
  const NHAN = { V: 'HCV', B: 'HCB', D: 'HCĐ', TG: 'Tham gia' };
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route(/kaspersky-labs|kis\.v2\.scr/, r => r.abort());
  const page = await ctx.newPage();
  await page.goto(BASE + '/dai-hoi-the-thao-toan-quoc-2026', { waitUntil: 'load' });
  const got = await page.evaluate(() => {
    const txt = c => { const t = c.cloneNode(true); t.querySelectorAll('br').forEach(x => x.replaceWith(' | ')); return t.textContent.replace(/\s+/g, ' ').trim(); };
    return {
      ev: [...document.querySelectorAll('#ket-qua .kq-ev')].map(e => ({
        id: e.id, ten: e.querySelector('h3').textContent.trim(), gal: e.querySelectorAll('.kq-gal').length,
        rows: [...e.querySelectorAll('.kq-tb tbody tr')].map(tr => [...tr.cells].map(txt)),
        gold: txt(e.querySelector('.kq-pod-col.gold .kq-pod-name')),
        imgs: [...e.querySelectorAll('.kq-ph img')].map(i => ({ src: i.getAttribute('src'), full: i.closest('a').getAttribute('href'), alt: i.alt, w: i.getAttribute('width'), h: i.getAttribute('height') })),
      })),
      nav: [...document.querySelectorAll('#ket-qua .kq-nav a')].map(a => a.getAttribute('href').slice(1)),
      stats: [...document.querySelectorAll('#ket-qua .kq-stat b')].map(x => Number(x.textContent)),
      tab: [...document.querySelectorAll('#ket-qua .kq-mt tbody tr')].map(tr => [...tr.cells].map(c => c.textContent.replace(/\s+/g, ' ').trim())),
      ids: [...document.querySelectorAll('[id]')].map(e => e.id),
    };
  });
  const bad = [];
  KQ.noiDung.forEach((e, i) => {
    const g = got.ev[i];
    if (!g || g.id !== e.id) { bad.push(`thứ tự/thiếu ${e.id}`); return; }
    if (g.ten !== e.ten) bad.push(`${e.id}: tên`);
    const coDH = e.ketQua.some(r => r.doiHinh);
    const want = e.ketQua.map(r => [NHAN[r.hc], r.doiHinh ? r.doiHinh.replace(/ \+ /g, ' | ') : coDH ? '—' : r.ten.replace(/ \+ /g, ' | + '), `${r.donVi}${r.ma ? ' ' + r.ma : ''}`]);
    if (JSON.stringify(g.rows) !== JSON.stringify(want)) bad.push(`${e.id}: bảng kết quả ${JSON.stringify(g.rows).slice(0, 90)}`);
    const c = h => e.ketQua.filter(r => r.hc === h).length, v = e.ketQua.find(r => r.hc === 'V');
    if (c('V') !== 1 || c('B') !== 1 || c('D') !== 2) bad.push(`${e.id}: số huy chương ${c('V')}-${c('B')}-${c('D')}`);
    if (g.gold !== v.ten.replace(/ \+ /g, ' | + ')) bad.push(`${e.id}: bục vàng "${g.gold}"`);
    const anh = (e.anh || []).slice(0, 3);
    if (g.gal !== (anh.length ? 1 : 0) || g.imgs.length !== anh.length) bad.push(`${e.id}: số ảnh ${g.imgs.length}/${anh.length}`);
    // anh dung noi dung: ten tep bat dau bang id noi dung, mo ta co ten VDV/doi vo dich va ten noi dung
    anh.forEach((a, k) => { const im = g.imgs[k] || {}; if (!a.file.startsWith(`dai-hoi-x-2026-ket-qua-${e.id}-`) || im.src !== `/img/${a.file}.jpg` || im.full !== `/img/${a.file}-full.jpg` || im.alt !== a.alt || !a.alt.includes(v.ten) || !a.alt.includes(e.ten) || Number(im.w) !== a.w || Number(im.h) !== a.h) bad.push(`${e.id}: ảnh ${k + 1}`); });
  });
  const files = KQ.noiDung.flatMap(e => (e.anh || []).map(a => a.file));
  const dem = h => KQ.noiDung.reduce((s, e) => s + e.ketQua.filter(r => r.hc === h).length, 0);
  check(`Kết quả thi đấu: ${KQ.noiDung.length}/${KQ.tongNoiDung} nội dung đúng thứ tự, từng dòng huy chương và đội hình khớp dữ liệu, mỗi nội dung 1 vàng – 1 bạc – 2 đồng`, bad.length === 0 && got.ev.length === KQ.noiDung.length && KQ.noiDung.length <= KQ.tongNoiDung && JSON.stringify(got.nav) === JSON.stringify(KQ.noiDung.map(e => e.id)) && JSON.stringify(got.stats) === JSON.stringify([KQ.noiDung.length, dem('V'), dem('B'), dem('D')]), bad.slice(0, 3).join(' / ') || JSON.stringify(got.stats));
  // anh: khong dung lai mot anh cho hai noi dung, tep hien thi + tep lon deu tai duoc
  const urls = files.flatMap(f => [`/img/${f}.jpg`, `/img/${f}-full.jpg`]), dead = [];
  for (let i = 0; i < urls.length; i += 12) await Promise.all(urls.slice(i, i + 12).map(async u => { const r = await fetch(BASE + u, { method: 'HEAD' }); if (r.status !== 200 || !/^image\/jpeg/.test(r.headers.get('content-type') || '')) dead.push(`${u} ${r.status}`); }));
  check(`Kết quả thi đấu: ${files.length} ảnh ráp đúng nội dung (tên tệp theo nội dung, mô tả có tên nhà vô địch), không ảnh nào dùng hai lần, ảnh hiển thị và ảnh lớn đều tải được`, new Set(files).size === files.length && dead.length === 0 && new Set(got.ids).size === got.ids.length, dead.slice(0, 3).join(', ') || `${urls.length} tệp`);
  // bang tong sap tu tinh: so huy chuong tung don vi khop du lieu, tong = so huy chuong da trao
  const m = new Map();
  for (const e of KQ.noiDung) for (const r of e.ketQua) if (NHAN[r.hc] && r.hc !== 'TG') { const u = m.get(r.donVi) || { V: 0, B: 0, D: 0 }; u[r.hc]++; m.set(r.donVi, u); }
  const tabOk = got.tab.length === m.size && got.tab.every(t => { const u = m.get(t[1].replace(/ [A-Z]{4}$/, '')); return u && Number(t[2]) === u.V && Number(t[3]) === u.B && Number(t[4]) === u.D && Number(t[5]) === u.V + u.B + u.D; })
    && got.tab.every((t, i) => i === 0 || Number(got.tab[i - 1][2]) > Number(t[2]) || (got.tab[i - 1][2] === t[2] && (Number(got.tab[i - 1][3]) > Number(t[3]) || (got.tab[i - 1][3] === t[3] && Number(got.tab[i - 1][4]) >= Number(t[4])))));
  check(`Bảng tổng sắp huy chương: ${m.size} đơn vị, số vàng – bạc – đồng khớp dữ liệu và xếp đúng thứ tự`, tabOk && got.tab.reduce((s, t) => s + Number(t[5]), 0) === dem('V') + dem('B') + dem('D'), JSON.stringify(got.tab.slice(0, 3)));
  await ctx.close();
}
// ban build khong chua tai nguyen cua World Taekwondo; token DESIGN.md khop CSS
{
  const dist = path.join(HERE, 'dist');
  const walk = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : [];
  const hits = walk(dist).filter(f => /\.(html|css|js)$/.test(f)).flatMap(f => (fs.readFileSync(f, 'utf8').match(/\/common\/|\/upload\/|\/_vi\/|\/wt\b|\/news\/|\/inside\//g) || []).map(x => `${path.basename(f)}:${x}`));
  check('Bản build không chứa tài nguyên/đường dẫn của World Taekwondo', hits.length === 0, hits.slice(0, 5).join(', '));
  const design = fs.readFileSync(path.join(HERE, 'DESIGN.md'), 'utf8'), css = fs.readFileSync(path.join(HERE, 'src', 'site.css'), 'utf8');
  const colors = [...(/color:\s*\n([\s\S]*?)\n  radius/.exec(design) || [, ''])[1].matchAll(/^\s+([\w-]+):\s*"(#[0-9A-Fa-f]{6})"/gm)];
  const mismatch = colors.filter(([, k, v]) => !new RegExp(`--c-${k}:\\s*${v}`, 'i').test(css)).map(([, k, v]) => `${k}=${v}`);
  check('Token màu trong DESIGN.md khớp với CSS', colors.length >= 10 && mismatch.length === 0, mismatch.length ? mismatch.join(', ') : `${colors.length} token`);
}
{ const r = await fetch(BASE + '/khong-co-trang-nay'); check('Trang không tồn tại trả 404 có giao diện VTF', r.status === 404 && /Liên đoàn Taekwondo Việt Nam/.test(await r.text()), String(r.status)); }
// tro ly ao LinhKate (api/chat.mjs + src/chat.js): tim noi dung, may chu voi Kira gia, giao dien that, an khi chua co khoa
{ const { checkChat } = await import('./tools/check-chat.mjs'); await checkChat({ b, BASE, HERE, check, errors }); }
check('Không có lỗi JS', errors.length === 0, errors.slice(0, 3).join(' | '));
await b.close();
const fail = results.filter(x => !x).length;
console.log(`\n${results.length - fail}/${results.length} PASS  (${BASE})`);
process.exit(fail ? 1 : 0);
