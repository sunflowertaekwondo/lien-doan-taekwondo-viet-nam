// vtf-site/build.mjs (v2) - website doc lap cua Lien doan Taekwondo Viet Nam (VTF).
// Giao dien rieng (khong dung tai nguyen cua World Taekwondo). Noi dung: Dieu le (data/dieu-le.json, khop 100% PDF)
// + cau hinh (data/site.json) + Tin tuc (content/tin-tuc/*.md). Thong tin chua co -> "Dang cap nhat" (khong tu bia).
// Chay: node build.mjs            -> dist/  (goc ten mien)
//       SITE_BASE=/ten-repo SITE_OUT=dist-pages node build.mjs   -> ban cho GitHub Pages (duong dan con)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { PAGES } from './src/meta.mjs';
import { sprite, icon } from './src/icons.mjs';
import { parseFrontMatter, renderMarkdown, plainText, clip, safeUrl } from './src/markdown.mjs';
import { buildChatKb } from './tools/build-chat-kb.mjs';
import { renderDoping } from './src/doping.mjs';
import { renderKetQua } from './src/ket-qua.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST = process.env.SITE_OUT ? path.resolve(process.env.SITE_OUT) : path.join(HERE, 'dist');
const BASE = (process.env.SITE_BASE || '').replace(/\/$/, '');
// Git Bash tu doi /ten-repo thanh duong dan Windows (C:/Program Files/Git/ten-repo): chan som thay vi tao web sai
if (BASE && !/^\/[A-Za-z0-9._~-]+(\/[A-Za-z0-9._~-]+)*$/.test(BASE)) throw new Error(`SITE_BASE phai co dang /ten-repo, nhan duoc: ${BASE} (Git Bash: them MSYS_NO_PATHCONV=1)`);
const cfg = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'site.json'), 'utf8'));
const DL = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'dieu-le.json'), 'utf8'));
const LTD = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'lich-thi-dau.json'), 'utf8'));
const DH = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'dai-hoi-x-2026.json'), 'utf8'));
const DP = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'doping-dai-hoi-x.json'), 'utf8')); // muc Phong chong doping (So tay cua Tieu ban Kiem tra Doping)
const KQ = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'ket-qua-dai-hoi-x.json'), 'utf8')); // muc Ket qua thi dau (huy chuong, anh, bang tong sap)
// lich check-in (tu dong tu bang cua BTC bang tools/sync-check-in.mjs; CHI cot an toan, khong co CCCD/SDT/email/ten HLV)
const CIL_FILE = path.join(HERE, 'data', 'check-in-lich.json');
const CIL = fs.existsSync(CIL_FILE) ? JSON.parse(fs.readFileSync(CIL_FILE, 'utf8')) : null;
if (CIL) {
  if (!Array.isArray(CIL.lich) || !/^\d{4}-\d{2}-\d{2}$/.test(CIL.layNgay) || CIL.ngay !== DH.checkIn.ngay) throw new Error('data/check-in-lich.json khong hop le hoac khac ngay check-in: chay node tools/sync-check-in.mjs');
  for (const x of CIL.lich) {
    if (x.nghi) { if (typeof x.nghi !== 'string') throw new Error('check-in-lich.json: "nghi" phai la chu'); continue; }
    if (!Number.isInteger(x.tt) || !/^\d{1,2}:\d{2}$/.test(x.gio) || typeof x.donVi !== 'string' || x.donVi.length > 60 || /@|\d{7,}/.test(x.donVi)) throw new Error('check-in-lich.json: khung gio ' + x.tt + ' khong hop le (hoac "donVi" co ve chua du lieu ca nhan)');
    for (const k of Object.keys(x)) if (!['tt', 'gio', 'donVi', 'theBtcHlv', 'theVdv', 'quyen', 'trangThai'].includes(k)) throw new Error('check-in-lich.json: khong duoc co truong "' + k + '"');
  }
}
const DH_PATH = '/dai-hoi-the-thao-toan-quoc-2026';
// Trang quan tri (admin.html): noi dung chinh sua luu o Google Sheet qua Apps Script. De trong = khong goi may chu nao.
const CMS_CFG = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'cms.json'), 'utf8'));
const CMS_ENDPOINT = String(process.env.CMS_ENDPOINT ?? CMS_CFG.endpoint ?? '').trim();
if (CMS_ENDPOINT && !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(CMS_ENDPOINT) && !/^http:\/\/(localhost|127\.0\.0\.1):\d+\/exec$/.test(CMS_ENDPOINT)) {
  throw new Error(`CMS endpoint khong hop le: ${CMS_ENDPOINT} (phai la https://script.google.com/macros/s/.../exec)`);
}
// dia chi that: SITE_URL > ten mien production cua Vercel (khi Vercel build) > siteUrl trong site.json
const VERCEL_PROD = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '';
// du an Vercel rieng cho ten mien khoahlv.tkdai.vn: dat bien KHOA_HLV_SITE=1 -> trang chu la trang khoa HLV 2026; dia chi chinh tac giu tkdai.vn (khong nhan doi noi dung)
const KHOA_HLV_SITE = process.env.KHOA_HLV_SITE === '1';
const SITE_URL = (process.env.SITE_URL || (KHOA_HLV_SITE ? 'https://tkdai.vn' : '') || VERCEL_PROD || cfg.siteUrl || '').replace(/\/$/, '');
const BUILD_DATE = process.env.BUILD_DATE || new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }); // ngay theo gio Viet Nam
const latest = (...ds) => ds.filter(Boolean).sort().pop() || null;
const viDate = iso => { const [y, m, d] = String(iso).slice(0, 10).split('-'); return `${d}/${m}/${y}`; };
const isoDate = s => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s); return m ? `${m[3]}-${m[2]}-${m[1]}` : s; };
// ngay trong site.json: nhan yyyy-mm-dd hoac dd/mm/yyyy; sai dang thi dung build va bao ro (khong im lang hien "undefined")
const cfgDate = key => {
  if (!cfg[key]) return null;
  const v = isoDate(String(cfg[key]).trim());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error(`data/site.json: "${key}" phải là ngày dạng 2026-10-22 hoặc 22/10/2026, đang là "${cfg[key]}"`);
  return v;
};
const CONTENT_DATE = cfgDate('ngayCapNhatNoiDung'); // ngay sua noi dung gan nhat
const REVIEW_DATE = cfgDate('ngayRaSoatVanBan'); // ngay ra soat hieu luc van ban

const ART = Object.fromEntries(DL.chuong.flatMap(c => c.dieu).map(a => [a.so, a]));
const blocks = n => ART[n].noiDung;
const subOf = (n, k) => { const bs = blocks(n); const i = bs.findIndex(b => b.loai === 'khoan' && b.so === String(k)); const out = []; for (let j = i + 1; j < bs.length && bs[j].loai !== 'khoan'; j++) out.push(bs[j]); return out; };

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const nw = s => `<span class="nw">${esc(s)}</span>`;
const PENDING = '<span class="pending">Đang cập nhật</span>';
const tidy = (t, prefix) => {
  let s = String(t).replace(prefix || /^$/, '').replace(/Khoản 2 Điều này/g, 'khoản 2 Điều 9').trim();
  s = s.charAt(0).toUpperCase() + s.slice(1);
  return s.replace(/[;:]$/, '.').replace(/([^.])$/, '$1.');
};
const dieuLink = (n, label) => `<a class="ref" href="/dieu-le#dieu-${n}">${esc(label || `Điều ${n}`)}</a>`;
const src = txt => `<p class="source">${icon('book')}<span>Nguồn: ${txt}</span></p>`;
const abs = p => SITE_URL + (p === '/' ? '/' : p);

// ---------------- tai nguyen: CSS/JS gan ma bam, font, anh ----------------
// Lam rong thu muc dau ra (giu lai chinh thu muc): o dia dong bo dam may nhu pCloud xoa tre, xoa ca thu muc de bi ENOTEMPTY/EPERM
fs.mkdirSync(DIST, { recursive: true });
for (const e of fs.readdirSync(DIST)) {
  try { fs.rmSync(path.join(DIST, e), { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); }
  catch (err) { console.warn(`Chua xoa duoc ${e} (${err.code}), se ghi de`); }
}
for (const d of ['assets', 'docs', 'fonts', 'img', 'tin-tuc', 'video']) fs.mkdirSync(path.join(DIST, d), { recursive: true });
const fontsCss = fs.readFileSync(path.join(HERE, 'src', 'fonts', 'fonts.css'), 'utf8').replace(/url\("\.\.\/fonts\//g, `url("${BASE}/fonts/`);
const css = fontsCss + '\n' + fs.readFileSync(path.join(HERE, 'src', 'site.css'), 'utf8') + '\n' + fs.readFileSync(path.join(HERE, 'src', 'ket-qua.css'), 'utf8') + '\n' + fs.readFileSync(path.join(HERE, 'src', 'chat.css'), 'utf8');
const js = fs.readFileSync(path.join(HERE, 'src', 'site.js'), 'utf8');
const chatJs = fs.readFileSync(path.join(HERE, 'src', 'chat.js'), 'utf8');   // tro ly ao LinhKate: chi hien nut khi /api/chat san sang
// ma bam chi theo noi dung CSS + JS: lan chay tu dong hang ngay khong doi ten tep khi ma khong doi
const HASH = crypto.createHash('sha1').update(css + js).digest('hex').slice(0, 10);
const CSS_FILE = `assets/site.${HASH}.css`, JS_FILE = `assets/site.${HASH}.js`;
fs.writeFileSync(path.join(DIST, CSS_FILE), css, 'utf8');
fs.writeFileSync(path.join(DIST, JS_FILE), js, 'utf8');
const CHAT_FILE = `assets/chat.${crypto.createHash('sha1').update(chatJs).digest('hex').slice(0, 10)}.js`;
fs.writeFileSync(path.join(DIST, CHAT_FILE), chatJs, 'utf8');
// Gói CMS: bo loc XSS + loi quet/ap noi dung (moi trang tai), gói admin (chi admin.html). Ma bam theo noi dung nhu CSS/JS.
const cmsJs = fs.readFileSync(path.join(HERE, 'src', 'cms-sanitize.js'), 'utf8') + '\n' + fs.readFileSync(path.join(HERE, 'src', 'cms-core.js'), 'utf8');
const adminJs = fs.readFileSync(path.join(HERE, 'src', 'admin.js'), 'utf8');
const adminCss = fontsCss + '\n' + fs.readFileSync(path.join(HERE, 'src', 'admin.css'), 'utf8');
const CMS_FILE = `assets/cms.${crypto.createHash('sha1').update(cmsJs).digest('hex').slice(0, 10)}.js`;
const ADMIN_HASH = crypto.createHash('sha1').update(adminJs + adminCss).digest('hex').slice(0, 10);
const ADMIN_JS = `assets/admin.${ADMIN_HASH}.js`, ADMIN_CSS = `assets/admin.${ADMIN_HASH}.css`;
fs.writeFileSync(path.join(DIST, CMS_FILE), cmsJs, 'utf8');
fs.writeFileSync(path.join(DIST, ADMIN_JS), adminJs, 'utf8');
fs.writeFileSync(path.join(DIST, ADMIN_CSS), adminCss, 'utf8');
for (const f of fs.readdirSync(path.join(HERE, 'src', 'fonts'))) if (/\.woff2$|OFL\.txt$/.test(f)) fs.copyFileSync(path.join(HERE, 'src', 'fonts', f), path.join(DIST, 'fonts', f));
for (const f of fs.readdirSync(path.join(HERE, 'src', 'generated'))) fs.copyFileSync(path.join(HERE, 'src', 'generated', f), path.join(DIST, 'img', f));
// anh noi dung (vd ky niem chuong trang chu) dat trong src/img/
for (const f of fs.readdirSync(path.join(HERE, 'src', 'img'))) if (/\.(jpe?g|png|webp|svg)$/i.test(f)) fs.copyFileSync(path.join(HERE, 'src', 'img', f), path.join(DIST, 'img', f));
for (const f of fs.readdirSync(path.join(HERE, 'data', 'docs'))) fs.copyFileSync(path.join(HERE, 'data', 'docs', f), path.join(DIST, 'docs', f));
// video hướng dẫn (src/video -> /video), phát bằng thẻ <video>
if (fs.existsSync(path.join(HERE, 'src', 'video'))) for (const f of fs.readdirSync(path.join(HERE, 'src', 'video'))) if (/\.(mp4|webm)$/i.test(f)) fs.copyFileSync(path.join(HERE, 'src', 'video', f), path.join(DIST, 'video', f));
fs.copyFileSync(path.join(HERE, 'src', 'favicon.svg'), path.join(DIST, 'favicon.svg'));
// Logo chinh thuc (tep dat trong src/): logo = ban chu toi cho nen sang, logoNenToi = ban chu trang cho nen toi (chan trang, giao dien toi)
const pngSize = f => { const h = fs.readFileSync(f).subarray(0, 24); return h.toString('latin1', 12, 16) === 'IHDR' ? [h.readUInt32BE(16), h.readUInt32BE(20)] : null; };
function logoAsset(key) {
  if (!cfg[key]) return null;
  const name = path.basename(cfg[key]), f = path.join(HERE, 'src', name);
  if (!fs.existsSync(f)) throw new Error(`Khong tim thay tep logo src/${name} (truong "${key}" trong data/site.json)`);
  fs.copyFileSync(f, path.join(DIST, 'img', name));
  const [w, h] = pngSize(f) || [240, 98];
  return { url: `/img/${name}`, w, h };
}
const LOGO = logoAsset('logo'), LOGO_DARK = logoAsset('logoNenToi') || LOGO;
const LOGO_URL = LOGO && LOGO.url;

// ---------------- dieu huong ----------------
const NAV = [
  { label: 'Giới thiệu', href: '/gioi-thieu', sub: [['Về Liên đoàn', '/gioi-thieu'], ['Quyền hạn và nhiệm vụ', '/quyen-han-nhiem-vu'], ['Cơ cấu tổ chức', '/co-cau-to-chuc'], ['Hội đồng kỹ thuật', '/co-cau-to-chuc#hoi-dong-ky-thuat']] },
  { label: 'Lịch thi đấu', href: '/lich-thi-dau', sub: [['Lịch các giải', '/lich-thi-dau'], ['Đại hội Thể thao toàn quốc X', DH_PATH]] },
  { label: 'Hội viên', href: '/hoi-vien', sub: [['Tiêu chuẩn hội viên', '/hoi-vien#tieu-chuan'], ['Quyền và nghĩa vụ', '/hoi-vien#quyen-nghia-vu'], ['Thủ tục gia nhập', '/hoi-vien#thu-tuc'], ['Hỏi đáp', '/hoi-vien#hoi-dap']] },
  { label: 'Điều lệ & Văn bản', href: '/dieu-le', sub: [['Điều lệ Liên đoàn', '/dieu-le'], ['Văn bản pháp lý', '/van-ban']] },
  { label: 'Tin tức', href: '/tin-tuc', sub: null },
  { label: 'Liên hệ', href: '/lien-he', sub: null },
];
// onDark: chan trang (nen toi co dinh). Dau trang doi logo theo giao dien sang/toi bang lop only-light/only-dark.
const logoImg = (l, cls = '') => `<img src="${l.url}" alt="" class="logo-img${cls}" width="${l.w}" height="${l.h}">`;
const logo = (onDark = false) => (LOGO
  ? (LOGO_DARK === LOGO ? logoImg(LOGO)
    : onDark ? logoImg(LOGO_DARK, ' fc-dark') + logoImg(LOGO, ' fc-light') // fc-light chi hien o che do tuong phan cao nen sang
    : logoImg(LOGO, ' only-light') + logoImg(LOGO_DARK, ' only-dark'))
  : `<span class="logo-mark" aria-hidden="true">${esc(cfg.tenVietTat)}</span>`)
  + `<span class="logo-text"><strong>Liên đoàn Taekwondo</strong><span>Việt Nam</span></span>`;

function header(active, urlPath) {
  const items = NAV.map((m, i) => {
    // "page" chi cho lien ket dung trang dang xem; "true" cho muc cha khi dang o trang con cua muc do
    const cur = m.href === urlPath ? ' aria-current="page"' : active === m.href ? ' aria-current="true"' : '';
    if (!m.sub) return `<li class="nav-item"><a class="nav-link" href="${m.href}"${cur}>${esc(m.label)}</a></li>`;
    return `<li class="nav-item has-sub">
          <a class="nav-link" href="${m.href}"${cur}>${esc(m.label)}</a>
          <button class="sub-toggle" type="button" aria-expanded="false" aria-controls="sub-${i}" aria-label="Mở mục con ${esc(m.label)}">${icon('chevron')}</button>
          <ul class="sub" id="sub-${i}">${m.sub.map(([t, h]) => `<li><a href="${h}"${h === urlPath && h !== m.href ? ' aria-current="page"' : ''}>${esc(t)}</a></li>`).join('')}</ul>
        </li>`;
  }).join('\n        ');
  return `<a class="skip" href="#noi-dung">Bỏ qua đến nội dung</a>
  <header class="site-header">
    <div class="container header-in">
      <a class="logo" href="/" aria-label="${esc(cfg.tenTiengViet)} – Trang chủ">${logo()}</a>
      <nav class="site-nav" id="site-nav" aria-label="Điều hướng chính">
        <ul class="nav-list">
        ${items}
        </ul>
      </nav>
      <div class="header-tools">
        <button class="icon-btn theme-toggle" type="button" aria-label="Giao diện tối" aria-pressed="false">${icon('moon', 'only-light')}${icon('sun', 'only-dark')}</button>
        <button class="icon-btn nav-toggle" type="button" aria-expanded="false" aria-controls="site-nav" aria-label="Mở menu">${icon('menu', 'when-closed')}${icon('x', 'when-open')}</button>
      </div>
    </div>
  </header>`;
}

function footer() {
  const contact = [];
  if (cfg.dienThoai) contact.push(`<li>${icon('phone')}<a href="tel:${esc(cfg.dienThoai.replace(/\s/g, ''))}">${esc(cfg.dienThoai)}</a></li>`);
  if (cfg.email) contact.push(`<li>${icon('mail')}<a href="mailto:${esc(cfg.email)}">${esc(cfg.email)}</a></li>`);
  if (!contact.length) contact.push(`<li>${icon('phone')}<span>Điện thoại, email: <em>đang cập nhật</em></span></li>`);
  return `<footer class="site-footer">
    <div class="container footer-grid">
      <div class="f-brand">
        <a class="logo logo--light" href="/">${logo(true)}</a>
        <p class="f-en">${esc(cfg.tenTiengAnh)} (${esc(cfg.tenVietTat)})</p>
        <p class="f-members"><span>Thành viên của</span> Ủy ban Olympic Việt Nam · Liên đoàn Taekwondo Thế giới (WT) · Hiệp hội Taekwondo châu Á (ATU) · Liên đoàn Taekwondo các nước ASEAN (ATF)</p>
      </div>
      <nav aria-label="Liên kết chân trang">
        <p class="f-h">Liên kết</p>
        <ul class="f-links">${NAV.map(m => `<li><a href="${m.href}">${esc(m.label)}</a></li>`).join('')}<li><a href="/quyen-rieng-tu">Quyền riêng tư</a></li><li><a href="/rss.xml">${icon('rss')}RSS tin tức</a></li></ul>
      </nav>
      <div>
        <p class="f-h">Trụ sở</p>
        <ul class="f-links">
          <li>${icon('pin')}<span>${cfg.diaChi ? esc(cfg.diaChi) : `${esc(cfg.truSoThanhPho)} <em>(địa chỉ chi tiết đang cập nhật)</em>`}</span></li>
          ${contact.join('\n          ')}
        </ul>
        <p class="f-h">Cơ quan quản lý</p>
        <ul class="f-links"><li>Quản lý nhà nước: Bộ Nội vụ</li><li>Quản lý lĩnh vực thể dục, thể thao: Bộ Văn hóa, Thể thao và Du lịch</li></ul>
      </div>
    </div>
    <div class="container f-bottom">
      <p>© ${esc(cfg.tenTiengViet)}. Bảo lưu mọi quyền.</p>
      <p>Nội dung giới thiệu dựa trên <a href="/dieu-le">Điều lệ (sửa đổi, bổ sung)</a> phê duyệt theo Quyết định số ${nw(DL.pheDuyet.so)} ngày ${DL.pheDuyet.ngay}. Cập nhật: <time datetime="${CONTENT_DATE || BUILD_DATE}">${viDate(CONTENT_DATE || BUILD_DATE)}</time>.</p>
    </div>
  </footer>
  <button class="to-top" type="button" aria-label="Về đầu trang" hidden>${icon('arrow-up')}</button>
  <div class="toast" role="status" aria-live="polite"></div>`;
}

// ---------------- du lieu co cau truc (JSON-LD) ----------------
const ORG_ID = SITE_URL + '/#to-chuc';
const orgLd = {
  '@context': 'https://schema.org', '@type': 'SportsOrganization', '@id': ORG_ID,
  name: cfg.tenTiengViet, alternateName: [cfg.tenTiengAnh, cfg.tenVietTat], url: abs('/'), sport: 'Taekwondo',
  address: { '@type': 'PostalAddress', addressLocality: cfg.truSoThanhPho, addressCountry: 'VN', ...(cfg.diaChi ? { streetAddress: cfg.diaChiDuong || cfg.diaChi } : {}) },
  ...(cfg.email ? { email: cfg.email } : {}), ...(cfg.dienThoai ? { telephone: cfg.dienThoai } : {}), ...(LOGO_URL ? { logo: abs(LOGO_URL) } : {}),
  memberOf: [
    { '@type': 'SportsOrganization', name: 'Liên đoàn Taekwondo Thế giới (World Taekwondo)', url: 'https://www.worldtaekwondo.org' },
    { '@type': 'Organization', name: 'Ủy ban Olympic Việt Nam' },
    { '@type': 'SportsOrganization', name: 'Hiệp hội Taekwondo châu Á (ATU)' },
    { '@type': 'SportsOrganization', name: 'Liên đoàn Taekwondo các nước ASEAN (ATF)' },
  ],
  ...(['facebook', 'youtube', 'website'].some(k => cfg[k]) ? { sameAs: ['facebook', 'youtube', 'website'].map(k => cfg[k]).filter(Boolean) } : {}),
};
const siteLd = { '@context': 'https://schema.org', '@type': 'WebSite', '@id': SITE_URL + '/#website', url: abs('/'), name: cfg.tenTiengViet, inLanguage: 'vi-VN', publisher: { '@id': ORG_ID } };
const crumbLd = crumbs => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Trang chủ', item: abs('/') }, ...crumbs.map(([t, h], i) => ({ '@type': 'ListItem', position: i + 2, name: t, ...(h ? { item: abs(h) } : {}) }))] });
const ld = obj => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;

// ---------------- khung trang ----------------
const metaFor = p => PAGES.find(x => x.path === p) || {};
function shell({ file, path: urlPath, title, desc, body, active, hero, crumbs = [], extraLd = [], ogImage, ogAlt, noindex, type = 'website', article, topVideo }) {
  const fullTitle = urlPath === '/' ? `${cfg.tenTiengViet} (${cfg.tenVietTat})` : `${title} | ${cfg.tenTiengViet}`;
  const ogCard = !ogImage || !/[/:]/.test(ogImage); // ten tep anh chia se 1200x630 do tools/og.mjs tao trong src/generated
  const ogImg = /^https?:\/\//.test(ogImage || '') ? ogImage : abs(ogCard ? `/img/${ogImage || 'og-default.jpg'}` : ogImage);
  const lds = [orgLd, siteLd, ...(crumbs.length ? [crumbLd(crumbs)] : []), ...extraLd];
  const html = `<!DOCTYPE html>
<html lang="vi" data-theme="light">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(fullTitle)}</title>
  <meta name="description" content="${esc(desc)}">
  ${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(abs(urlPath))}">`}
  <meta name="theme-color" content="#0B1F4D">
  <meta property="og:type" content="${type}">
  <meta property="og:locale" content="vi_VN">
  <meta property="og:site_name" content="${esc(cfg.tenTiengViet)}">
  <meta property="og:title" content="${esc(fullTitle)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:url" content="${esc(abs(urlPath))}">
  <meta property="og:image" content="${esc(ogImg)}">
${ogCard ? `
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">` : ''}
  <meta property="og:image:alt" content="${esc(ogAlt || `${title} – ${cfg.tenTiengViet}`)}">${article ? `
  <meta property="article:published_time" content="${article.date}">` : ''}
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(fullTitle)}">
  <meta name="twitter:description" content="${esc(desc)}">
  <meta name="twitter:image" content="${esc(ogImg)}">
  ${LOGO ? '<link rel="icon" type="image/png" sizes="48x48" href="/img/favicon-48.png">' : '<link rel="icon" type="image/svg+xml" href="/favicon.svg">'}
  <link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
  <link rel="manifest" href="/manifest.webmanifest">
  <link rel="alternate" type="application/rss+xml" title="Tin tức ${esc(cfg.tenTiengViet)}" href="/rss.xml">
  <link rel="preload" href="/fonts/be-vietnam-pro-400-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/fonts/be-vietnam-pro-800-latin.woff2" as="font" type="font/woff2" crossorigin>
  <script>var t=null;try{t=localStorage.getItem('vtf-theme')}catch(e){}if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.dataset.theme='dark'</script>
  <link rel="stylesheet" href="/${CSS_FILE}">
  ${CMS_ENDPOINT ? `<link rel="preconnect" href="${esc(new URL(CMS_ENDPOINT).origin)}" crossorigin>
  ` : ''}<script defer src="/${CMS_FILE}" data-endpoint="${esc(CMS_ENDPOINT)}" data-base="${BASE}"></script>
  <script defer src="/${JS_FILE}" data-base="${BASE}"></script>
  <script defer src="/${CHAT_FILE}" data-base="${BASE}"></script>
  ${lds.map(ld).join('\n  ')}
</head>
<body>
  ${sprite()}
  ${header(active, urlPath)}
  <main id="noi-dung" tabindex="-1">
${hero}
${topVideo ? videoSec('video-noi-bat', 'Video giới thiệu') : ''}${body}
${noindex ? '' : videoSec('video-trang', 'Video')}
  </main>
  ${footer()}
</body>
</html>
`;
  const out = BASE ? html.replace(/(href|src|srcset)="\/(?!\/)/g, `$1="${BASE}/`) : html; // srcset: anh <picture> (chi mot duong dan)
  const dest = path.join(DIST, file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, out, 'utf8');
  // lastmod lay tu ngay that (bai viet, ngayCapNhatNoiDung trong site.json), khong dung ngay build
  if (!noindex) built.push({ path: urlPath, title, lastmod: article ? article.date : (urlPath === '/' || urlPath.startsWith('/tin-tuc')) ? latest(CONTENT_DATE, news[0] && news[0].date) : urlPath === '/van-ban' ? latest(CONTENT_DATE, REVIEW_DATE) : CONTENT_DATE });
}

const pageHero = (crumbs, title, lead = '') => `    <section class="page-hero">
      <div class="container">
        <nav class="crumbs" aria-label="Vị trí"><a href="/">Trang chủ</a>${crumbs.map(([t, h]) => h ? `<a href="${h}">${esc(t)}</a>` : `<span aria-current="page">${esc(t)}</span>`).join('')}</nav>
        <h1>${esc(title)}</h1>${lead ? `\n        <p class="lead">${lead}</p>` : ''}
      </div>
    </section>`;
const sec = (id, tit, inner, lead = '', cls = '') => `
    <section class="section ${cls}" id="${id}" aria-labelledby="h-${id}">
      <div class="container">
        <h2 class="sec-title" id="h-${id}">${esc(tit)}</h2>${lead ? `\n        <p class="sec-lead">${lead}</p>` : ''}
        ${inner}
      </div>
    </section>`;
// Khung video YouTube: AN cho den khi quan tri dan lien ket YouTube trong admin.html (cms-core.js bo thuoc tinh hidden, dien src)
const videoSec = (id, tit) => `
    <section class="section video-sec" id="${id}" aria-labelledby="h-${id}" hidden data-cms-optional>
      <div class="container">
        <h2 class="sec-title" id="h-${id}">${esc(tit)}</h2>
        <div class="video-frame"><iframe data-cms-video title="${esc(tit)}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div>
      </div>
    </section>`;
const ol = items => `<ol class="numlist">${items.map(t => `<li>${esc(t)}</li>`).join('')}</ol>`;
const chips = items => `<ul class="chips">${items.map(t => `<li>${t}</li>`).join('')}</ul>`;
function articleBody(a) {
  return a.noiDung.map(b => b.loai === 'khoan' ? `<p class="k"><b>${b.so}.</b> ${esc(b.text)}</p>`
    : b.loai === 'diem' ? `<p class="d"><b>${b.so})</b> ${esc(b.text)}</p>`
    : b.loai === 'gach' ? `<p class="g">– ${esc(b.text)}</p>`
    : `<p${b.con ? ' class="c"' : ''}>${esc(b.text)}</p>`).join('');
}
const fullArticle = n => `<details class="full"><summary>Toàn văn Điều ${n}. ${esc(ART[n].tieuDe)}</summary><div class="full-body">${articleBody(ART[n])}</div></details>`;
const PDF_DL = '/docs/dieu-le-vtf-nhiem-ky-vi.pdf', PDF_QD = '/docs/qd-2-qd-bnv-phe-duyet-dieu-le.pdf';
// Moi tep PDF o Dieu le & Van ban co 2 nut: Xem (mo trong tab moi) + Tai ve (buoc tai xuong)
const attrText = t => String(t).replace(/<[^>]+>/g, '').replace(/"/g, '&quot;');
const fileBtns = (href, what) => `<span class="dl-pair"><a class="dl dl-view" href="${href}" target="_blank" rel="noopener" aria-label="Xem: ${attrText(what)}">${icon('eye')}Xem</a><a class="dl" href="${href}" download aria-label="Tải về: ${attrText(what)}">${icon('download')}Tải về</a></span>`;
const docCard = (href, title, sub) => `<div class="doc"><span class="doc-ic">${icon('file')}<small>PDF</small></span><span class="doc-t"><strong>${title}</strong><small>${sub}</small></span>${fileBtns(href, title)}</div>`;
const docCards = () => `<div class="docs">
          ${docCard(PDF_DL, 'Điều lệ (sửa đổi, bổ sung) Liên đoàn Taekwondo Việt Nam', `Đại hội nhiệm kỳ VI thông qua ngày ${DL.daiHoiThongQua.ngay} · 604 KB`)}
          ${docCard(PDF_QD, `Quyết định số ${nw(DL.pheDuyet.so)} phê duyệt Điều lệ`, `${DL.pheDuyet.coQuan}, ngày ${DL.pheDuyet.ngay} · 614 KB`)}
        </div>`;

const built = [];

// ---------------- Tin tuc (Markdown) ----------------
const NEWS_DIR = path.join(HERE, 'content', 'tin-tuc');
const news = fs.existsSync(NEWS_DIR) ? fs.readdirSync(NEWS_DIR).filter(f => f.endsWith('.md') && !f.startsWith('_')).map(f => {
  const { data, body } = parseFrontMatter(fs.readFileSync(path.join(NEWS_DIR, f), 'utf8'));
  if (data.draft === true) return null;
  if (!data.title || !/^\d{4}-\d{2}-\d{2}$/.test(String(data.date))) throw new Error(`Bài ${f}: thiếu title hoặc date (NĂM-THÁNG-NGÀY)`);
  const slug = f.replace(/\.md$/, '');
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`Bài ${f}: tên tệp chỉ dùng chữ thường không dấu, số và gạch ngang`);
  const { slug: _slug, html: _html, text: _text, ...meta } = data; // front matter khong duoc ghi de slug (da kiem tra tu ten tep)
  // anh dai dien: "anh/x.jpg" -> "/tin-tuc/anh/x.jpg"; chi nhan duong dan goc "/..." hoac https://
  let image = null;
  if (data.image) {
    image = safeUrl(String(data.image).replace(/^(\.\/)?anh\//, '/tin-tuc/anh/'));
    if (!/^(\/[^/]|https?:\/\/)/.test(image)) throw new Error(`Bài ${f}: "image" phải là /tin-tuc/anh/ten-anh.jpg hoặc https://..., đang là "${data.image}"`);
  }
  return { ...meta, slug, image, date: String(data.date), html: renderMarkdown(body, u => u), text: plainText(body) };
}).filter(Boolean).sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug)) : []; // cung ngay: theo ten tep, de thu tu khong phu thuoc he dieu hanh
if (fs.existsSync(path.join(NEWS_DIR, 'anh'))) fs.cpSync(path.join(NEWS_DIR, 'anh'), path.join(DIST, 'tin-tuc', 'anh'), { recursive: true });
const newsCard = n => `<article class="news-card">
          ${n.image ? `<a class="news-img" href="/tin-tuc/${n.slug}" tabindex="-1" aria-hidden="true"><img src="${esc(n.image)}" alt="" loading="lazy" decoding="async" width="640" height="400"></a>` : ''}
          <div class="news-body">
            <p class="news-meta">${n.category ? `<span class="tag">${esc(n.category)}</span>` : ''}<time datetime="${n.date}">${icon('calendar')}${viDate(n.date)}</time></p>
            <h3><a href="/tin-tuc/${n.slug}">${esc(n.title)}</a></h3>
            ${n.summary ? `<p>${esc(n.summary)}</p>` : ''}
          </div>
        </article>`;

// ---------------- Lich thi dau (data/lich-thi-dau.json, nam moi nhat truoc) ----------------
const LICH = LTD.lich.slice().sort((a, b) => b.nam - a.nam);
const CAP_CLS = { 'Quốc gia': 'qg', 'Quốc tế': 'qt', 'Cấp tỉnh': 'dp', 'Cấp xã': 'dp' };
// giai dia phuong (cap tinh/xa): chi thong tin chinh + link schema; sap theo ngay bat dau
const GIAI_KHAC = (LTD.giaiKhac || []).slice().sort((a, b) => a.batDau.localeCompare(b.batDau));
for (const g of GIAI_KHAC) {
  if (!CAP_CLS[g.cap] || !/^\d{4}-\d{2}-\d{2}$/.test(g.batDau) || !/^\d{4}-\d{2}-\d{2}$/.test(g.ketThuc)) throw new Error(`lich-thi-dau.json, giaiKhac "${g.id}": kiểm tra "cap", "batDau", "ketThuc"`);
  if (g.trongTai && !(g.trongTai.danhSach || []).every(t => t.tt && t.ten)) throw new Error(`lich-thi-dau.json, giaiKhac "${g.id}": mỗi trọng tài cần "tt", "ten"`);
}
for (const l of LICH) for (const g of l.giai) {
  if (!CAP_CLS[g.cap]) throw new Error(`Lịch ${l.nam}, giải ${g.tt}: "cap" phải là "Quốc gia" hoặc "Quốc tế"`);
  if (!/^\d{4}-\d{2}$/.test(g.thang)) throw new Error(`Lịch ${l.nam}, giải ${g.tt}: "thang" phải có dạng NĂM-THÁNG, vd 2027-06`);
}
// chu viet tat trong van ban (vd TTHLTTQG) -> <abbr title> cho nguoi doc va trinh doc man hinh
const withAbbr = s => Object.entries(LTD.vietTat || {}).reduce((h, [k, v]) => h.split(k).join(`<abbr title="${esc(v)}">${k}</abbr>`), esc(s));
const evId = (l, g) => `giai-${l.nam}-${g.tt}`;
const capTag = g => `<span class="cap cap-${CAP_CLS[g.cap]}">${esc(g.cap)}</span>`;
const duKien = l => l.trangThai === 'Dự kiến';
// ----- Lich nam: gop giai theo cong van ('giai') va su kien khac ('khac') thanh MOT danh sach, chia 4 nhom mau, chong trung -----
const NHOM = [
  { key: 'qg', ten: 'Giải quốc gia' },
  { key: 'vn', ten: 'Quốc tế tại Việt Nam' },
  { key: 'lh', ten: 'Hoạt động của Liên đoàn' },
  { key: 'qt', ten: 'Quốc tế ở nước ngoài' },
];
const NHOM_KEY = Object.fromEntries(NHOM.map(n => [n.ten, n.key]));
const CV_NHOM = { 'Quốc gia': 'Giải quốc gia', 'Quốc tế': 'Quốc tế tại Việt Nam' }; // giai theo cong van: cap -> nhom
const TRANG_THAI = { 'Dự kiến': 'dk', 'Theo lịch WT': 'wt', 'Chờ xác nhận': 'cx' };
const TT_ICON = { dk: 'calendar', wt: 'info', cx: 'clock' };
const noAccent = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const lichEvents = l => {
  const cv = l.giai.map((g, i) => ({ i, cv: true, htmlId: evId(l, g), nhom: CV_NHOM[g.cap], ten: g.ten, thang: g.thang, batDau: g.batDau || '', thoiGian: g.thoiGian, diaDiem: g.diaDiem, ghiChu: g.ghiChu || '', boSung: g.boSung || null, noiDung: [], trangThai: duKien(l) ? 'Dự kiến' : '', nguon: [], phanLoai: '' }));
  const khac = (l.khac || []).map((k, i) => ({ i: 100 + i, cv: false, id: k.id, htmlId: `giai-${l.nam}-${k.id}`, nhom: k.nhom, ten: k.ten, thang: k.thang, batDau: k.batDau || '', thoiGian: k.thoiGian, diaDiem: k.diaDiem || '', ghiChu: k.ghiChu || '', boSung: null, noiDung: k.noiDung || [], trangThai: k.trangThai, nguon: k.nguon || [], phanLoai: k.phanLoai || '' }));
  const all = [...cv, ...khac], seenId = new Set(), seenTen = new Set();
  for (const e of all) {
    const where = `Lịch ${l.nam}, "${e.ten}"`;
    if (!NHOM_KEY[e.nhom]) throw new Error(`${where}: "nhom" phải là một trong: ${NHOM.map(n => n.ten).join(' | ')}`);
    if (!/^\d{4}-\d{2}$/.test(e.thang) || e.thang.slice(0, 4) !== String(l.nam)) throw new Error(`${where}: "thang" phải có dạng ${l.nam}-MM`);
    if (e.batDau && (!/^\d{4}-\d{2}-\d{2}$/.test(e.batDau) || e.batDau.slice(0, 7) !== e.thang)) throw new Error(`${where}: "batDau" phải cùng tháng với "thang"`);
    if (!e.cv) {
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(e.id) || /^\d+$/.test(e.id)) throw new Error(`${where}: "id" phải là chữ thường, gạch nối, không chỉ gồm số`);
      if (!TRANG_THAI[e.trangThai]) throw new Error(`${where}: "trangThai" phải là một trong: ${Object.keys(TRANG_THAI).join(' | ')}`);
      if (!e.thoiGian || !e.nguon.length || !e.nguon.every(s => s.ten && (!s.url || /^https:\/\//.test(s.url)))) throw new Error(`${where}: cần "thoiGian" và "nguon" (mỗi nguồn có "ten"; "url" nếu có phải bắt đầu bằng https://)`);
      if (e.nhom === 'Quốc tế ở nước ngoài' && !e.phanLoai) throw new Error(`${where}: sự kiện quốc tế cần "phanLoai"`);
    }
    if (seenId.has(e.htmlId)) throw new Error(`${where}: trùng id sự kiện "${e.htmlId}"`);
    if (seenTen.has(noAccent(e.ten))) throw new Error(`${where}: trùng tên với một sự kiện khác trong lịch ${l.nam}`);
    seenId.add(e.htmlId); seenTen.add(noAccent(e.ten));
  }
  const rank = Object.fromEntries(NHOM.map((n, i) => [n.ten, i])), day = e => (e.batDau ? Number(e.batDau.slice(8, 10)) : 99);
  // theo thang, roi ngay (co ngay truoc), roi nhom (trong nuoc truoc), roi thu tu trong du lieu
  return all.sort((a, b) => a.thang.localeCompare(b.thang) || day(a) - day(b) || rank[a.nhom] - rank[b.nhom] || a.i - b.i);
};
const nguonHtml = ns => ns.map(s => (s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.ten)}${icon('external', 'ext')}</a>` : esc(s.ten))).join('; ');
const lichCard = (l, e) => {
  const k = NHOM_KEY[e.nhom], tt = TRANG_THAI[e.trangThai] || '';
  const row = (label, ic, val, cls = '') => `
                <div><dt>${icon(ic)}${label}</dt><dd${cls ? ` class="${cls}"` : ''}>${val}</dd></div>`;
  return `<li class="event ev-${k}${tt === 'cx' ? ' is-cx' : ''}" id="${e.htmlId}" data-cap="${esc(e.nhom)}"><article>
              <p class="ev-top"><span class="cap cap-g-${k}">${esc(e.nhom)}</span>${e.phanLoai ? `<span class="cap cap-sub">${esc(e.phanLoai)}</span>` : ''}${tt ? `<span class="st st-${tt}">${icon(TT_ICON[tt])}${esc(e.trangThai)}</span>` : ''}</p>
              <h4>${esc(e.ten)}</h4>
              <dl class="ev-dl">${row(`Thời gian${e.cv && duKien(l) ? ' dự kiến' : ''}`, 'calendar', `<span class="ev-when">${esc(e.thoiGian)}</span>`)}${row('Địa điểm', 'pin', e.diaDiem ? withAbbr(e.diaDiem) : '<span class="ev-tbd">Đang cập nhật</span>')}${e.noiDung.length ? row('Nội dung', 'book', `<ul class="ev-tags">${e.noiDung.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`) : ''}${e.boSung ? row(esc(e.boSung.nhan), 'info', esc(e.boSung.noiDung)) : ''}${e.ghiChu ? row('Ghi chú', 'info', esc(e.ghiChu), 'ev-note') : ''}
              </dl>${e.nguon.length ? `
              <p class="ev-src">Nguồn: ${nguonHtml(e.nguon)}</p>` : ''}
            </article></li>`;
};
const lichSource = l => `Công văn số ${nw(l.nguon.so)} ngày ${l.nguon.ngay} của ${esc(cfg.tenTiengViet)} (${esc(l.nguon.trichYeu)})`;
// noi dung mot nam trong lich: bang tong quan (so lieu + 12 thang), bo loc, dong thoi gian theo thang, chu thich, nguon
const lichNam = l => {
  const ev = lichEvents(l), months = [...new Set(ev.map(e => e.thang))];
  const stats = `<ul class="ln-stats">
          <li class="ln-tot"><b>${ev.length}</b><span>sự kiện năm ${l.nam}</span></li>${NHOM.map(n => `
          <li class="ln-${n.key}"><b>${ev.filter(e => e.nhom === n.ten).length}</b><span>${esc(n.ten)}</span></li>`).join('')}
        </ul>`;
  const strip = `<ol class="ln-months" aria-label="Các tháng trong năm ${l.nam}">${Array.from({ length: 12 }, (_, i) => {
    const m = String(i + 1).padStart(2, '0'), es = ev.filter(e => e.thang === `${l.nam}-${m}`);
    return es.length
      ? `
          <li class="ln-m" data-m="${l.nam}-${m}"><a href="#thang-${l.nam}-${m}" aria-label="Tháng ${i + 1}: ${es.length} sự kiện"><b>T${i + 1}</b><span class="ln-dots" aria-hidden="true">${es.map(e => `<i class="ln-dot ln-${NHOM_KEY[e.nhom]}"></i>`).join('')}</span><small>${es.length} sự kiện</small></a></li>`
      : `
          <li class="ln-m is-empty" data-m="${l.nam}-${m}"><span><b>T${i + 1}</b><small>Chưa có lịch</small></span></li>`;
  }).join('')}
        </ol>`;
  const tools = `<div class="cal-tools" hidden>
          <div class="seg" role="group" aria-label="Lọc theo nhóm sự kiện">
            <button type="button" data-cap="" aria-pressed="true">Tất cả</button>${NHOM.map(n => `
            <button type="button" data-cap="${esc(n.ten)}" aria-pressed="false"><i class="ln-dot ln-${n.key}" aria-hidden="true"></i>${esc(n.ten)}</button>`).join('')}
          </div>
          <p class="cal-status" role="status"></p>
        </div>`;
  const tl = `<ol class="timeline">${months.map(t => {
    const gs = ev.filter(e => e.thang === t);
    return `
          <li class="tl-month" id="thang-${l.nam}-${t.slice(5)}">
            <h3 class="tl-h"><span>Tháng ${Number(t.slice(5))}</span><small>${t.slice(0, 4)}</small><em class="tl-n">${gs.length} sự kiện</em></h3>
            <ul class="events">${gs.map(e => lichCard(l, e)).join('')}</ul>
          </li>`;
  }).join('')}
        </ol>`;
  const legend = ev.some(e => !e.cv) ? `
        <ul class="ln-legend" aria-label="Chú thích trạng thái">
          <li><span class="st st-dk">${icon('calendar')}Dự kiến</span><span>Thời gian, địa điểm theo kế hoạch của Liên đoàn, có thể điều chỉnh.</span></li>
          <li><span class="st st-wt">${icon('info')}Theo lịch WT</span><span>Ngày và nơi theo lịch sự kiện của World Taekwondo; WT có thể điều chỉnh.</span></li>
          <li><span class="st st-cx">${icon('clock')}Chờ xác nhận</span><span>Chưa có thông báo chính thức về ngày hoặc địa điểm.</span></li>
        </ul>` : '';
  const nguonKhac = (l.nguonKhac || []).length ? `
        <p class="source">${icon('book')}<span>Các mục còn lại: ${l.nguonKhac.map(s => esc(s.ten)).join('; ')}.</span></p>` : '';
  return `<div class="ln-panel">
        ${stats}
        ${strip}
      </div>
        ${tools}
        ${tl}${duKien(l) ? `
        <p class="note">${icon('info')}<span>Thời gian, địa điểm là dự kiến; kế hoạch tổ chức có thể được điều chỉnh phù hợp với tình hình thực tế.</span></p>` : ''}${legend}
        ${src(l.khac ? `Các giải tổ chức tại Việt Nam: ${lichSource(l)}` : lichSource(l))}${nguonKhac}`;
};

// ---------------- Dai hoi The thao toan quoc X (dung o trang chu, Lich thi dau, trang Dai hoi) ----------------
const telA = (ten, so, vaiTro = '') => `<li>${icon('phone')}<span><strong>${esc(ten)}</strong>${vaiTro ? ` (${esc(vaiTro)})` : ''}: <a href="tel:${esc(so.replace(/[^\d+]/g, ''))}">${esc(so)}</a></span></li>`;
const mapsUrl = q => `https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(q)}`;
const THU = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const thu = iso => THU[new Date(iso + 'T00:00:00Z').getUTCDay()];
const extA = (href, label, cls = 'btn btn-red') => `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener">${label} ${icon('external')}</a>`;
const dhRange = `${viDate(DH.batDau).slice(0, 5)}–${viDate(DH.ketThuc)}`;
const dhLive = BUILD_DATE <= DH.ketThuc; // het Dai hoi thi bo bang thong bao o trang chu
// khoa dao tao, boi duong HLV toan quoc 2026 (data/khoa-hlv-2026.json): bang thong bao o trang chu + the nhac o Lich thi dau, tu an sau ngay ket thuc
const KHN = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'khoa-hlv-2026.json'), 'utf8'));
const KH_PATH = '/khoa-hlv-2026';
const khLive = BUILD_DATE <= KHN.ketThuc;
const khRangeTop = `${viDate(KHN.batDau).slice(0, 5)}–${viDate(KHN.ketThuc)}`;
const pdfCard = (href, title, sub) => docCard(href, title, sub);
const mb = kb => `${Math.round(kb / 100) / 10} MB`;
// van ban Dai hoi theo thu tu ban hanh - dung o trang Dai hoi (Tai lieu) va trang Van ban phap ly
const dhDocCards = () => [
  pdfCard(DH.nguon.dieuLe.pdf, `Điều lệ ${esc(DH.ten)} – môn Taekwondo`, `Quyết định số ${nw(DH.nguon.dieuLe.so)} ngày ${DH.nguon.dieuLe.ngay} · kèm mẫu đăng ký · ${mb(DH.nguon.dieuLe.kb)}`),
  pdfCard(DH.banToChuc.qd.pdf, 'Quyết định thành lập Ban Tổ chức môn Taekwondo', `Số ${nw(DH.banToChuc.qd.so)} ngày ${DH.banToChuc.qd.ngay} · ${DH.banToChuc.thanhVien.length} thành viên · ${mb(DH.banToChuc.qd.kb)}`),
  pdfCard(DH.banTrongTai.qd.pdf, 'Quyết định thành lập Ban Trọng tài môn Taekwondo', `Số ${nw(DH.banTrongTai.qd.so)} ngày ${DH.banTrongTai.qd.ngay} · ${DH.banTrongTai.thanhVien.length} thành viên · ${mb(DH.banTrongTai.qd.kb)}`),
  pdfCard(DH.nguon.soTay.pdf, esc(DH.nguon.soTay.ten), `${esc(DH.nguon.soTay.coQuan)} · ${mb(DH.nguon.soTay.kb)}`),
  pdfCard(DH.nguon.huyChuong.pdf, esc(DH.nguon.huyChuong.ten), `${DH.nguon.huyChuong.trang} trang · ${mb(DH.nguon.huyChuong.kb)}`),
  pdfCard(DP.nguon.pdf, esc(DP.nguon.ten), `${DP.nguon.trang} trang · ${mb(DP.nguon.kb)}`),
  pdfCard(DH.nguon.congVan263.pdf, 'Công văn về tăng cường kỷ cương, kỷ luật thi đấu', `Số ${nw(DH.nguon.congVan263.so)} ngày ${DH.nguon.congVan263.ngay} · Tiểu ban Chuyên môn kỹ thuật · ${DH.nguon.congVan263.trang} trang · ${mb(DH.nguon.congVan263.kb)}`),
].join('\n          ');
// Cong thong tin Dai hoi (thong tin chung, lich, bang xep hang toan Dai hoi)
const CTT = DH.congThongTin;
const officialLinks = () => `<div class="card official-links"><h3>${icon('external')} Cổng thông tin Đại hội</h3>
          <p>${esc(CTT.ten)}: thông tin chung, lịch thi đấu, kết quả và bảng xếp hạng toàn Đại hội.</p>
          <div class="btns">${extA(CTT.url, 'Vào Cổng thông tin Đại hội')}</div>
          <ul class="portal-links">${CTT.trang.map(([t, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a></li>`).join('')}</ul>
        </div>`;
// danh sach trong tai cu di dieu hanh giai (neu co), thu gon trong the giai; van ban khong ghi don vi thi de trong
const evReferees = (g, id) => {
  const tt = g.trongTai;
  if (!tt?.danhSach?.length) return '';
  return `
              <details class="full ev-roster" id="${id}-trong-tai"><summary>${esc(tt.tieuDe)} (${tt.danhSach.length} người)</summary><div class="full-body">
                <table class="table roster ev-table"><thead><tr><th scope="col">TT</th><th scope="col">Họ và tên</th><th scope="col">Đơn vị</th></tr></thead><tbody>${tt.danhSach.map(t => `
                  <tr><td>${t.tt}</td><td><strong>${esc(t.ten)}</strong>${t.ghiChu ? `<small class="ev-role">${esc(t.ghiChu)}</small>` : ''}</td><td>${esc(t.donVi)}</td></tr>`).join('')}
                </tbody></table>
                <p class="ev-src">Nguồn: ${esc(tt.nguon)}</p>
              </div></details>`;
};
// the giai dia phuong: thoi gian, dia diem, hop chuyen mon, trong tai, nut schema, nguon van ban
const localCard = g => {
  const [hopNhan, ...hopNd] = g.hop.split(':');
  const id = `giai-${g.batDau.slice(0, 4)}-${g.id}`;
  return `<li class="event" id="${id}" data-cap="${esc(g.cap)}"><article>
              <p class="ev-top">${capTag(g)}</p>
              <h4>${esc(g.ten)}</h4>
              <dl class="ev-dl">
                <div><dt>${icon('calendar')}Thời gian</dt><dd>${esc(g.thoiGian)}</dd></div>
                <div><dt>${icon('pin')}Địa điểm</dt><dd>${esc(g.diaDiem)}</dd></div>
                <div><dt>${icon('users')}${esc(hopNhan.trim())}</dt><dd>${esc(hopNd.join(':').trim())}</dd></div>
              </dl>${evReferees(g, id)}
              <div class="btns ev-btns">${extA(g.schema, 'Xem schema thi đấu', 'btn btn-outline')}</div>
              <p class="ev-src">Nguồn: ${esc(g.nguon)}</p>
            </article></li>`;
};
// the Dai hoi The thao toan quoc trong lich 2026
const dhEventCard = () => `<li class="event" id="giai-${DH.batDau.slice(0, 4)}-dai-hoi-toan-quoc" data-cap="Quốc gia"><article>
              <p class="ev-top"><span class="cap cap-qg">Quốc gia</span></p>
              <h4><a href="${DH_PATH}">${esc(DH.ten)} – môn ${esc(DH.mon)}</a></h4>
              <dl class="ev-dl">
                <div><dt>${icon('calendar')}Thời gian</dt><dd>${dhRange}</dd></div>
                <div><dt>${icon('pin')}Địa điểm</dt><dd>${esc(DH.diaDiem)}</dd></div>
              </dl>
              <p class="more"><a class="ref" href="${DH_PATH}">Chương trình, check-in, nội dung, Ban Tổ chức, Ban Trọng tài</a></p>
              <p class="ev-src">Nguồn: Điều lệ môn Taekwondo ban hành kèm Quyết định số ${nw(DH.nguon.dieuLe.so)} ngày ${DH.nguon.dieuLe.ngay}</p>
            </article></li>`;
// lich nam 2026: Dai hoi + cac giai dia phuong, nhom theo thang
const lich2026 = () => {
  const items = [{ thang: DH.batDau.slice(0, 7), batDau: DH.batDau, html: dhEventCard() }, ...GIAI_KHAC.map(g => ({ thang: g.batDau.slice(0, 7), batDau: g.batDau, html: localCard(g) }))]
    .sort((a, b) => a.batDau.localeCompare(b.batDau));
  return `<ol class="timeline">${[...new Set(items.map(x => x.thang))].map(t => `
          <li class="tl-month">
            <h3 class="tl-h"><span>Tháng ${Number(t.slice(5))}</span><small>${t.slice(0, 4)}</small></h3>
            <ul class="events">${items.filter(x => x.thang === t).map(x => x.html).join('')}</ul>
          </li>`).join('')}
        </ol>`;
};

// ===== Trang chu =====
// Anh ky niem chuong do Lien doan cung cap (content/anh-goc/ky-niem-chuong-30-nam.jpg), tach 3 tam bang tools/anh-trang-chu.py (Pillow)
const KY_NIEM = '30 năm Liên đoàn Taekwondo Việt Nam (1996 – 2026)';
const TROPHY = [
  { file: 'ky-niem-chuong-10-nam', w: 380, h: 530, alt: 'Kỷ niệm chương pha lê hình giọt nước in biểu trưng 30 năm Liên đoàn Taekwondo Việt Nam 1996 – 2026, dòng chữ “Tri ân 10 năm cống hiến”, đế khắc VTF' },
  { file: 'ky-niem-chuong-20-nam', w: 518, h: 530, alt: 'Kỷ niệm chương pha lê hình thoi in biểu trưng 30 năm Liên đoàn Taekwondo Việt Nam, dòng chữ “Tôn vinh 20 năm cống hiến”, đế khắc VTF' },
  { file: 'ky-niem-chuong-30-nam', w: 529, h: 530, alt: 'Kỷ niệm chương pha lê hình bát giác in biểu trưng 30 năm Liên đoàn Taekwondo Việt Nam, dòng chữ “Vinh danh 30 năm cống hiến”, đế khắc VTF' },
];
const trophyPic = (t, big = false) => `<picture class="t${big ? ' t-big' : ''}"><source type="image/webp" srcset="/img/${t.file}.webp"><img src="/img/${t.file}.jpg" width="${t.w}" height="${t.h}" alt="${esc(t.alt)}"${big ? ' fetchpriority="high"' : ''}></picture>`;
const purposes = [
  ['users', 'Đoàn kết hội viên', 'Tập hợp, đoàn kết hội viên, hỗ trợ nhau hoạt động có hiệu quả.'],
  ['shield', 'Bảo vệ quyền lợi', 'Bảo vệ quyền và lợi ích hợp pháp của hội viên.'],
  ['calendar', 'Phát triển phong trào', 'Thúc đẩy phong trào tập luyện, thi đấu môn thể thao Taekwondo.'],
  ['book', 'Giáo dục', 'Giáo dục thể chất, rèn luyện ý chí, phẩm chất đạo đức, nâng cao sức khỏe.'],
  ['arrow-up', 'Tài năng', 'Phát triển tài năng Taekwondo, nâng cao thành tích.'],
  ['building', 'Vị thế', 'Nâng cao vị thế Taekwondo Việt Nam trong khu vực và thế giới.'],
];
{
  const m = metaFor('/');
  shell({
    file: 'index.html', path: '/', active: '/', title: 'Trang chủ', desc: m.desc, ogImage: `og-${m.og}.jpg`, topVideo: true,
    hero: `    <section class="home-hero">
      <div class="container home-hero-in">
        <div class="hh-text">
          <p class="hh-badge"><span>30 năm</span>1996 – 2026</p>
          <p class="eyebrow">${esc(cfg.tenTiengAnh)} · ${esc(cfg.tenVietTat)}</p>
          <h1>${esc(cfg.tenTiengViet)}</h1>
          <p class="lead">Tổ chức xã hội - nghề nghiệp tự nguyện của tổ chức, công dân Việt Nam hoạt động trong lĩnh vực môn thể thao Taekwondo, góp phần nâng cao thành tích và vị thế của Taekwondo Việt Nam trong khu vực và thế giới.</p>
          <div class="btns"><a class="btn btn-red" href="/gioi-thieu">Giới thiệu Liên đoàn ${icon('arrow-right')}</a><a class="btn btn-ghost" href="/dieu-le">Điều lệ nhiệm kỳ VI</a></div>
        </div>
        <figure class="hh-media">
          <div class="trophies">
            <div class="t-col">${TROPHY.slice(0, 2).map(t => trophyPic(t)).join('')}</div>
            ${trophyPic(TROPHY[2], true)}
          </div>
          <figcaption>Kỷ niệm chương tri ân, tôn vinh, vinh danh 10 – 20 – 30 năm cống hiến · ${esc(KY_NIEM)}</figcaption>
        </figure>
      </div>
    </section>`,
    // nen cac muc xen ke trang/xam tu dong (muc Tin moi chi co khi da dang tin)
    body: [
      khLive && (c => sec('khoa-hlv', 'Khóa đào tạo, bồi dưỡng HLV toàn quốc 2026', `<div class="dh-banner" data-end="${KHN.ketThuc}T23:59:59+07:00">
          <div class="dh-date"><b>${khRangeTop}</b><span>Khóa HLV toàn quốc</span></div>
          <div class="dh-text"><p><strong>${esc(KHN.diaDiem.ten)}</strong><br>${esc(KHN.diaDiem.diaChi)}</p><p>${esc(KHN.tieuDePhu)}.</p><p>Hạn đăng ký online: ${esc(KHN.dangKy.buoc[0].hanChu)}; chủ quản chốt danh sách ${esc(KHN.huongDanDangKy.buoc[4].hanChu)}.</p></div>
          <div class="btns"><a class="btn btn-red" href="${KH_PATH}">Xem thông tin khóa học ${icon('arrow-right')}</a></div>
        </div>`, '', c)),
      dhLive && (c => sec('dai-hoi', `${DH.tenNgan} – ${DH.batDau.slice(0, 4)}`, `<div class="dh-banner" data-end="${DH.ketThuc}T23:59:59+07:00">
          <div class="dh-date"><b>${dhRange}</b><span>Môn ${esc(DH.mon)}</span></div>
          <div class="dh-text"><p><strong>${esc(DH.diaDiemTen)}</strong><br>${esc(DH.diaChi)}</p><p>Check-in: ${esc(DH.checkIn.gio)}. Hạn đăng ký khung giờ check-in và email schema: ${esc(DH.schema.hanChotChu)}.</p><p>Quan trọng: đọc <a href="${DH_PATH}#phong-chong-doping">Sổ tay phòng chống doping</a> trước khi đến Đại hội.</p><p>Đường vào nhà thi đấu: xem <a href="${DH_PATH}#loi-vao-nha-thi-dau">hướng dẫn 3 lối vào</a> (video và bản đồ).</p><p>Lễ Khai mạc ngày ${viDate(DH.leKhaiMac.ngay)}: xem <a href="${DH_PATH}#le-khai-mac">lịch trình, chỗ ngồi và sơ đồ khu vực</a>.</p></div>
          <div class="btns"><a class="btn btn-red" href="${DH_PATH}">Thông tin thi đấu ${icon('arrow-right')}</a></div>
        </div>`, '', c)),
      LICH.length && (c => {
        // giai sap dien ra: giai dia phuong chua ket thuc (theo ngay build) truoc, roi lich nam moi nhat; toi da 6
        const l = LICH[0];
        const sapToi = [
          ...GIAI_KHAC.filter(g => g.ketThuc >= BUILD_DATE).map(g => ({ href: `/lich-thi-dau#giai-${g.batDau.slice(0, 4)}-${g.id}`, thang: g.batDau.slice(0, 7), ten: g.ten, g, noi: `${esc(g.noiNgan)} · <span class="nw">${esc(g.thoiGian)}</span>` })),
          ...l.giai.map(g => ({ href: `/lich-thi-dau#${evId(l, g)}`, thang: g.thang, ten: g.ten, g, noi: withAbbr(g.diaDiem) })),
        ].slice(0, 6);
        return sec('lich-thi-dau', 'Lịch thi đấu sắp tới', `<ol class="cal-mini">${sapToi.map(x => `<li><a href="${x.href}"><span class="cm-when"><b>T${Number(x.thang.slice(5))}</b><small>${x.thang.slice(0, 4)}</small></span><span class="cm-body"><strong>${esc(x.ten)}</strong><span class="cm-meta">${capTag(x.g)}<span>${x.noi}</span></span></span></a></li>`).join('')}</ol>
        <p class="more"><a class="ref" href="/lich-thi-dau">Xem lịch thi đấu đầy đủ</a></p>`, `Các giải có môn Taekwondo sắp diễn ra. Lịch năm ${l.nam} là ${duKien(l) ? 'dự kiến, ' : ''}theo Công văn số ${nw(l.nguon.so)} ngày ${l.nguon.ngay} của Liên đoàn.`, c);
      }),
      c => sec('muc-dich', 'Tôn chỉ, mục đích', `<div class="grid g3">${purposes.map(([ic, t, d]) => `<div class="card feature"><span class="feat-ic">${icon(ic)}</span><h3>${esc(t)}</h3><p>${esc(d)}</p></div>`).join('')}</div>
        <p class="more">${dieuLink(2, 'Đọc Điều 2 – Tôn chỉ, mục đích')}</p>`, `Nguyên tắc tổ chức và hoạt động: tự nguyện, tự quản; dân chủ, bình đẳng, công khai, minh bạch; tự bảo đảm kinh phí hoạt động; không vì mục đích lợi nhuận; tuân thủ Hiến pháp, pháp luật và Điều lệ Liên đoàn (${dieuLink(5)}).`, c),
      c => sec('thanh-vien', 'Thành viên của các tổ chức', `<div class="grid g4 orgs">
          <div class="org"><b>Ủy ban Olympic</b><span>Việt Nam</span></div>
          <a class="org" href="https://www.worldtaekwondo.org" target="_blank" rel="noopener"><b>WT ${icon('external', 'ext')}</b><span>Liên đoàn Taekwondo Thế giới</span></a>
          <div class="org"><b>ATU</b><span>Hiệp hội Taekwondo châu Á</span></div>
          <div class="org"><b>ATF</b><span>Liên đoàn Taekwondo các nước ASEAN</span></div>
        </div>${src(`${dieuLink(4, 'Điều 4, khoản 3')} Điều lệ`)}`, '', c),
      c => sec('co-cau', 'Cơ cấu tổ chức', `<div class="grid g4 mini-org">${blocks(14).map(b => `<a class="card" href="/co-cau-to-chuc"><span class="n">${b.so}</span><h3>${esc(b.text.replace(/\.$/, ''))}</h3></a>`).join('')}</div>
        <p class="more"><a class="ref" href="/co-cau-to-chuc">Xem sơ đồ và chức năng các cơ quan</a></p>`, '', c),
      c => sec('hoi-vien', 'Trở thành hội viên', `<div class="grid g2">
          <a class="card big" href="/hoi-vien#tieu-chuan"><h3>Hội viên tổ chức</h3><p>${esc(tidy(subOf(9, 2)[0].text, /^Hội viên tổ chức:\s*/))}</p></a>
          <a class="card big" href="/hoi-vien#tieu-chuan"><h3>Hội viên cá nhân</h3><p>${esc(tidy(subOf(9, 2)[1].text, /^Hội viên cá nhân:\s*/))}</p></a>
        </div>
        <p class="more"><a class="btn btn-red" href="/hoi-vien#thu-tuc">Thủ tục gia nhập Liên đoàn ${icon('arrow-right')}</a></p>`, '', c),
      news.length && (c => sec('tin-moi', 'Tin mới', `<div class="grid g3 news-grid">${news.slice(0, 3).map(newsCard).join('')}</div><p class="more"><a class="ref" href="/tin-tuc">Xem tất cả tin tức</a></p>`, '', c)),
      c => sec('van-ban', 'Văn bản pháp lý', docCards(), '', c),
    ].filter(Boolean).map((f, i) => f(i % 2 ? 'alt' : '')).join(''),
  });
}

// ===== Lich thi dau =====
{
  const m = metaFor('/lich-thi-dau'), crumbs = [['Lịch thi đấu', null]];
  shell({
    file: 'lich-thi-dau.html', path: '/lich-thi-dau', active: '/lich-thi-dau', title: 'Lịch thi đấu', desc: m.desc, ogImage: `og-${m.og}.jpg`, crumbs,
    hero: pageHero(crumbs, 'Lịch thi đấu', 'Các giải, kỳ thi và hoạt động của Taekwondo Việt Nam, kèm các giải quốc tế lớn trong năm; theo văn bản của Liên đoàn, Ban Tổ chức Đại hội Thể thao toàn quốc và lịch của World Taekwondo.'),
    // Dai hoi 2026 dien ra truoc lich 2027 -> dat len dau; het Dai hoi thi chuyen xuong cuoi
    body: (() => {
      const parts = [dhLive && 'dh', ...LICH, !dhLive && 'dh'].filter(Boolean);
      const nam = l => (l === 'dh' ? DH.batDau.slice(0, 4) : String(l.nam));
      const tabs = `
    <nav class="tabs" aria-label="Chọn năm"><div class="container">${parts.map(l => `<a href="#nam-${nam(l)}">Năm ${nam(l)}${l !== 'dh' && duKien(l) ? ' (dự kiến)' : ''}</a>`).join('')}</div></nav>`;
      const lead = l => (l.khac
        ? `Lịch giải đấu, kỳ thi và khóa đào tạo của Taekwondo Việt Nam năm ${l.nam}, kèm các giải quốc tế lớn ở nước ngoài. Các giải tổ chức tại Việt Nam theo Công văn số ${nw(l.nguon.so)} của Liên đoàn gửi ${esc(l.nguon.kinhGui)}.`
        : `Lịch thi đấu các giải Taekwondo quốc gia và quốc tế năm ${l.nam} Liên đoàn báo cáo ${esc(l.nguon.kinhGui)}, đề nghị tổng hợp vào Hệ thống giải thi đấu thể thao năm ${l.nam}.`);
      // Dai hoi 2026 dien ra truoc lich 2027 -> dat len dau; het Dai hoi thi chuyen xuong cuoi
      const khPromo = khLive ? `
    <div class="container kh-promo"><a class="dp-callout km-callout" href="${KH_PATH}" data-end="${KHN.ketThuc}T23:59:59+07:00">${icon('calendar')}<span><strong>Sắp diễn ra: Khóa đào tạo, bồi dưỡng HLV toàn quốc 2026 (${khRangeTop})</strong><span class="dp-co-t">${esc(KHN.tieuDePhu)}. Hạn đăng ký online: ${esc(KHN.dangKy.buoc[0].hanChu)}.</span></span>${icon('arrow-right')}</a></div>` : '';
      return khPromo + tabs + parts.map((l, i) => (l === 'dh'
        ? sec(`nam-${nam(l)}`, `Năm ${nam(l)}`, lich2026(), 'Đại hội Thể thao toàn quốc và các giải địa phương có môn Taekwondo. Mỗi giải ghi nguồn văn bản; bấm "Xem schema thi đấu" để xem sơ đồ thi đấu của giải.', i % 2 ? 'alt' : '')
        : sec(`nam-${l.nam}`, `Năm ${l.nam}${duKien(l) ? ' (dự kiến)' : ''}`, lichNam(l), lead(l), i % 2 ? 'alt' : ''))).join('');
    })(),
  });
}

// ----- bang lich check-in (khung gio, don vi, so the; khong co thong tin ca nhan) -----
const ciStatus = s => (s === 'PENDING' ? 'Chờ check-in' : /CHECK/i.test(s || '') ? 'Đã check-in' : (s || 'Đã đăng ký'));
const ciNum = v => (v == null ? '—' : String(v));
const checkInTable = () => {
  if (!CIL) return '';
  const slots = CIL.lich.filter(x => x.tt), used = slots.filter(x => x.donVi);
  const body = CIL.lich.map(x => x.nghi
    ? `<tr class="brk"><td colspan="7">${esc(x.nghi.replace(' - ', ' – '))} · Nghỉ trưa</td></tr>`
    : x.donVi
      ? `<tr><td data-label="TT">${x.tt}</td><td data-label="Giờ">${esc(x.gio)}</td><td data-label="Đơn vị"><strong>${esc(x.donVi)}</strong></td><td data-label="Thẻ quan chức, HLV">${ciNum(x.theBtcHlv)}</td><td data-label="Thẻ VĐV">${ciNum(x.theVdv)}</td><td data-label="Nội dung Quyền">${x.quyen ? esc(x.quyen) : '—'}</td><td data-label="Trạng thái"><span class="status ok">${esc(ciStatus(x.trangThai))}</span></td></tr>`
      : `<tr class="free"><td data-label="TT">${x.tt}</td><td data-label="Giờ">${esc(x.gio)}</td><td colspan="5" data-label="Trạng thái"><span class="status off">Còn trống</span></td></tr>`).join('');
  return `<h3 class="sub-h">Lịch check-in ngày ${viDate(CIL.ngay)}</h3>
        <p>Đã có <strong>${used.length}</strong> đơn vị đăng ký khung giờ, còn <strong>${slots.length - used.length}</strong> khung giờ trống (tổng ${slots.length} khung giờ). Số thẻ là số đơn vị đã khai báo; dấu "—" là đơn vị chưa khai báo.</p>
        <table class="table docs-table ci-table" data-cms-skip><caption class="sr">Lịch check-in ngày ${viDate(CIL.ngay)}: khung giờ, đơn vị đăng ký, số thẻ và trạng thái</caption><thead><tr><th scope="col">TT</th><th scope="col">Giờ</th><th scope="col">Đơn vị</th><th scope="col">Thẻ quan chức, HLV</th><th scope="col">Thẻ VĐV</th><th scope="col">Nội dung Quyền</th><th scope="col">Trạng thái</th></tr></thead><tbody>${body}</tbody></table>
        <p class="note">${icon('info')}<span>Số liệu theo bảng đăng ký của Ban Tổ chức, được cập nhật tự động (thay đổi gần nhất ${/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(CIL.layLuc || '') ? `lúc ${CIL.layLuc.slice(11)} ` : ''}ngày ${viDate(CIL.layNgay)}). Bảng chỉ hiển thị đơn vị và số thẻ; họ tên HLV, số CCCD, số điện thoại và email đăng ký không đăng công khai. Bảng cập nhật trực tiếp xem bằng nút "Xem khung giờ còn trống".</span></p>`;
};

// ===== Dai hoi The thao toan quoc lan thu X nam 2026 - mon Taekwondo (data/dai-hoi-x-2026.json) =====
// Nguon: Dieu le mon Taekwondo (QD 9/QD-BTCDHTTTQ) + So tay Check-in cua Ban To chuc; chu trich nguyen van
{
  const m = metaFor(DH_PATH), crumbs = [['Lịch thi đấu', '/lich-thi-dau'], [DH.tenNgan, null]];
  const nCaNhan = DH.doiKhangCaNhan['Nữ'].length + DH.doiKhangCaNhan['Nam'].length, nTong = nCaNhan + DH.doiKhangDongDoi.length + DH.quyen.length;
  const end = d => `${d}T23:59:59+07:00`;
  // moc thoi gian: site.js danh dau "Đã qua" / "Sắp tới" theo ngay xem trang
  // han "truoc ngay X" -> het han cuoi ngay hom truoc
  const dayBefore = d => new Date(Date.parse(d + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
  const LK = DH.leKhaiMac, SDK = LK.soDoSuKien, SSK = LK.soDoSanKhau, QD = LK.quyDinh, AP = LK.apPhich;
  const fmtSo = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const tongGhe = LK.choNgoi.khu.reduce((s, k) => s + k.ghe, 0);
  const kmFig = (h, cls = `dh-poster kd-fig km-fig${h.w === h.h ? ' km-sq' : ''}`) => `<figure class="${cls}"><a href="/img/${h.file}.webp" target="_blank" rel="noopener"><picture><img src="/img/${h.file}.webp" width="${h.w}" height="${h.h}" alt="${esc(h.alt)}" loading="lazy"></picture></a><figcaption>${esc(h.chuThich)}</figcaption></figure>`;
  const kmBar = (() => { let x = 0; return `<svg class="km-bar" viewBox="0 0 ${tongGhe} 40" preserveAspectRatio="none" role="img" aria-label="${esc('Tỷ lệ số ghế: ' + LK.choNgoi.khu.map(k => `${k.ten} ${fmtSo(k.ghe)} ghế`).join(', '))}">${LK.choNgoi.khu.map(k => { const r = `<rect class="km-f-${esc(k.mau)}" x="${x}" y="0" width="${k.ghe}" height="40"/>`; x += k.ghe; return r; }).join('')}</svg>`; })();
  const kmCallout = `<a class="dp-callout km-callout" href="#le-khai-mac" data-end="${LK.ngay}T23:59:59+07:00">${icon('calendar')}<span><strong>Sắp diễn ra: Lễ Khai mạc Đại hội, ${esc(thu(LK.ngay))} ${viDate(LK.ngay)}</strong><span class="dp-co-t">Đổi vòng tay và check-in ${esc(LK.chuongTrinh.buoc[0].gio)}; chương trình bắt đầu lúc ${esc(LK.gioBatDau)} tại ${esc(LK.diaDiemTen)}. Xem lịch trình, chỗ ngồi và sơ đồ khu vực.</span></span>${icon('arrow-right')}</a>`;
  const moc = [
    [DH.dangKy.soBo, end(dayBefore(DH.dangKy.soBo)), `Hạn đăng ký sơ bộ (trước ngày ${viDate(DH.dangKy.soBo)})`, 'Gửi Bộ môn Taekwondo, Cục Thể dục thể thao Việt Nam'],
    [DH.dangKy.chinhThuc, end(dayBefore(DH.dangKy.chinhThuc)), `Hạn đăng ký chính thức (trước ngày ${viDate(DH.dangKy.chinhThuc)})`, 'Gửi Bộ môn Taekwondo, Cục Thể dục thể thao Việt Nam'],
    [DH.schema.hanChot.slice(0, 10), `${DH.schema.hanChot}:00+07:00`, `Hạn đăng ký HLV đại diện, khung giờ check-in và 5 email truy cập schema (${DH.schema.hanChotChu})`, 'Theo biểu mẫu của Ban Tổ chức'],
    [LK.ngay, end(LK.ngay), 'Lễ Khai mạc Đại hội Thể thao toàn quốc lần thứ X – 2026', `${LK.gioBatDau} tại ${LK.diaDiemTen}; check-in ${LK.chuongTrinh.buoc[0].gio}`],
    [DH.checkIn.ngay, end(DH.checkIn.ngay), 'Check-in, nhận thẻ thi đấu, nộp nhạc quyền sáng tạo', `${DH.checkIn.gio}`],
    [DH.hopLanhDoi.ngay, end(DH.hopLanhDoi.ngay), 'Họp lãnh đội, bốc thăm xếp lịch', `${DH.hopLanhDoi.gio} ngày ${viDate(DH.hopLanhDoi.ngay)}, ${DH.hopLanhDoi.noi}`],
    ...DH.chuongTrinh.filter(d => d.ngay >= '2026-11-25').map(d => [d.ngay, end(d.ngay), d.muc.find(([, t]) => /^Thi đấu (các nội dung quyền|vòng loại|đối kháng)/.test(t))?.[1] || d.muc[0][1], '']),
  ];
  const dhLd = { '@context': 'https://schema.org', '@type': 'SportsEvent', name: `Môn ${DH.mon} – ${DH.ten}`, sport: DH.mon, startDate: DH.batDau, endDate: DH.ketThuc,
    eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode', url: abs(DH_PATH), description: m.desc,
    location: { '@type': 'Place', name: DH.diaDiemTen, address: { '@type': 'PostalAddress', streetAddress: DH.diaChi.replace(/,\s*TP\.?\s*HCM$/i, ''), addressLocality: 'Thành phố Hồ Chí Minh', addressCountry: 'VN' } },
    organizer: { '@type': 'Organization', name: `Ban Tổ chức ${DH.ten}` },
    superEvent: { '@type': 'SportsEvent', name: DH.ten, url: CTT.url } };
  const dl = DH.nguon.dieuLe, st = DH.nguon.soTay;
  const BTC = DH.banToChuc, BTT = DH.banTrongTai, nTT = BTT.thanhVien.length, KD = DH.khanDai, HC = DH.huyChuong, HN = DH.nguon.huyChuong, KC = DH.kyCuong, CV = DH.nguon.congVan263, LV = DH.loiVaoNhaThiDau, LV_MB = mb(Math.round(fs.statSync(path.join(HERE, 'src', 'video', `${LV.video.file}.mp4`)).size / 1024)), DPV = DH.dieuPhoiVdv, DPV_MB = mb(Math.round(fs.statSync(path.join(HERE, 'src', 'video', `${DPV.video.file}.mp4`)).size / 1024)), DD = DH.diemDanhUngDung;
  const demGT = g => BTT.thanhVien.filter(t => t.gioiTinh === g).length, nDonVi = new Set(BTT.thanhVien.map(t => t.donVi)).size;
  const qdSrc = q => `Quyết định số ${nw(q.so)} ngày ${q.ngay} của Trưởng Ban Tổ chức ${esc(DH.ten)}`;
  const srcDL = `Điều lệ môn Taekwondo ban hành kèm Quyết định số ${nw(dl.so)} ngày ${dl.ngay}`;
  shell({
    file: 'dai-hoi-the-thao-toan-quoc-2026.html', path: DH_PATH, active: '/lich-thi-dau', title: m.title, desc: m.desc, ogImage: `og-${m.og}.jpg`, crumbs, extraLd: [dhLd],
    hero: pageHero(crumbs, DH.ten, `Môn ${esc(DH.mon)} · ${dhRange} · ${esc(DH.diaDiem)}`),
    body: `
    <nav class="tabs" aria-label="Trong trang này"><div class="container"><a href="#tong-quan">Tổng quan</a><a class="hot" href="#ket-qua">Kết quả thi đấu</a><a href="#quy-dinh">Quy định</a><a href="#ky-cuong-thi-dau">Kỷ cương thi đấu</a><a class="hot" href="#phong-chong-doping">Phòng chống doping</a><a href="#noi-dung-thi-dau">Nội dung thi đấu</a><a href="#email-schema">Email schema</a><a href="#san-tap">Sân tập</a><a href="#le-khai-mac">Lễ Khai mạc</a><a href="#check-in">Check-in</a><a href="#nop-nhac">Nộp nhạc quyền</a><a href="#chuong-trinh">Chương trình</a><a href="#diem-danh-ung-dung">Điểm danh bằng ứng dụng</a><a href="#loi-vao-nha-thi-dau">Lối vào nhà thi đấu</a><a href="#dieu-phoi-vdv">Điều phối VĐV vào sân</a><a href="#khan-dai">Khán đài</a><a href="#trao-huy-chuong">Trao huy chương</a><a href="#ban-to-chuc-trong-tai">Ban tổ chức, trọng tài</a><a href="#tai-lieu">Tài liệu</a></div></nav>` + [
      sec('tong-quan', 'Tổng quan', `<a class="dp-callout" href="#ket-qua">${icon('check')}<span><strong>Kết quả thi đấu: đã có ${KQ.noiDung.length}/${KQ.tongNoiDung} nội dung</strong><span class="dp-co-t">Huy chương, ảnh trao giải và bảng tổng sắp huy chương, cập nhật ngày ${viDate(KQ.capNhat)}.</span></span>${icon('arrow-right')}</a>${kmCallout}<a class="dp-callout" href="#phong-chong-doping">${icon('shield')}<span><strong>Nội dung quan trọng: Sổ tay phòng chống doping – Play True</strong><span class="dp-co-t">Mọi VĐV tham dự đều có thể được kiểm tra doping “không báo trước”. HLV, VĐV đọc kỹ trước khi đến Đại hội.</span></span>${icon('arrow-right')}</a>
        <ul class="cal-stats">
          <li><b>${dhRange}</b><span>thời gian</span></li>
          <li><b>${nTong}</b><span>nội dung thi đấu</span></li>
          <li><a class="stat-link" href="#ban-to-chuc-trong-tai"><b>${nTT}</b><span>trọng tài</span></a></li>
          <li><b>WT</b><span>luật thi đấu</span></li>
        </ul>
        <h3 class="sub-h">Lộ trình theo giai đoạn</h3>
        <ol class="steps dh-flow">
          <li><b>Trước Đại hội</b><span>Đọc <a href="#quy-dinh">quy định chung</a>, <a href="#ky-cuong-thi-dau">kỷ cương, kỷ luật thi đấu</a>, <a href="#phong-chong-doping">Sổ tay phòng chống doping</a> (cần dùng thuốc thuộc Danh mục cấm: xin miễn trừ do điều trị) và <a href="#noi-dung-thi-dau">nội dung thi đấu</a>; đăng ký <a href="#email-schema">email truy cập schema</a> trước ${esc(DH.schema.hanChotChu)}; xem <a href="#san-tap">đăng ký sân tập</a>; cài ứng dụng Đại hội Thể thao X và đăng nhập để có mã QR điểm danh (xem <a href="#diem-danh-ung-dung">điểm danh bằng ứng dụng</a>).</span></li>
          <li><b>Ngày ${viDate(LK.ngay).slice(0, 5)}: Lễ Khai mạc</b><span>Khán giả xem <a href="#le-khai-mac">lịch trình, chỗ ngồi và sơ đồ khu vực Lễ Khai mạc</a> tại ${esc(LK.diaDiemTen)}: đổi vòng tay, check-in ${esc(LK.chuongTrinh.buoc[0].gio)}; chương trình bắt đầu lúc ${esc(LK.gioBatDau)}.</span></li>
          <li><b>Ngày ${viDate(DH.checkIn.ngay).slice(0, 5)}: đến Đại hội</b><span><a href="#check-in">Check-in</a> nhận thẻ thi đấu, <a href="#nop-nhac">nộp nhạc quyền sáng tạo</a> tại bàn check-in; họp lãnh đội ngày ${viDate(DH.hopLanhDoi.ngay).slice(0, 5)}.</span></li>
          <li><b>Các ngày thi đấu</b><span>Xem <a href="#chuong-trinh">chương trình theo ngày</a>, <a href="#diem-danh-ung-dung">điểm danh bằng mã QR trên ứng dụng</a>, <a href="#loi-vao-nha-thi-dau">hướng dẫn 3 lối vào nhà thi đấu</a>, <a href="#dieu-phoi-vdv">quy trình 4 bước điều phối vận động viên vào sân</a>, <a href="#khan-dai">phân khu khán đài</a>, <a href="#trao-huy-chuong">hướng dẫn trao huy chương</a>; VĐV có thể được <a href="#phong-chong-doping">kiểm tra doping “không báo trước”</a>; lưu ý quy định về <a href="#ky-cuong-thi-dau">thẻ Đại hội, rút lui, bỏ cuộc</a>.</span></li>
          <li><b>Tổ chức và tài liệu</b><span><a href="#ban-to-chuc-trong-tai">Ban Tổ chức, Ban Trọng tài</a> và <a href="#tai-lieu">tài liệu của Đại hội</a>.</span></li>
        </ol>
        <div class="grid g2">
          <div class="card"><h3>${icon('pin')} Địa điểm</h3><p><strong>${esc(DH.diaDiemTen)}</strong><br>${esc(DH.diaChi)}</p><p class="more"><a class="ref" href="${mapsUrl(DH.diaChi)}" target="_blank" rel="noopener">${icon('pin')}Xem bản đồ</a></p></div>
          <div class="card"><h3>${icon('calendar')} Đăng ký trước ${esc(DH.schema.hanChotChu)}</h3><p>Mỗi đơn vị đăng ký HLV đại diện, khung giờ check-in và 5 email truy cập hệ thống schema thi đấu theo biểu mẫu của Ban Tổ chức.</p><div class="btns">${extA(DH.lienKet.dangKy, 'Đăng ký')}${extA(DH.lienKet.khungGio, 'Xem khung giờ còn trống', 'btn btn-outline')}</div></div>
        </div>
        ${officialLinks()}
        <h3 class="sub-h">Mốc thời gian</h3>
        <ol class="ms-list">${moc.map(([d, e, t, s]) => `<li data-end="${e}"><time datetime="${d}"><b>${viDate(d).slice(0, 5)}</b><small>${thu(d)}</small></time><span class="ms-body"><strong>${esc(t)}</strong>${s ? `<small>${esc(s)}</small>` : ''}</span><span class="ms-state" aria-live="off"></span></li>`).join('')}</ol>
        ${src(`${srcDL}; ${esc(st.ten)}`)}`, `Thông tin thi đấu môn ${esc(DH.mon)} tại ${esc(DH.ten)}, theo Điều lệ môn và Sổ tay Check-in của Ban Tổ chức.`),
      sec('ket-qua', 'Kết quả thi đấu', renderKetQua({ KQ, esc, src, viDate })),
      sec('quy-dinh', 'Quy định chung', `<h3 class="sub-h">Đối tượng và điều kiện tham dự</h3>
        <ol class="numlist one">${DH.doiTuong.map(t => `<li>${esc(t)}</li>`).join('')}</ol>
        <h3 class="sub-h">Đăng ký thi đấu</h3>
        <ul class="bullets">
          <li>Đăng ký sơ bộ (số lượng tham gia): trước ngày ${viDate(DH.dangKy.soBo)}. Đăng ký chính thức: trước ngày ${viDate(DH.dangKy.chinhThuc)} (theo mẫu kèm Điều lệ).</li>
          <li>Đăng ký được gửi về: ${esc(DH.dangKy.noiNhan)}. Email: <a href="mailto:${esc(DH.dangKy.email)}">${esc(DH.dangKy.email)}</a>, số điện thoại: <a href="tel:${esc(DH.dangKy.dienThoai.replace(/\D/g, ''))}">${esc(DH.dangKy.dienThoai)}</a>.</li>
        </ul>
        <h3 class="sub-h">Kinh phí, luật thi đấu, doping</h3>
        <ul class="bullets">
          <li><strong>Kinh phí tham dự:</strong> ${esc(DH.kinhPhi)}</li>
          <li><strong>Luật thi đấu:</strong> ${esc(DH.luat)}</li>
          <li><strong>Doping:</strong> ${esc(DH.doping)} Xem <a href="#phong-chong-doping">Sổ tay phòng chống doping</a>.</li>
        </ul>
        <h3 class="sub-h">Khen thưởng và kỷ luật</h3>
        <ul class="bullets">
          <li><strong>Khen thưởng:</strong> ${esc(DH.khenThuongDieu)} ${esc(DH.khenThuong)}</li>
          <li><strong>Kỷ luật:</strong> ${esc(DH.kyLuat)} Xem <a href="#ky-cuong-thi-dau">Công văn số ${esc(CV.so)} về kỷ cương, kỷ luật thi đấu</a>.</li>
        </ul>
        <h3 class="sub-h">Giải quyết khiếu nại</h3>
        <ul class="bullets">${DH.khieuNai.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
        ${src(`${srcDL}, mục I, III, IV, VII–X`)}`, '', 'alt'),
      sec('ky-cuong-thi-dau', KC.tieuDe, `<div class="kc-doc">
          <div class="kc-no"><b>Số ${esc(CV.so)}</b><small>Hà Nội, ${esc(CV.ngay)}</small></div>
          <div class="kc-title"><strong>${esc(CV.trichYeu)}</strong><small>${esc(CV.coQuan)}</small></div>
        </div>
        <p><strong>Kính gửi:</strong> ${esc(KC.kinhGui)}</p>
        <p>${esc(KC.moDau)}</p>
        <div class="grid g2 kc-grid">${KC.muc.map((m, i) => `<div class="card kc-card${m.nhan === 'canh-bao' ? ' kc-warn' : ''}"><span class="n">0${i + 1}</span><h3>${esc(m.ten)}</h3><ul class="bullets">${m.y.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`).join('')}</div>
        <p class="note">${icon('info')}<span>${esc(KC.ketThuc)}</span></p>
        <p class="kc-sign"><span>${esc(KC.nguoiKy.chucDanh.toUpperCase())}</span><strong>${esc(KC.nguoiKy.ten)}</strong><small>${esc(KC.nguoiKy.chucVu)}</small></p>
        <p class="kc-to"><b>Nơi nhận:</b> ${KC.noiNhan.map(esc).join(' ')}</p>
        <h3 class="sub-h">Văn bản đầy đủ</h3>
        <div class="docs">${pdfCard(CV.pdf, 'Công văn về tăng cường kỷ cương, kỷ luật thi đấu', `Số ${nw(CV.so)} ngày ${CV.ngay} · ${CV.trang} trang · ${mb(CV.kb)}`)}</div>
        ${src(`Công văn số ${nw(CV.so)} ngày ${CV.ngay} của ${esc(CV.coQuan)}`)}`),
      sec('phong-chong-doping', DP.tieuDe, renderDoping({ DP, esc, icon, src, extA, pdfCard, mb, BUILD_DATE })),
      sec('noi-dung-thi-dau', `${nTong} nội dung thi đấu`, `<p>${esc(DH.doiKhangThietBi)}</p>
        <h3 class="sub-h">Đối kháng cá nhân (${nCaNhan} nội dung)</h3>
        ${Object.entries(DH.doiKhangCaNhan).map(([g, ws]) => `<div class="wc-row"><span class="wc-g">${esc(g)}</span><ul class="chips wc">${ws.map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>`).join('')}
        <h3 class="sub-h">Đối kháng đồng đội (${DH.doiKhangDongDoi.length} nội dung)</h3>
        <table class="table docs-table"><thead><tr><th scope="col">Nội dung</th><th scope="col">Thành phần</th><th scope="col">Trọng lượng</th></tr></thead><tbody>${DH.doiKhangDongDoi.map(r => `<tr><td data-label="Nội dung">${esc(r.noiDung)}</td><td data-label="Thành phần">${esc(r.thanhPhan)}</td><td data-label="Trọng lượng">${esc(r.gioiHan)}</td></tr>`).join('')}</tbody></table>
        <ul class="bullets">${DH.doiKhangDongDoiLuat.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
        <h3 class="sub-h">Quyền (${DH.quyen.length} nội dung)</h3>
        <ul class="chips">${DH.quyen.map(q => `<li>${esc(q)}${DH.quyenSoVdv[q] ? ` (${esc(DH.quyenSoVdv[q])})` : ''}</li>`).join('')}</ul>
        <h3 class="sub-h">Thể thức thi đấu</h3>
        <ul class="bullets">${DH.theThuc.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
        <h3 class="sub-h">Số nội dung mỗi đơn vị được đăng ký</h3>
        <ul class="bullets">${DH.dangKy.quyDinh.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
        ${src(`${srcDL}, mục III, V, VI`)}`),
      sec('email-schema', 'Đăng ký email truy cập schema thi đấu', `<p>${esc(DH.schema.muc[0])}</p>
        <p class="deadline">${icon('calendar')}<span>Hạn đăng ký: <strong>${esc(DH.schema.hanChotChu)}/${DH.schema.hanChot.slice(0, 4)}</strong></span></p>
        <div class="btns">${extA(DH.lienKet.dangKy, 'Bấm đăng ký tại đây')}</div>
        <p>${esc(DH.schema.muc[1])}</p>
        <ul class="contact-list">${DH.lienHeBtc.map(c => telA(c.ten, c.dienThoai)).join('')}</ul>
        ${src(esc(st.ten))}`, '', 'alt'),
      sec('san-tap', 'Đăng ký sân tập', `<div class="grid g2">
          <div class="card"><h3>${icon('pin')} Địa điểm</h3><p><strong>${esc(DH.diaDiemTen)}</strong><br>${esc(DH.diaChi)}</p></div>
          <div class="card"><h3>${icon('phone')} Liên hệ</h3><ul class="contact-list">${telA(DH.sanTap.lienHe.ten, DH.sanTap.lienHe.dienThoai, DH.sanTap.lienHe.vaiTro)}</ul></div>
        </div>
        <p class="note">${icon('info')}<span><strong>Lưu ý:</strong> ${esc(DH.sanTap.luuY)}</span></p>
        ${src(esc(st.ten))}`),
      sec('le-khai-mac', LK.tieuDe, `<div class="km-hero">
          <div class="km-date" aria-hidden="true"><span>${thu(LK.ngay)}</span><b>${viDate(LK.ngay).slice(0, 2)}</b><span>Tháng ${Number(LK.ngay.slice(5, 7))} · ${LK.ngay.slice(0, 4)}</span></div>
          <div class="km-info">
            <p class="km-eyebrow">${esc(DH.ten)}</p>
            <p class="km-big">Lễ Khai mạc chính thức · <time datetime="${LK.ngay}T${LK.gioBatDau}:00+07:00">${esc(LK.gioBatDau)}</time></p>
            <p class="km-where">${icon('pin')}<span><strong>${esc(LK.diaDiemTen)}</strong>, ${esc(LK.diaChi)}</span></p>
            <p class="km-count" data-start="${LK.ngay}T${LK.gioBatDau}:00+07:00"><span class="km-count-t">${thu(LK.ngay)}, ${viDate(LK.ngay)}</span></p>
          </div>
        </div>
        ${LK.gioiThieu.map(p => `<p>${esc(p)}</p>`).join('')}
        <ul class="lv-key km-key">
          <li><a class="lv-do" href="#khai-mac-lich-trinh"><span class="lv-n" aria-hidden="true">1</span><span><strong>Lịch trình trong ngày</strong><small>Check-in ${esc(LK.chuongTrinh.buoc[0].gio)}, khai mạc ${esc(LK.gioBatDau)}</small></span>${icon('arrow-right')}</a></li>
          <li><a class="lv-xanh" href="#khai-mac-cho-ngoi"><span class="lv-n" aria-hidden="true">2</span><span><strong>Chỗ ngồi theo thứ tự check-in</strong><small>${LK.choNgoi.khu.length} khu, ${fmtSo(tongGhe)} ghế</small></span>${icon('arrow-right')}</a></li>
          <li><a class="lv-vang" href="#khai-mac-so-do"><span class="lv-n" aria-hidden="true">3</span><span><strong>Sơ đồ khu vực</strong><small>Check-in, bãi giữ xe, sân khấu</small></span>${icon('arrow-right')}</a></li>
          <li><a class="lv-ngoc" href="#khai-mac-luu-y"><span class="lv-n" aria-hidden="true">4</span><span><strong>Lưu ý và quy định</strong><small>Vòng tay, mã QR, quy định khán giả</small></span>${icon('arrow-right')}</a></li>
        </ul>
        <p class="note">${icon('info')}<span>Đây là thông tin dành cho khán giả xem Lễ Khai mạc toàn Đại hội. Thi đấu môn ${esc(DH.mon)} diễn ra từ ${viDate(DH.batDau)} đến ${viDate(DH.ketThuc)} tại ${esc(DH.diaDiemTen)}: xem <a href="#chuong-trinh">chương trình thi đấu</a> và <a href="#khan-dai">phân khu khán đài</a>.</span></p>
        <h3 class="sub-h" id="khai-mac-lich-trinh">${esc(LK.chuongTrinh.tieuDe)}</h3>
        <ol class="km-tl">${LK.chuongTrinh.buoc.map(b => `<li class="km-${esc(b.mau)}"><time class="km-tl-t">${esc(b.gio)}</time><span class="km-tl-b"><strong>${esc(b.ten)}</strong>${b.ghiChu ? `<small>${esc(b.ghiChu)}</small>` : ''}</span></li>`).join('')}</ol>
        <h3 class="sub-h" id="khai-mac-cho-ngoi">${esc(LK.choNgoi.tieuDe)}</h3>
        <p>${esc(LK.choNgoi.moTa)}</p>
        ${kmBar}
        <ol class="km-zones">${LK.choNgoi.khu.map(k => `<li class="km-${esc(k.mau)}"><span class="km-z-n" aria-hidden="true">${k.thuTu}</span><div><strong>${esc(k.ten)}</strong><span class="km-z-ghe"><b>${fmtSo(k.ghe)}</b> ghế</span><p>${esc(k.noiDung)}</p></div></li>`).join('')}</ol>
        <p class="km-total">Tổng ${LK.choNgoi.khu.length} khu dành cho khán giả: <strong>${fmtSo(tongGhe)} ghế</strong>.</p>
        <h3 class="sub-h" id="khai-mac-so-do">${esc(SDK.tieuDe)}</h3>
        ${kmFig(SDK.hinh)}
        <div class="km-legend" role="group" aria-label="${esc(SDK.chuGiaiTieuDe)}"><strong class="km-lg-title">${esc(SDK.chuGiaiTieuDe)}</strong>${SDK.chuGiai.map(g => `<div class="km-lg"><strong class="km-lg-h">${esc(g.nhom)}</strong><ul>${g.muc.map(m => `<li><span class="km-sw km-sw-${esc(m.sw)}" aria-hidden="true"></span><span>${esc(m.ten)}</span></li>`).join('')}</ul></div>`).join('')}</div>
        <h3 class="sub-h" id="khai-mac-san-khau">${esc(SSK.tieuDe)}</h3>
        <p>${esc(SSK.moTa)}</p>
        ${kmFig(SSK.hinh)}
        <ul class="km-chips">${SSK.khu.map(k => `<li><span class="km-sw km-sw-${esc(k.sw)}" aria-hidden="true"></span>${esc(k.ten)}</li>`).join('')}</ul>
        <h3 class="sub-h" id="khai-mac-luu-y">${esc(LK.luuY.tieuDe)}</h3>
        <ul class="km-rules">${LK.luuY.muc.map(t => `<li>${icon('check')}<span>${esc(t)}</span></li>`).join('')}</ul>
        <div class="km-reg"><div><strong>${esc(QD.tieuDe)}</strong><p>${esc(QD.moTa)}</p></div>${extA(QD.url, esc(QD.nhan))}</div>
        <h3 class="sub-h" id="khai-mac-ap-phich">${esc(AP.tieuDe)}</h3>
        <div class="km-posters">${AP.hinh.map(h => kmFig(h, 'km-poster')).join('')}</div>
        <p class="note">${icon('info')}<span><strong>${esc(LK.ketThuc)}</strong></span></p>
        ${src(`Thông báo dành cho khán giả, sơ đồ khu vực sự kiện, sơ đồ khu vực sân khấu và áp phích Lễ Khai mạc ${esc(DH.ten)}; cập nhật ngày ${viDate(LK.ngayCapNhat)}`)}`),
      sec('check-in', 'Check-in và nhận thẻ thi đấu', `<p>${esc(DH.checkIn.gioiThieu)}</p>
        <div class="grid g2">
          <div class="card"><h3>${icon('calendar')} Thời gian</h3><p><strong>${esc(DH.checkIn.gio)}/${DH.checkIn.ngay.slice(0, 4)}</strong> (${thu(DH.checkIn.ngay)})</p></div>
          <div class="card"><h3>${icon('pin')} Địa điểm</h3><p><strong>${esc(DH.checkIn.phong)}</strong><br>${esc(DH.diaChi)}</p></div>
        </div>
        <ol class="steps">${DH.checkIn.quyTrinh.map(([b, s], i) => `<li><b>${esc(b)}</b><span>${esc(s)}${i === 0 ? ` <strong>Đăng ký qua biểu mẫu của Ban Tổ chức, hạn ${esc(DH.schema.hanChotChu)}.</strong>` : ''}</span></li>`).join('')}</ol>
        <p class="note">${icon('info')}<span><strong>Lưu ý:</strong> ${esc(DH.checkIn.canhBao)}</span></p>
        <p class="note">${icon('info')}<span>${esc(DH.checkIn.luuY)}</span></p>
        <h3 class="sub-h">Khung giờ check-in</h3>
        <p>${esc(DH.checkIn.khungGio)} Hạn đăng ký: <strong>${esc(DH.schema.hanChotChu)}/${DH.schema.hanChot.slice(0, 4)}</strong>.</p>
        <div class="btns">${extA(DH.lienKet.khungGio, 'Xem khung giờ còn trống', 'btn btn-outline')}${extA(DH.lienKet.dangKy, 'Đăng ký khung giờ')}</div>
        ${checkInTable()}
        <h3 class="sub-h">Thay đổi thông tin đã đăng ký</h3>
        <p>${esc(DH.checkIn.thayDoi)}</p>
        <ul class="contact-list">${DH.lienHeBtc.map(c => telA(c.ten, c.dienThoai)).join('')}</ul>
        ${src(esc(st.ten))}`, '', 'alt'),
      sec('nop-nhac', 'Nộp nhạc thi quyền sáng tạo', `<p>${esc(DH.nhac.gioiThieu)}</p>
        <table class="table kv"><tbody>${DH.nhac.muc.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table>
        ${src(esc(st.ten))}`),
      sec('chuong-trinh', 'Chương trình tổ chức thi đấu', `<figure class="dh-poster"><a href="/img/${DH.lichHinh.file}.webp" target="_blank" rel="noopener"><picture><img src="/img/${DH.lichHinh.file}.webp" width="${DH.lichHinh.w}" height="${DH.lichHinh.h}" alt="${esc(DH.lichHinh.alt)}" loading="lazy"></picture></a><figcaption>Lịch hoạt động môn Taekwondo do Ban Tổ chức Đại hội công bố (bấm vào hình để xem cỡ lớn)</figcaption></figure>
        <div class="prog">${DH.chuongTrinh.map(d => `
          <div class="prog-day${d.dieuChinh ? ' is-updated' : ''}"><h3><span>${thu(d.ngay)}</span> ${viDate(d.ngay)}${d.dieuChinh ? ' <small class="upd">Đã điều chỉnh</small>' : ''}</h3>
            <ul class="prog-items">${d.muc.map(([g, t]) => `<li><span class="pg-time">${esc(g)}</span><span>${esc(t)}</span></li>`).join('')}</ul>
          </div>`).join('')}
        </div>
        <p class="note">${icon('info')}<span>${esc(DH.dieuChinh.noiDung)} ngày ${viDate(DH.dieuChinh.ngay)}. ${esc(DH.chuongTrinhGhiChu)}. Địa điểm: ${esc(DH.diaDiem)}.</span></p>
        <p class="note">${icon('info')}<span>Xem thêm: <a href="#le-khai-mac">Lễ Khai mạc ngày ${viDate(LK.ngay).slice(0, 5)}</a> (trước ngày thi đấu đầu tiên); <a href="#diem-danh-ung-dung">điểm danh bằng mã QR trên ứng dụng</a>; <a href="#loi-vao-nha-thi-dau">hướng dẫn 3 lối vào nhà thi đấu</a>; <a href="#dieu-phoi-vdv">quy trình 4 bước điều phối vận động viên vào sân thi đấu</a>; <a href="#khan-dai">phân khu khán đài và quy định ra vào nhà thi đấu</a>; <a href="#trao-huy-chuong">hướng dẫn lễ trao huy chương</a> (lễ trao thưởng diễn ra vào cuối mỗi ngày thi đấu).</span></p>
        <h3 class="sub-h">Cân vận động viên</h3>
        <ul class="bullets">
          <li><strong>Cân kiểm tra vận động viên:</strong> ${esc(DH.can.kiemTra)}.</li>
          <li><strong>Cân chính thức:</strong> ${esc(DH.can.chinhThuc)}, tiến hành trước ngày thi đấu chính thức 01 ngày.</li>
          <li>${esc(DH.can.traoThuong)}</li>
        </ul>
        ${src(`${srcDL}; Lịch hoạt động chính thức môn Taekwondo của Ban Tổ chức Đại hội, cập nhật ngày ${viDate(DH.dieuChinh.ngay)}`)}`, '', 'alt'),
      sec('diem-danh-ung-dung', DD.tieuDe, `<h3 class="sub-h">${esc(DD.phoiHop.tieuDe)}</h3>
        ${DD.phoiHop.noiDung.map(p => `<p>${esc(p)}</p>`).join('')}
        <h3 class="sub-h">${esc(DD.dangNhap.tieuDe)}</h3>
        ${DD.dangNhap.buoc.map(t => `<article class="lv-route dv-step lv-${esc(t.mau)}" id="diem-danh-${t.so}" aria-labelledby="h-diem-danh-${t.so}">
          <div class="lv-h"><span class="lv-n" aria-hidden="true">${t.so}</span><h3 id="h-diem-danh-${t.so}">${esc(t.ten)}</h3></div>
          <div class="dv-body">${t.noiDung.map(p => `<p>${esc(p)}</p>`).join('')}</div>
          ${t.cuaHang ? `<div class="btns dd-btns">${extA(DD.ungDung.ios.url, esc(DD.ungDung.ios.nhan))}${extA(DD.ungDung.android.url, esc(DD.ungDung.android.nhan), 'btn btn-outline')}</div>` : ''}
          ${t.taiKhoan ? `<dl class="dd-cred">${t.taiKhoan.map(([k, v]) => `<div><dt>${esc(k)}:</dt> <dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
          ${t.luuY ? `<p class="note">${icon('info')}<span>${esc(t.luuY)}</span></p>` : ''}
          ${t.ghiChu ? `<p class="dd-hint">${esc(t.ghiChu)}</p>` : ''}
        </article>`).join('')}
        <h3 class="sub-h">${esc(DD.diemDanh.tieuDe)}</h3>
        <div class="dd-box">${DD.diemDanh.noiDung.map(p => `<p>${esc(p)}</p>`).join('')}</div>
        <figure class="dh-poster kd-fig dd-fig"><a href="/img/${DD.hinh.file}.webp" target="_blank" rel="noopener"><picture><img src="/img/${DD.hinh.file}.webp" width="${DD.hinh.w}" height="${DD.hinh.h}" alt="${esc(DD.hinh.alt)}" loading="lazy"></picture></a><figcaption>${esc(DD.hinh.chuThich)}</figcaption></figure>
        <p class="note">${icon('info')}<span>Xem thêm: <a href="#loi-vao-nha-thi-dau">hướng dẫn 3 lối vào nhà thi đấu</a> và <a href="#dieu-phoi-vdv">quy trình 4 bước điều phối vận động viên vào sân thi đấu</a>.</span></p>
        ${src(`Quy trình điểm danh HLV và VĐV qua ứng dụng và hình “Hướng dẫn quy trình tham gia” của ${esc(DH.ten)}; cập nhật ngày ${viDate(DD.ngayCapNhat)}`)}`),
      sec('loi-vao-nha-thi-dau', LV.tieuDe, `<p>${esc(LV.gioiThieu)}</p>
        <p class="lv-where">${icon('pin')}<span><strong>${esc(DH.diaDiemTen)}</strong>, ${esc(DH.diaChi)}</span></p>
        <ul class="lv-key">${LV.tuyen.map(t => `<li><a class="lv-${esc(t.mau)}" href="#loi-vao-${t.so}"><span class="lv-n" aria-hidden="true">${t.so}</span><span><strong>${esc(t.nhom)}</strong><small>${esc(t.nhanMau)}</small></span>${icon('arrow-right')}</a></li>`).join('')}</ul>
        <figure class="lv-video">
          <video controls preload="none" playsinline width="${LV.video.w}" height="${LV.video.h}" poster="/img/${LV.video.bia}.webp" aria-label="${esc(LV.video.ten)}"><source src="/video/${LV.video.file}.mp4" type="video/mp4"><p>Trình duyệt chưa phát được video này. <a href="/video/${LV.video.file}.mp4" download>Tải video về máy</a>.</p></video>
          <figcaption>${esc(LV.video.chuThich)} <a href="/video/${LV.video.file}.mp4" download>${icon('download')} Tải video hướng dẫn (${LV_MB})</a></figcaption>
        </figure>
        ${LV.tuyen.map(t => `<article class="lv-route lv-${esc(t.mau)}" id="loi-vao-${t.so}" aria-labelledby="h-loi-vao-${t.so}">
          <div class="lv-text">
            <div class="lv-h"><span class="lv-n" aria-hidden="true">${t.so}</span><h3 id="h-loi-vao-${t.so}">${esc(t.ten)}</h3></div>
            <p class="lv-tag"><span class="lv-arrow" aria-hidden="true">${icon('arrow-right')}</span><span>Ký hiệu: <strong>${esc(t.nhanMau)}</strong></span></p>
            <p class="lv-map">Nhãn trên bản đồ: <strong>${esc(t.nhanBanDo)}</strong></p>
            <ol class="lv-steps">${t.buoc.map(b => `<li>${esc(b)}</li>`).join('')}</ol>
          </div>
          <figure class="lv-fig"><a href="/img/${t.hinh.file}.webp" target="_blank" rel="noopener"><picture><img src="/img/${t.hinh.file}.webp" width="${t.hinh.w}" height="${t.hinh.h}" alt="${esc(t.hinh.alt)}" loading="lazy"></picture></a><figcaption>${esc(t.hinh.chuThich)}</figcaption></figure>
        </article>`).join('')}
        <div id="loi-vao-luu-y"><h3 class="sub-h">Lưu ý</h3>
        <p class="note">${icon('info')}<span><strong>${esc(KD.dungKhuVuc[0][0])}:</strong> ${esc(KD.dungKhuVuc[0][1])} Xem thêm <a href="#khan-dai">phân khu khán đài và quy định ra vào nhà thi đấu</a>.</span></p>
        <p class="note">${icon('info')}<span>Sau khi vào nhà thi đấu: xem <a href="#dieu-phoi-vdv">quy trình 4 bước điều phối vận động viên vào sân thi đấu</a> (điểm danh và xét giáp, tập kết, tiến vào sân, rời sân).</span></p>
        <p class="note">${icon('info')}<span>Tại các cửa ra vào nhà thi đấu có tình nguyện viên túc trực quét mã QR cá nhân trên ứng dụng: xem <a href="#diem-danh-ung-dung">quy trình điểm danh HLV và VĐV qua ứng dụng</a>.</span></p></div>
        ${src(`Video “${esc(LV.video.ten)}” và nội dung hướng dẫn 3 lối vào, ${esc(DH.diaDiemTen)} (${esc(DH.diaChi)}); cập nhật ngày ${viDate(LV.ngayCapNhat)}`)}`),
      sec('dieu-phoi-vdv', DPV.tieuDe, `<p>${esc(DPV.gioiThieu)}</p>
        <ul class="lv-key">${DPV.buoc.map(t => `<li><a class="lv-${esc(t.mau)}" href="#dieu-phoi-${t.so}"><span class="lv-n" aria-hidden="true">${t.so}</span><span><strong>${esc(t.ngan)}</strong><small>${esc(t.ky)}</small></span>${icon('arrow-right')}</a></li>`).join('')}</ul>
        <figure class="lv-video dv-video">
          <video controls preload="none" playsinline width="${DPV.video.w}" height="${DPV.video.h}" poster="/img/${DPV.video.bia}.webp" aria-label="${esc(DPV.video.ten)}"><source src="/video/${DPV.video.file}.mp4" type="video/mp4"><p>Trình duyệt chưa phát được video này. <a href="/video/${DPV.video.file}.mp4" download>Tải video về máy</a>.</p></video>
          <figcaption>${esc(DPV.video.chuThich)} <a href="/video/${DPV.video.file}.mp4" download>${icon('download')} Tải video hướng dẫn (${DPV_MB})</a></figcaption>
        </figure>
        ${DPV.buoc.map(t => `<article class="lv-route dv-step lv-${esc(t.mau)}" id="dieu-phoi-${t.so}" aria-labelledby="h-dieu-phoi-${t.so}">
          <div class="lv-h"><span class="lv-n" aria-hidden="true">${t.so}</span><h3 id="h-dieu-phoi-${t.so}">${esc(t.ten)}</h3></div>
          <p class="lv-tag"><span class="lv-arrow" aria-hidden="true">${icon('arrow-right')}</span><span>${esc(t.nhan)}: <strong>${esc(t.ky)}</strong></span></p>
          <div class="dv-body">${t.noiDung.map(p => `<p>${esc(p)}</p>`).join('')}</div>
        </article>`).join('')}
        <div id="dieu-phoi-can-nho"><h3 class="sub-h">Cần nhớ</h3>
        <ul class="bullets">${DPV.canNho.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
        <p class="note">${icon('info')}<span><strong>${esc(DPV.chuc)}</strong> Xem thêm <a href="#loi-vao-nha-thi-dau">hướng dẫn 3 lối vào nhà thi đấu</a> và <a href="#check-in">check-in, nhận thẻ thi đấu</a>.</span></p></div>
        ${src(`Video “${esc(DPV.video.ten)}” và nội dung hướng dẫn quy trình 4 bước điều phối vận động viên vào sân thi đấu, môn ${esc(DH.mon)}, ${esc(DH.tenNgan)}; cập nhật ngày ${viDate(DPV.ngayCapNhat)}`)}`, '', 'alt'),
      sec('khan-dai', KD.tieuDe, `<p><strong>Kính gửi:</strong></p>
        <ul class="bullets">${KD.kinhGui.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
        <p>${esc(KD.moDau)}</p>
        <ul class="kd-legend">${KD.phanKhu.map(k => `<li><span class="kd-sw ${esc(k.lop)}" aria-hidden="true"></span><span><strong>${esc(k.khan)}</strong>${esc(k.danhCho)}</span></li>`).join('')}</ul>
        ${KD.hinh.map(h => `<figure class="dh-poster kd-fig"><a href="/img/${h.file}.webp" target="_blank" rel="noopener"><picture><img src="/img/${h.file}.webp" width="${h.w}" height="${h.h}" alt="${esc(h.alt)}" loading="lazy"></picture></a><figcaption>${esc(h.chuThich)}</figcaption></figure>`).join('')}
        <h3 class="sub-h">Quy định ra vào và sử dụng chỗ ngồi</h3>
        <ul class="bullets"><li><strong>${esc(KD.loiVao.ten)}:</strong> ${esc(KD.loiVao.noiDung)} <a class="kd-more" href="#loi-vao-nha-thi-dau">Đã đăng: xem hướng dẫn 3 lối vào kèm bản đồ và video</a></li></ul>
        <h3 class="sub-h">Đúng khu vực quy định</h3>
        <ul class="bullets">${KD.dungKhuVuc.map(([k, v]) => `<li><strong>${esc(k)}:</strong> ${esc(v)}</li>`).join('')}</ul>
        <p class="note">${icon('info')}<span>${esc(KD.ketThuc)} <strong>${esc(KD.camOn)}</strong></span></p>
        <p class="note">${icon('info')}<span>Khán giả xem Lễ Khai mạc ngày ${viDate(LK.ngay).slice(0, 5)} tại ${esc(LK.diaDiemTen)}: xem <a href="#le-khai-mac">lịch trình, chỗ ngồi và sơ đồ khu vực Lễ Khai mạc</a>.</span></p>
        ${src(`Thông báo của Ban Tổ chức về phân khu khán đài và quy định ra vào nhà thi đấu, môn ${esc(DH.mon)}, ${esc(DH.tenNgan)}; đăng ngày ${viDate(KD.ngayDang)}`)}`),
      sec('trao-huy-chuong', HC.tieuDe, `<p>${esc(HC.gioiThieu)}</p>
        <figure class="dh-poster kd-fig"><a href="/img/${HC.hinh.file}.webp" target="_blank" rel="noopener"><picture><img src="/img/${HC.hinh.file}.webp" width="${HC.hinh.w}" height="${HC.hinh.h}" alt="${esc(HC.hinh.alt)}" loading="lazy"></picture></a><figcaption>${esc(HC.hinh.chuThich)}</figcaption></figure>
        <h3 class="sub-h">${esc(HC.buoc1.ten)}</h3>
        <p>${esc(HC.buoc1.moTa)}</p>
        <div class="grid g2">${HC.buoc1.nhom.map(g => `<div class="card"><h3>${esc(g.ten)}</h3><ul class="bullets">${g.y.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`).join('')}
          <div class="card"><h3>${esc(HC.buoc1.hoanTat.ten)}</h3><ul class="bullets">${HC.buoc1.hoanTat.khu.map(t => `<li>${esc(t)}</li>`).join('')}</ul><p>${esc(HC.buoc1.hoanTat.ghiChu)}</p></div>
        </div>
        <h3 class="sub-h">${esc(HC.buoc2.ten)}</h3>
        <p>${esc(HC.buoc2.moTa)}</p>
        <ol class="numlist one">${HC.buoc2.cacBuoc.map(t => `<li>${esc(t)}</li>`).join('')}</ol>
        <h3 class="sub-h">Lưu ý</h3>
        <ul class="bullets">${HC.luuY.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
        <h3 class="sub-h">Tệp hướng dẫn đầy đủ</h3>
        <div class="docs">${pdfCard(HN.pdf, esc(HN.ten), `${HN.trang} trang · ${mb(HN.kb)}`)}</div>
        ${src(`Quy trình hướng dẫn trao khen thưởng và hướng dẫn trao huy chương của ${esc(DH.ten)}; đăng ngày ${viDate(HC.ngayDang)}`)}`),
      sec('ban-to-chuc-trong-tai', 'Ban Tổ chức và Ban Trọng tài', `<h3 class="sub-h">Ban Tổ chức môn Taekwondo (${BTC.thanhVien.length} thành viên)</h3>
        <p>${esc(BTC.nhiemVu)}</p>
        <table class="table docs-table roster"><thead><tr><th scope="col">TT</th><th scope="col">Họ và tên</th><th scope="col">Đơn vị công tác</th><th scope="col">Chức vụ trong Ban Tổ chức</th></tr></thead><tbody>${BTC.thanhVien.map((t, i) => `
          <tr><td data-label="TT">${i + 1}</td><td data-label="Họ và tên"><strong>${esc(t.ten)}</strong></td><td data-label="Đơn vị">${esc(t.donVi)}</td><td data-label="Chức vụ">${esc(t.chucVu)}</td></tr>`).join('')}
        </tbody></table>
        ${src(qdSrc(BTC.qd))}
        <h3 class="sub-h">Ban Trọng tài (${nTT} thành viên)</h3>
        <p>${esc(BTT.nhiemVu)}</p>
        <ul class="cal-stats">
          <li><b>${nTT}</b><span>thành viên</span></li>
          <li><b>${demGT('Nam')}</b><span>nam</span></li>
          <li><b>${demGT('Nữ')}</b><span>nữ</span></li>
          <li><b>${nDonVi}</b><span>đơn vị cử trọng tài</span></li>
        </ul>
        <ul class="contact-list">${BTT.thanhVien.filter(t => t.chucVu !== 'Trọng tài chính').map(t => `<li>${icon('users')}<span><strong>${esc(t.ten)}</strong> (${esc(t.donVi)}): ${esc(t.chucVu)}</span></li>`).join('')}</ul>
        <details class="full roster-wrap" open><summary>Danh sách ${nTT} thành viên Ban Trọng tài</summary><div class="full-body">
          <label class="search roster-search" for="tt-q">${icon('search')}<span class="sr">Tìm trọng tài theo tên hoặc đơn vị</span><input id="tt-q" class="roster-filter" type="search" placeholder="Tìm theo tên hoặc đơn vị, ví dụ: Đồng Nai" autocomplete="off" aria-controls="tt-list" data-status="tt-status"></label>
          <p id="tt-status" class="search-status" role="status"></p>
          <table class="table docs-table roster" id="tt-list"><thead><tr><th scope="col">TT</th><th scope="col">Họ và tên</th><th scope="col">Giới tính</th><th scope="col">Đơn vị</th><th scope="col">Chức vụ</th></tr></thead><tbody>${BTT.thanhVien.map(t => `
            <tr><td data-label="TT">${t.tt}</td><td data-label="Họ và tên"><strong>${esc(t.ten)}</strong></td><td data-label="Giới tính">${esc(t.gioiTinh)}</td><td data-label="Đơn vị">${esc(t.donVi)}</td><td data-label="Chức vụ">${esc(t.chucVu)}</td></tr>`).join('')}
          </tbody></table>
        </div></details>
        ${src(`${qdSrc(BTT.qd)} (danh sách kèm theo)`)}`),
      sec('tai-lieu', 'Tài liệu', `<div class="docs">
          ${dhDocCards()}
        </div>`, '', 'alt'),
    ].map((h, i) => h.replace(/<section class="section [^"]*"/, `<section class="section ${i % 2 ? 'alt' : ''}"`)).join(''), // nen xen ke tu dong theo thu tu muc
  });
}

// ===== Khoa dao tao, boi duong HLV Taekwondo toan quoc nam 2026 (data/khoa-hlv-2026.json, Thong bao 189/TB-VTF) =====
// ten mien phu khoahlv.tkdai.vn chuyen huong (307) toi trang nay: xem vercel.json
{
  const K = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'khoa-hlv-2026.json'), 'utf8'));
  const KH_PATH = '/khoa-hlv-2026', m = metaFor(KH_PATH);
  const crumbs = [['Lịch thi đấu', '/lich-thi-dau'], ['Khóa HLV toàn quốc 2026', null]];
  const L = K.lienKet, DK = K.dangKy, VB = K.vanBan, KP = K.kinhPhi, HA = K.hinhAnh, HD = K.huongDanDangKy;
  const khRange = `${viDate(K.batDau).slice(0, 5)} – ${viDate(K.ketThuc)}`;
  const LINK_IC = { dangKy: 'file', dsKhoaHlv: 'search', dsHdkt: 'search', thi: 'book' };
  const linkCard = k => `<a class="kh-link kh-link-${k}" href="${esc(L[k].url)}" target="_blank" rel="noopener"><span class="kh-link-ic">${icon(LINK_IC[k])}</span><span class="kh-link-t"><strong>${esc(L[k].nhan)}</strong>${L[k].ghiChu ? `<small>${esc(L[k].ghiChu)}</small>` : ''}</span>${icon('external')}</a>`;
  const count = b => `<span class="kh-count" data-han="${b.han}" hidden></span>`;
  const ndItem = x => typeof x === 'string' ? `<li>${esc(x)}</li>` : `<li>${esc(x.t)}<ol class="kh-sub">${x.y.map(y => `<li>${esc(y)}</li>`).join('')}</ol></li>`;
  // moi dong cua bang lich: neu so khung gio = so noi dung = so nguoi thuc hien thi tach thanh tung buoi; khong thi giu nguyen nhom nhu van ban (vd ngay 24/12)
  const khDong = d => (d.gio.length === d.noiDung.length && d.noiDung.length === d.nguoi.length)
    ? d.gio.map((g, i) => `<li class="kh-ss"><span class="kh-t">${esc(g)}${d.online ? '<em class="kh-on">Online</em>' : ''}</span><div class="kh-b"><ul class="kh-nd">${ndItem(d.noiDung[i])}</ul><p class="kh-who">${icon('users')}<span>${esc(d.nguoi[i])}</span></p></div></li>`).join('')
    : `<li class="kh-ss kh-grp"><span class="kh-t">${d.gio.map(esc).join('<br>')}</span><div class="kh-b"><ul class="kh-nd">${d.noiDung.map(ndItem).join('')}</ul><p class="kh-who">${icon('users')}<span>${d.nguoi.map(esc).join('; ')}</span></p></div></li>`;
  const feeTable = (t, cls) => `<div class="kh-tw"><table class="table kh-fee ${cls}"><caption>${esc(t.tieuDe)}</caption><thead><tr>${t.cot.map(c => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${t.dong.map(r => `<tr>${r.map((c, i) => `<td data-label="${esc(t.cot[i])}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const evLd = { '@context': 'https://schema.org', '@type': 'EducationEvent', name: K.tieuDe, startDate: K.batDau, endDate: K.ketThuc, url: abs(KH_PATH), description: m.desc, inLanguage: 'vi-VN',
    eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: { '@type': 'Place', name: K.diaDiem.ten, address: { '@type': 'PostalAddress', streetAddress: K.diaDiem.diaChi.replace(/,\s*TP\.\s*Hồ Chí Minh$/, ''), addressLocality: 'Thành phố Hồ Chí Minh', addressCountry: 'VN' } },
    organizer: { '@id': ORG_ID } };
  shell({
    file: 'khoa-hlv-2026.html', path: KH_PATH, active: '/lich-thi-dau', title: m.title, desc: m.desc, ogImage: `og-${m.og}.jpg`, crumbs, extraLd: [evLd],
    hero: `    <section class="page-hero kh-hero">
      <div class="container">
        <nav class="crumbs" aria-label="Vị trí"><a href="/">Trang chủ</a>${crumbs.map(([t, h]) => h ? `<a href="${h}">${esc(t)}</a>` : `<span aria-current="page">${esc(t)}</span>`).join('')}</nav>
        <span class="kh-emblem"><img src="/img/vtf-30-nam-bieu-trung.webp" width="640" height="557" alt="Biểu trưng kỷ niệm 30 năm Liên đoàn Taekwondo Việt Nam (1996 – 2026)"></span>
        <p class="kh-eyebrow">${esc(K.kyNiem)}</p>
        <h1>${esc(K.tieuDe)}</h1>
        <p class="lead">${esc(K.tieuDePhu)}</p>
        <ul class="kh-facts">
          <li>${icon('calendar')}<span><strong>${khRange}</strong>${esc(K.thoiGian)}</span></li>
          <li>${icon('pin')}<span><strong>${esc(K.diaDiem.ten)}</strong>${esc(K.diaDiem.diaChi)}</span></li>
        </ul>
        <div class="btns">${extA(L.dangKy.url, esc(L.dangKy.ngan))}<a class="btn btn-ghost" href="#lich-hoat-dong">Xem lịch hoạt động</a></div>
        <p class="kh-deadline">${icon('clock')}<span>Hạn đăng ký online: <strong>${esc(DK.buoc[0].hanChu)}</strong></span>${count(DK.buoc[0])}</p>
      </div>
    </section>`,
    body: `
    <nav class="tabs" aria-label="Trong trang này"><div class="container"><a href="#tong-quan">Tổng quan</a><a href="#doi-tuong">Đối tượng, điều kiện</a><a href="#kinh-phi">Kinh phí</a><a class="hot" href="#dang-ky">Đăng ký, hồ sơ</a><a href="#lich-hoat-dong">Lịch hoạt động</a><a href="#noi-dung-khoa-hoc">Nội dung</a><a href="#giang-vien">Giảng viên</a><a href="#hinh-anh">Hình ảnh</a><a href="#van-ban">Văn bản</a></div></nav>` + [
      sec('tong-quan', 'Tổng quan', `<p class="kh-intro">${esc(VB.moDau)}</p>
        <ol class="kh-events">${K.suKien.map(s => `<li class="kh-ev"><span class="kh-ev-n" aria-hidden="true">${s.so}</span><h3>${esc(s.ten)}</h3><p class="kh-ev-d">${icon('calendar')}<span>${esc(s.moc)}</span></p><div class="kh-ev-links">${s.lienKet.length ? s.lienKet.map(k => `<a href="${esc(L[k].url)}" target="_blank" rel="noopener">${esc(L[k].ngan)}${icon('external')}</a>`).join('') : s.neo ? `<a href="${s.neo}">${esc(s.neoNhan)}${icon('arrow-right')}</a><a href="#lich-hoat-dong">Xem lịch hoạt động${icon('arrow-right')}</a>` : `<a href="#lich-hoat-dong">Xem lịch hoạt động${icon('arrow-right')}</a>`}</div></li>`).join('')}</ol>
        <figure class="kh-photo"><a href="/img/${HA.tieuBieu.file}.webp" target="_blank" rel="noopener"><picture><img src="/img/${HA.tieuBieu.file}.webp" width="${HA.tieuBieu.w}" height="${HA.tieuBieu.h}" alt="${esc(HA.tieuBieu.alt)}" loading="lazy"></picture></a><figcaption>${esc(HA.tieuBieu.chuThich)}</figcaption></figure>
        <ul class="cal-stats">
          <li><b>${khRange}</b><span>thời gian</span></li>
          <li><b>${K.suKien.length}</b><span>sự kiện chuyên môn</span></li>
          <li><b>${K.lop.length}</b><span>lớp tham dự</span></li>
          <li><b>${K.lich.length}</b><span>ngày hoạt động</span></li>
        </ul>
        <h3 class="sub-h">Tra cứu và thao tác trực tuyến</h3>
        <div class="kh-links">${['dangKy', 'dsKhoaHlv', 'dsHdkt', 'thi'].map(linkCard).join('')}</div>
        <div class="grid g2 kh-where">
          <div class="card"><h3>${icon('pin')} Địa điểm</h3><p><strong>${esc(K.diaDiem.ten)}</strong><br>${esc(K.diaDiem.diaChi)}</p><p class="more"><a class="ref" href="${mapsUrl(`${K.diaDiem.ten}, ${K.diaDiem.diaChi}`)}" target="_blank" rel="noopener">${icon('pin')}Xem bản đồ</a></p></div>
          <div class="card"><h3>${icon('phone')} ${esc(DK.hotline.nhan)}</h3><p><a class="kh-tel" href="tel:${esc(DK.hotline.so)}">${esc(DK.hotline.so)}</a> (${esc(DK.hotline.ten)})</p><p>Đăng ký online trước <strong>${esc(DK.buoc[0].hanChu)}</strong>; chủ quản chốt danh sách <strong>${esc(HD.buoc[4].hanChu)}</strong>. Xem <a href="#dang-ky">quy trình 6 bước đăng ký</a>.</p></div>
        </div>`, `Thông báo số ${esc(VB.so)} ngày ${viDate(VB.ngay)} của Liên đoàn Taekwondo Việt Nam: ${esc(K.thoiGian)}.`),
      sec('doi-tuong', 'Đối tượng và điều kiện tham dự', `<h3 class="sub-h">Đối tượng</h3>
        <ul class="bullets">${K.doiTuong.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
        <h3 class="sub-h">Điều kiện chung</h3>
        <ul class="bullets">${K.dieuKienChung.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
        <h3 class="sub-h">Điều kiện theo từng lớp</h3>
        <div class="kh-lops">${K.lop.map((l, i) => `<article class="kh-lop lv-${esc(l.mau)}" id="lop-${esc(l.id)}">
          <div class="kh-lop-h"><span class="kh-lop-n" aria-hidden="true">${i + 1}</span><h3>${esc(l.ten)}</h3></div>
          <dl class="kh-the">${l.the.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
          <p class="kh-cap">${icon('check')}<span><strong>Được cấp:</strong> ${esc(l.duocCap)}</span></p>
          <details class="kh-full"><summary>Nguyên văn quy định</summary><p>${esc(l.noiDung)}</p></details>
        </article>`).join('')}</div>
        <p class="note">${icon('info')}<span>Mọi lớp: tham dự đủ các nội dung, chương trình và vắng mặt tối đa không quá 20% tổng thời gian khóa học. Các lớp huấn luyện viên còn phải kiểm tra đạt các nội dung lý thuyết và thực hành theo quy định.</span></p>`, '', 'alt'),
      sec('kinh-phi', 'Kinh phí', `<div class="grid g2">
          <div class="card"><h3>${icon('building')} Liên đoàn Taekwondo Việt Nam</h3><p>${esc(KP.lienDoan)}</p></div>
          <div class="card"><h3>${icon('users')} Địa phương</h3><p>${esc(KP.diaPhuong)}</p></div>
        </div>
        <h3 class="sub-h">${esc(KP.khoaHoc.tieuDe)}</h3>
        ${feeTable(KP.khoaHoc, 'kh-fee-4')}
        <h3 class="sub-h">${esc(KP.thiDang.tieuDe)}</h3>
        ${feeTable(KP.thiDang, 'kh-fee-3')}`),
      sec('dang-ky', 'Đăng ký tham dự và hồ sơ', `<div class="kh-reg">
          <div class="kh-reg-t"><strong>${esc(L.dangKy.nhan)}</strong><p>${esc(L.dangKy.ghiChu)}</p></div>
          ${extA(L.dangKy.url, esc(L.dangKy.ngan))}
        </div>
        <h3 class="sub-h">Quy trình 6 bước đăng ký & hoàn tất hồ sơ tham dự</h3>
        <ol class="kh-flow">${HD.buoc.map(b => `<li><a href="#dk-b${b.so}"><span class="kh-flow-n">B${b.so}</span><strong>${esc(b.ngan)}</strong>${b.tomTat ? `<small>${esc(b.tomTat)}</small>` : ''}</a></li>`).join('')}</ol>
        <div class="kh-dks">${HD.buoc.map(b => `<article class="kh-dk" id="dk-b${b.so}" aria-labelledby="h-dk-b${b.so}">
          <div class="kh-dk-h"><span class="kh-dk-n" aria-hidden="true">${b.so}</span><div><p class="kh-dk-tag">${esc(b.nhom)}</p><h3 id="h-dk-b${b.so}">Bước ${b.so}: ${esc(b.ten)}</h3></div></div>
          <div class="kh-dk-b">
            ${b.hanChu ? `<p class="kh-han">${icon('clock')}<span>Thời hạn: <strong>${esc(b.hanChu)}</strong></span>${count(b)}</p>` : ''}
            ${b.so === 1 ? `<p class="kh-han">${icon('clock')}<span>Hạn chót đăng ký online (Thông báo ${esc(VB.so)}): <strong>${esc(DK.buoc[0].hanChu)}</strong></span>${count(DK.buoc[0])}</p>` : ''}
            ${(b.noiDung || []).map(p => `<p>${esc(p)}</p>`).join('')}
            ${b.y ? `<ul class="bullets">${b.y.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
            ${b.link ? `<div class="btns">${extA(b.link.url, esc(b.link.nhan))}</div><p class="kh-url">${esc(b.link.url)}</p>${b.link.ghiChu ? `<p class="kh-small kh-form-note">${esc(b.link.ghiChu)}</p>` : ''}` : ''}
            ${b.luuY && b.luuYTieuDe ? `<div class="kh-dk-2"><div><strong class="kh-dk-st">${esc(b.luuYTieuDe)}</strong><ul class="kh-chk">${b.luuY.map(([k, v]) => `<li>${icon('check')}<span><strong>${esc(k)}:</strong> ${esc(v)}</span></li>`).join('')}</ul>
              <div class="kh-why"><strong>${esc(b.viSao.tieuDe)}</strong>${b.viSao.noiDung.map(p => `<p>${esc(p)}</p>`).join('')}</div></div>
              <figure class="kh-dk-fig"><a href="/img/${b.hinh.file}.webp" target="_blank" rel="noopener"><img src="/img/${b.hinh.file}.webp" width="${b.hinh.w}" height="${b.hinh.h}" alt="${esc(b.hinh.alt)}" loading="lazy"></a><figcaption>${esc(b.hinh.chuThich)}</figcaption></figure></div>` : ''}
            ${b.sau ? `<div><strong class="kh-dk-st">${esc(b.sauTieuDe)}</strong><ul class="kh-chk">${b.sau.map(([k, v]) => `<li>${icon('check')}<span><strong>${esc(k)}:</strong> ${esc(v)}</span></li>`).join('')}</ul></div>` : ''}
            ${b.conTieuDe ? `<strong class="kh-dk-st">${esc(b.conTieuDe)}</strong>` : ''}
            ${b.con ? `<ol class="kh-dk-sub">${b.con.map(([k, v], i) => `<li><span class="kh-dk-sn" aria-hidden="true">${i + 1}</span><div><strong>${esc(k)}</strong><p>${esc(v)}</p></div></li>`).join('')}</ol>` : ''}
            ${b.links ? `<p class="kh-small">${esc(b.traCuu)}</p><div class="kh-links">${b.links.map(linkCard).join('')}</div>` : ''}
            ${b.hoSo ? `<div class="kh-dk-2"><div><strong class="kh-dk-st">${esc(b.hoSoTieuDe)}</strong><ul class="kh-chk">${b.hoSo.map(([k, v]) => `<li>${icon('check')}<span><strong>${esc(k)}:</strong> ${esc(v)}</span></li>`).join('')}</ul>
              <p class="note">${icon('info')}<span><strong>Lưu ý:</strong> ${esc(b.luuY)}</span></p>
              <p class="kh-dk-to">${icon('pin')}<span><strong>Nơi nhận:</strong> ${esc(b.noiNhan)}</span></p>${b.lienHe ? `<p class="kh-dk-to">${icon('phone')}<span><strong>${esc(b.lienHe.nhan)}:</strong> <a href="tel:${esc(b.lienHe.so)}">${esc(b.lienHe.soChu)}</a> (${esc(b.lienHe.ten)})</span></p>` : ''}</div>
              <div class="kh-photo-tag"><strong>${esc(b.anhTieuDe)}</strong><div class="kh-photo-back" aria-hidden="true"><span>Mặt sau ảnh 3×4</span><b>${esc(b.mauAnh)}</b></div><p>Mẫu ghi sau ảnh: <strong>${esc(b.mauAnh)}</strong></p></div></div>` : ''}
          </div>
        </article>`).join('')}</div>
        <div class="grid g2 top">
          <div class="card kh-help"><h3>${icon('phone')} ${esc(HD.hoTro.nhan)}</h3><p><a class="kh-tel" href="tel:${esc(HD.hoTro.so)}">${esc(HD.hoTro.soChu)}</a> (${esc(HD.hoTro.ten)})</p><p class="kh-small">${esc(HD.nhacNho)}.</p></div>
          <div class="card"><h3>${icon('users')} Khi đến lớp</h3><p class="kh-small"><strong>${esc(DK.mangTheo)}</strong></p><p class="kh-small">${esc(HD.ketThuc)}</p></div>
        </div>
        <h3 class="sub-h">Sau khi đăng ký</h3>
        <div class="kh-links">${['dsKhoaHlv', 'dsHdkt', 'thi'].map(linkCard).join('')}</div>
        ${src(`${esc(HD.ten)} 2026 của Liên đoàn Taekwondo Việt Nam (kèm Thông báo ${esc(VB.so)}), cập nhật trên trang ngày ${viDate(HD.capNhat)}`)}
        <h3 class="sub-h" id="thi-thang-dang">${esc(K.thiDang.tieuDe)}</h3>
        <ul class="kh-chk"><li>${icon('calendar')}<span><strong>Thời gian:</strong> ${esc(K.thiDang.thoiGian)}</span></li><li>${icon('pin')}<span><strong>Địa điểm:</strong> ${esc(K.thiDang.diaDiem)}</span></li></ul>
        <p class="kh-small">${esc(K.thiDang.luuY)}</p>
        <div class="kh-thi">${K.thiDang.ky.map(k => `<div class="kh-thi-k"><h4>${esc(k.ten)}</h4><a class="kh-link kh-link-dangKy" href="${esc(k.dangKy)}" target="_blank" rel="noopener"><span class="kh-link-ic">${icon('file')}</span><span class="kh-link-t"><strong>Đăng ký dự thi</strong></span>${icon('external')}</a><a class="kh-link" href="${esc(k.ds)}" target="_blank" rel="noopener"><span class="kh-link-ic">${icon('users')}</span><span class="kh-link-t"><strong>Danh sách và kết quả tham dự</strong></span>${icon('external')}</a></div>`).join('')}</div>
        <p class="source">${icon('book')}<span>Thông tin kỳ thi thăng 4, 5, 6 đẳng cập nhật trên trang ngày ${viDate(K.thiDang.capNhat)}</span></p>`, esc(HD.moTa) + '.', 'alt'),
      sec('lich-hoat-dong', 'Lịch hoạt động', `<p class="lv-where">${icon('pin')}<span><strong>${esc(K.diaDiem.ten)}</strong> (${esc(K.diaDiem.diaChi)})</span></p>
        <div class="kh-days">${K.lich.map(d => `<article class="kh-day" id="lich-${d.ngay.slice(8, 10)}-${d.ngay.slice(5, 7)}">
          <h3 class="kh-day-h"><b>${viDate(d.ngay).slice(0, 5)}</b> <span>${thu(d.ngay)}</span> <em>${esc(d.nhom)}</em></h3>
          <ol class="kh-ssl">${d.dong.map(khDong).join('')}</ol>
        </article>`).join('')}</div>`),
      sec('noi-dung-khoa-hoc', 'Nội dung khóa học', `<div class="grid g2 kh-nd2">
          <div class="card"><h3>${icon('book')} Lý thuyết</h3><ol class="kh-abc">${K.noiDung.lyThuyet.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>
          <div class="card"><h3>${icon('users')} Thực hành</h3><ol class="kh-abc">${K.noiDung.thucHanh.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>
        </div>`, '', 'alt'),
      sec('giang-vien', 'Giảng viên', `<div class="grid g2">
          <div class="card"><h3>Giảng viên mời</h3><ul class="bullets">${K.giangVien.moi.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>
          <div class="card"><h3>Giảng viên Liên đoàn</h3><ul class="bullets">${K.giangVien.lienDoan.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>
        </div>`),
      sec('hinh-anh', HA.tieuDe, `<div class="kh-gal">${HA.thuVien.map(h => `<figure class="kh-gal-i"><a href="/img/${h.file}.webp" target="_blank" rel="noopener"><picture><img src="/img/${h.file}.webp" width="${h.w}" height="${h.h}" alt="${esc(h.alt)}" loading="lazy"></picture></a><figcaption>${esc(h.chuThich)}</figcaption></figure>`).join('')}</div>`, esc(HA.moTa), 'alt'),
      sec('van-ban', 'Văn bản', `<article class="kh-doc">
          <p class="kh-doc-so">${esc(VB.loai)} số ${esc(VB.so)} · ${esc(VB.noiBanHanh)}, ngày ${viDate(VB.ngay)}</p>
          <h3>${VB.trichYeu.map(esc).join('<br>')}</h3>
          ${VB.canCu.map(p => `<p>${esc(p)}</p>`).join('')}
          <p>${esc(VB.moDau)}</p>
          <ol class="kh-doc-ev">${K.suKien.map(s => `<li>${esc(s.ten)}</li>`).join('')}</ol>
          <p><em>Thời gian:</em> ${esc(K.thoiGian)}<br><em>Địa điểm:</em> ${esc(K.diaDiem.ten)} (${esc(K.diaDiem.diaChi)})</p>
          ${VB.ketLuan.map(p => `<p>${esc(p)}</p>`).join('')}
          <p class="kh-sign">${esc(VB.kyThay)}<br>${esc(VB.chucVu)}<br><strong>${esc(VB.nguoiKy)}</strong></p>
          <p class="kh-small"><strong>Nơi nhận:</strong> ${VB.noiNhan.map(esc).join('; ')}.</p>
        </article>
        ${src(`Thông báo số ${esc(VB.so)} ngày ${viDate(VB.ngay)} của Liên đoàn Taekwondo Việt Nam; cập nhật trên trang ngày ${viDate(K.ngayCapNhat)}`)}`),
    ].join(''),
  });
}

// ===== Gioi thieu =====
{
  const m = metaFor('/gioi-thieu'), crumbs = [['Giới thiệu', null]];
  shell({
    file: 'gioi-thieu.html', path: '/gioi-thieu', active: '/gioi-thieu', title: 'Về Liên đoàn', desc: m.desc, ogImage: `og-${m.og}.jpg`, crumbs,
    hero: pageHero(crumbs, 'Về Liên đoàn'),
    body: [
      sec('ten-goi', 'Tên gọi, biểu tượng', `<table class="table kv"><tbody>${blocks(1).map(b => { const [k, ...v] = b.text.split(':'); return `<tr><th scope="row">${esc(k)}</th><td>${esc(v.join(':').trim())}</td></tr>`; }).join('')}</tbody></table>${src(`${dieuLink(1)} Điều lệ`)}`),
      sec('ton-chi', 'Tôn chỉ, mục đích', `<div class="quote">${blocks(2).map(b => `<p>${esc(b.text)}</p>`).join('')}</div>${src(`${dieuLink(2)} Điều lệ`)}`, '', 'alt'),
      sec('phap-ly', 'Địa vị pháp lý, trụ sở', `<div class="grid g2">${blocks(3).map(b => `<div class="card"><p>${esc(b.text)}</p></div>`).join('')}</div>${src(`${dieuLink(3)} Điều lệ`)}${cfg.diaChi ? `
        <p class="note">${icon('pin')}<span>Địa chỉ trụ sở: ${esc(cfg.diaChi)}. <a href="/lien-he">Thông tin liên hệ</a></span></p>` : ''}`),
      sec('pham-vi', 'Lĩnh vực, phạm vi hoạt động', `<div class="grid g3">${blocks(4).map(b => `<div class="card"><span class="n">${b.so}</span><p>${esc(b.text)}</p></div>`).join('')}</div>${src(`${dieuLink(4)} Điều lệ`)}`, '', 'alt'),
      sec('nguyen-tac', 'Nguyên tắc tổ chức và hoạt động', `<div class="grid g5">${blocks(5).map(b => `<div class="card num"><span class="n">${String(b.so).padStart(2, '0')}</span><h3>${esc(b.text.replace(/\.$/, ''))}</h3></div>`).join('')}</div>${src(`${dieuLink(5)} Điều lệ`)}`),
      sec('ngon-ngu', 'Ngôn ngữ', `<div class="card"><p>${esc(blocks(6)[0].text)}</p></div>${src(`${dieuLink(6)} Điều lệ`)}`, '', 'alt'),
    ].join(''),
  });
}

// ===== Quyen han, nhiem vu =====
{
  const m = metaFor('/quyen-han-nhiem-vu'), crumbs = [['Giới thiệu', '/gioi-thieu'], ['Quyền hạn và nhiệm vụ', null]];
  shell({
    file: 'quyen-han-nhiem-vu.html', path: '/quyen-han-nhiem-vu', active: '/gioi-thieu', title: 'Quyền hạn và nhiệm vụ', desc: m.desc, ogImage: `og-${m.og}.jpg`, crumbs,
    hero: pageHero(crumbs, 'Quyền hạn và nhiệm vụ'),
    body: `
    <nav class="tabs" aria-label="Trong trang này"><div class="container"><a href="#quyen-han">Quyền hạn (14)</a><a href="#nhiem-vu">Nhiệm vụ (16)</a></div></nav>` + [
      sec('quyen-han', 'Quyền hạn', ol(blocks(7).map(b => b.text)) + src(`${dieuLink(7)} Điều lệ`)),
      sec('nhiem-vu', 'Nhiệm vụ', ol(blocks(8).map(b => b.text)) + src(`${dieuLink(8)} Điều lệ`), '', 'alt'),
    ].join(''),
  });
}

// ===== Co cau to chuc =====
{
  const m = metaFor('/co-cau-to-chuc'), crumbs = [['Giới thiệu', '/gioi-thieu'], ['Cơ cấu tổ chức', null]];
  const leaders = Array.isArray(cfg.banLanhDao) && cfg.banLanhDao.length
    ? `<div class="grid g4">${cfg.banLanhDao.map(p => `<div class="card leader"><span class="role">${esc(p.chucDanh)}</span><h3>${esc(p.hoTen)}</h3></div>`).join('')}</div>`
    : `<div class="placeholder">${icon('users')}<strong>Danh sách Ban Chấp hành, Ban Thường vụ ${esc(cfg.nhiemKy)}</strong><p>Thông tin nhân sự đang được cập nhật.</p></div>`;
  const organ = (id, tit, n, facts, alt) => sec(id, tit, `${chips(facts)}${fullArticle(n)}`, '', alt ? 'alt organ' : 'organ');
  shell({
    file: 'co-cau-to-chuc.html', path: '/co-cau-to-chuc', active: '/gioi-thieu', title: 'Cơ cấu tổ chức', desc: m.desc, ogImage: `og-${m.og}.jpg`, crumbs,
    hero: pageHero(crumbs, 'Cơ cấu tổ chức'),
    body: [
      sec('so-do', 'Sơ đồ tổ chức', `<div class="tree" role="group" aria-label="Sơ đồ tổ chức Liên đoàn Taekwondo Việt Nam">
          <ul><li>
            <a href="#dai-hoi" class="node top">Đại hội<small>Cơ quan lãnh đạo cao nhất · 4 năm/lần (Điều 15)</small></a>
            <ul>
              <li>
                <a href="#ban-chap-hanh" class="node">Ban Chấp hành<small>Do Đại hội bầu · lãnh đạo giữa hai kỳ Đại hội (Điều 16)</small></a>
                <ul>
                  <li>
                    <a href="#ban-thuong-vu" class="node">Ban Thường vụ<small>Do Ban Chấp hành bầu · Chủ tịch, các Phó Chủ tịch, Tổng thư ký, một số ủy viên (Điều 17, 19, 20)</small></a>
                    <ul>
                      <li><a href="#van-phong" class="node sm">Văn phòng và các ban chức năng<small>Tham mưu, giúp việc Ban Chấp hành, Ban Thường vụ (Điều 21)</small></a></li>
                      <li><a href="#van-phong" class="node sm">Tổ chức có tư cách pháp nhân thuộc Liên đoàn<small>Ban Thường vụ quyết định thành lập theo Nghị quyết Ban Chấp hành (Điều 17, 21)</small></a></li>
                    </ul>
                  </li>
                  <li><a href="#hoi-dong-ky-thuat" class="node sm">Hội đồng kỹ thuật<small>Làm việc theo sự chỉ đạo của Ban Chấp hành (Điều 22)</small></a></li>
                </ul>
              </li>
              <li><a href="#ban-kiem-tra" class="node side">Ban Kiểm tra<small>Do Đại hội bầu · hoạt động độc lập (Điều 18)</small></a></li>
            </ul>
          </li></ul>
        </div>${src(`${dieuLink(14)}–${dieuLink(22, '22')} Điều lệ. Đường nối thể hiện quan hệ bầu cử, chỉ đạo, giúp việc theo các điều khoản ghi trong từng ô.`)}`),
      sec('lanh-dao', 'Lãnh đạo Liên đoàn', leaders, '', 'alt'),
      organ('dai-hoi', 'Đại hội', 15, ['Cơ quan lãnh đạo cao nhất; Đại hội nhiệm kỳ <b>04 năm một lần</b>', 'Đại hội bất thường khi <b>ít nhất 2/3</b> ủy viên Ban Chấp hành yêu cầu bằng văn bản hoặc <b>ít nhất 1/2</b> hội viên chính thức đề nghị', 'Tổ chức dưới hình thức Đại hội đại biểu; được tổ chức khi có <b>trên 1/2</b> đại biểu chính thức có mặt', 'Quyết định được thông qua khi <b>trên 1/2</b> đại biểu chính thức có mặt tán thành', 'Có thể tổ chức Hội nghị thường niên <b>01 năm một lần</b>']),
      organ('ban-chap-hanh', 'Ban Chấp hành', 16, ['Do Đại hội bầu trong số hội viên; nhiệm kỳ cùng nhiệm kỳ Đại hội', 'Họp <b>02 lần mỗi năm</b>; họp bất thường theo yêu cầu của Ban Thường vụ hoặc trên 2/3 ủy viên', 'Cuộc họp hợp lệ khi <b>trên 2/3</b> ủy viên dự; nghị quyết thông qua khi <b>trên 2/3</b> ủy viên dự họp tán thành', 'Bầu, miễn nhiệm Chủ tịch, các Phó Chủ tịch, Tổng thư ký, ủy viên Ban Thường vụ', 'Bầu bổ sung ủy viên Ban Chấp hành (không quá <b>1/4</b> số lượng do Đại hội quyết định) và ủy viên Ban Kiểm tra'], true),
      organ('ban-thuong-vu', 'Ban Thường vụ', 17, ['Do Ban Chấp hành bầu trong số ủy viên Ban Chấp hành', 'Gồm Chủ tịch, các Phó Chủ tịch, Tổng thư ký và một số ủy viên; <b>không quá 1/3</b> số ủy viên Ban Chấp hành', 'Họp định kỳ <b>04 tháng một lần</b>', 'Lãnh đạo hoạt động của Liên đoàn giữa hai kỳ họp Ban Chấp hành', 'Có thể cử ra Thường trực để giúp việc Ban Thường vụ']),
      organ('ban-kiem-tra', 'Ban Kiểm tra', 18, ['Do Đại hội bầu; gồm Trưởng ban, Phó trưởng ban và một số ủy viên', 'Thành viên <b>không đồng thời</b> là ủy viên Ban Chấp hành', 'Kiểm tra, giám sát việc thực hiện Điều lệ, Nghị quyết Đại hội và các quy chế', 'Xem xét, giải quyết đơn thư phản ánh, kiến nghị, khiếu nại, tố cáo', 'Hoạt động <b>độc lập</b> theo Quy chế do Ban Chấp hành ban hành'], true),
      organ('chu-tich', 'Chủ tịch, Phó Chủ tịch', 19, ['Chủ tịch là <b>người đại diện trước pháp luật</b> về mọi hoạt động của Liên đoàn', 'Chủ tịch, Phó Chủ tịch do Ban Chấp hành bầu trong số ủy viên Ban Thường vụ', 'Chủ tịch là chủ tài khoản; quyết định ban hành luật thi đấu, phê duyệt điều lệ giải theo thẩm quyền', 'Khi vắng mặt, Chủ tịch ủy quyền bằng văn bản cho một Phó Chủ tịch']),
      organ('tong-thu-ky', 'Tổng thư ký', 20, ['Do Chủ tịch giới thiệu trong số ủy viên Ban Thường vụ, được Ban Chấp hành bầu', 'Điều hành Văn phòng; không kiêm thành viên ban chức năng nào', 'Được ủy quyền thứ nhất chủ tài khoản của Liên đoàn', 'Đầu mối liên hệ với các tổ chức Taekwondo quốc tế, các liên đoàn quốc gia'], true),
      organ('van-phong', 'Văn phòng, ban chuyên môn, tổ chức có tư cách pháp nhân và chi hội', 21, ['Văn phòng là bộ phận tham mưu, giúp việc Ban Chấp hành, Ban Thường vụ và Lãnh đạo Liên đoàn', 'Các ban chuyên môn tham mưu về hoạt động chuyên môn, hoạt động theo Quy chế do Ban Chấp hành ban hành', 'Ban Thường vụ quyết định thành lập tổ chức có tư cách pháp nhân thuộc Liên đoàn theo Nghị quyết Ban Chấp hành', 'Chi hội thuộc Liên đoàn không có tư cách pháp nhân, con dấu, tài khoản riêng']),
      organ('hoi-dong-ky-thuat', 'Hội đồng kỹ thuật', 22, ['Gồm Chủ tịch, các Phó Chủ tịch (nếu có) và một số ủy viên; số lượng, cơ cấu, tiêu chuẩn thành viên do Chủ tịch Liên đoàn đề nghị, Ban Chấp hành thông qua', 'Làm việc theo chế độ tập thể, theo sự chỉ đạo của Ban Chấp hành', 'Quyết định, quản lý các nội dung quan trọng về chuyên môn kỹ thuật', 'Xây dựng kế hoạch đào tạo, bồi dưỡng trọng tài, huấn luyện viên, hướng dẫn viên <b>trình Ban Chấp hành thông qua</b>', 'Giám sát, chấm thi thăng đẳng cho các hội viên <b>theo phân công của Ban Chấp hành</b>'], true),
    ].join(''),
  });
}

// ===== Bieu mau dang ky (hoi vien, lien he, nhan tin): chi co khi website da noi may chu (data/cms.json "endpoint") =====
// Du lieu gui qua Google Apps Script (apps-script/Code.gs) vao 3 Google Sheet rieng tu. Khong co endpoint thi khong co bieu mau nao tren trang.
const FORMS_ON = !!CMS_ENDPOINT;
const vfFallback = `Nếu không gửi được, vui lòng liên hệ trực tiếp${cfg.email ? `: ${cfg.email}` : ''}${cfg.dienThoai ? ` · ${cfg.dienThoai}` : ''}.`;
const vfField = (p, { k, label, type = 'text', req, max, auto, mode, rows, full, opts }) => {
  const id = `vf-${p}-${k}`, d = ` aria-describedby="${id}-e"${req ? ' required' : ''}`;
  const ctl = type === 'area' ? `<textarea id="${id}" name="${k}" rows="${rows || 5}" maxlength="${max}"${d}></textarea>`
    : type === 'select' ? `<select id="${id}" name="${k}"${d}><option value="">Chọn…</option>${opts.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('')}</select>`
      : `<input id="${id}" name="${k}" type="${type}" maxlength="${max}"${auto ? ` autocomplete="${auto}"` : ' autocomplete="off"'}${mode ? ` inputmode="${mode}"` : ''}${d}>`;
  return `<div class="vf-row${full ? ' wide' : ''}" data-f="${k}"><label for="${id}">${esc(label)}<span class="req" aria-hidden="true"${req ? '' : ' hidden'}> *</span></label>${ctl}<p class="vf-err" id="${id}-e" hidden></p></div>`;
};
const vfRadios = (p, k, label, opts) => `<fieldset class="vf-row wide vf-radios" data-f="${k}"><legend>${esc(label)}<span class="req" aria-hidden="true"> *</span></legend><div>${opts.map(([v, t], i) => `<label class="vf-radio"><input type="radio" name="${k}" value="${v}"${i === 0 ? ' required' : ''}><span>${esc(t)}</span></label>`).join('')}</div><p class="vf-err" id="vf-${p}-${k}-e" hidden></p></fieldset>`;
const vfForm = (kind, p, fields, { consent, submit, ok, okRef }) => `
        <noscript><p class="note">${icon('info')}<span>Cần bật JavaScript để gửi biểu mẫu này. ${esc(vfFallback)}</span></p></noscript>
        <form class="vf" method="post" action="#" hidden data-vtf-form="${kind}" data-cms-skip novalidate data-ok="${esc(ok)}" data-ok-ref="${esc(okRef || ok)}" data-fallback="${esc(vfFallback)}">
          <div class="vf-grid">${fields}</div>
          <div class="vf-hp" aria-hidden="true"><label>Không điền ô này<input type="text" name="hp" tabindex="-1" autocomplete="off"></label></div>
          <div class="vf-row wide vf-consent" data-f="dongY"><label class="vf-check"><input type="checkbox" name="dongY" value="1" required aria-describedby="vf-${p}-dongY-e"><span>${consent} Xem <a href="/quyen-rieng-tu#bieu-mau">Chính sách quyền riêng tư</a>.</span></label><p class="vf-err" id="vf-${p}-dongY-e" hidden></p></div>
          <div class="vf-actions"><button class="btn btn-red" type="submit">${esc(submit)}</button></div>
          <p class="vf-status" role="status" aria-live="polite"></p>
        </form>`;
const formHoiVien = () => vfForm('hoivien', 'hv', [
  vfRadios('hv', 'loai', 'Loại hội viên', [['to-chuc', 'Hội viên tổ chức'], ['ca-nhan', 'Hội viên cá nhân']]),
  vfField('hv', { k: 'ten', label: 'Họ tên / Tên tổ chức', max: 150, auto: 'organization', req: true }),
  vfField('hv', { k: 'daiDien', label: 'Người đại diện (đối với tổ chức)', max: 120, auto: 'name' }),
  vfField('hv', { k: 'dienThoai', label: 'Số điện thoại', type: 'tel', max: 20, auto: 'tel', mode: 'tel', req: true }),
  vfField('hv', { k: 'email', label: 'Email', type: 'email', max: 120, auto: 'email', req: true }),
  vfField('hv', { k: 'tinh', label: 'Tỉnh / Thành phố', max: 80, auto: 'address-level1', req: true }),
  vfField('hv', { k: 'donVi', label: 'Đơn vị công tác / CLB', max: 150 }),
  vfField('hv', { k: 'diaChi', label: 'Địa chỉ', max: 250, auto: 'street-address', full: true }),
  vfField('hv', { k: 'ghiChu', label: 'Nội dung / Ghi chú', type: 'area', max: 1500, rows: 4, full: true }),
].join(''), {
  consent: 'Tôi đồng ý để Liên đoàn Taekwondo Việt Nam thu thập và xử lý các thông tin trên nhằm tiếp nhận đề nghị gia nhập và liên hệ lại với tôi.', submit: 'Gửi thông tin đăng ký',
  ok: 'Đã nhận thông tin đăng ký của bạn. Việc công nhận hội viên do Ban Chấp hành Liên đoàn xem xét, quyết định sau khi nộp đủ hồ sơ tại Văn phòng Liên đoàn.',
  okRef: 'Đã nhận thông tin đăng ký của bạn. Mã hồ sơ: {ref}. Việc công nhận hội viên do Ban Chấp hành Liên đoàn xem xét, quyết định sau khi nộp đủ hồ sơ tại Văn phòng Liên đoàn.',
});
const formLienHe = () => vfForm('lienhe', 'lh', [
  vfField('lh', { k: 'ten', label: 'Họ và tên', max: 120, auto: 'name', req: true }),
  vfField('lh', { k: 'email', label: 'Email', type: 'email', max: 120, auto: 'email', req: true }),
  vfField('lh', { k: 'dienThoai', label: 'Số điện thoại (không bắt buộc)', type: 'tel', max: 20, auto: 'tel', mode: 'tel' }),
  vfField('lh', { k: 'chuDe', label: 'Chủ đề', type: 'select', req: true, opts: [['hoi-vien', 'Hội viên'], ['giai-dau', 'Giải đấu, thi đẳng'], ['hop-tac', 'Hợp tác, tài trợ'], ['khac', 'Khác']] }),
  vfField('lh', { k: 'noiDung', label: 'Nội dung', type: 'area', max: 3000, rows: 6, req: true, full: true }),
].join(''), {
  consent: 'Tôi đồng ý để Liên đoàn Taekwondo Việt Nam thu thập và xử lý các thông tin trên nhằm tiếp nhận và phản hồi tin nhắn của tôi.', submit: 'Gửi tin nhắn',
  ok: 'Đã nhận tin nhắn của bạn. Cảm ơn bạn đã liên hệ Liên đoàn.', okRef: 'Đã nhận tin nhắn của bạn (mã {ref}). Cảm ơn bạn đã liên hệ Liên đoàn.',
});
const formNhanTin = () => vfForm('nhantin', 'nt', [
  vfField('nt', { k: 'email', label: 'Email', type: 'email', max: 120, auto: 'email', req: true }),
  vfField('nt', { k: 'ten', label: 'Họ và tên (không bắt buộc)', max: 120, auto: 'name' }),
].join(''), {
  consent: 'Tôi đồng ý để Liên đoàn Taekwondo Việt Nam lưu email này và dùng để gửi tin tức, thông báo của Liên đoàn. Tôi có thể rút lại đồng ý bất cứ lúc nào.', submit: 'Đăng ký nhận tin',
  ok: 'Đã ghi nhận email của bạn. Cảm ơn bạn đã đăng ký nhận tin của Liên đoàn.',
});

// ===== Hoi vien (+ Hoi dap trich tu Dieu le) =====
{
  const m = metaFor('/hoi-vien'), crumbs = [['Hội viên', null]];
  const FAQ = [
    ['Ai có thể trở thành hội viên chính thức của Liên đoàn?',
      'Công dân, tổ chức Việt Nam có đủ tiêu chuẩn, tán thành Điều lệ và tự nguyện gia nhập. Hội viên tổ chức là các liên đoàn, hiệp hội, tổ chức Taekwondo của các tỉnh, thành phố trực thuộc Trung ương và các tổ chức có hoạt động liên quan đến Taekwondo được thành lập hợp pháp. Người đại diện hội viên tổ chức phải là công dân Việt Nam. Hội viên cá nhân là công dân Việt Nam là huấn luyện viên, vận động viên và các cá nhân khác có đủ năng lực hành vi dân sự hoạt động trong lĩnh vực Taekwondo, yêu thích tập luyện, ủng hộ cho sự phát triển môn thể thao Taekwondo.', 9],
    ['Hội viên danh dự khác hội viên chính thức như thế nào?',
      'Hội viên danh dự là công dân, tổ chức Việt Nam có nhiều thành tích, công lao đóng góp cho Liên đoàn nhưng không đủ điều kiện trở thành hội viên chính thức. Hội viên danh dự có quyền và nghĩa vụ như hội viên chính thức, trừ quyền biểu quyết các vấn đề của Liên đoàn và quyền ứng cử, đề cử, bầu cử Ban lãnh đạo, Ban Kiểm tra.', [[9, 'Điều 9, khoản 1'], [10, 'Điều 10, khoản 10']]],
    ['Hồ sơ xin gia nhập gồm những gì?',
      'Hội viên tổ chức: đơn xin gia nhập; bản sao Điều lệ, quy định của tổ chức và quyết định cho phép thành lập; danh sách lãnh đạo chủ chốt và công văn cử đại diện; văn bản cam kết tuân thủ Điều lệ, Luật thi đấu và các quy định của Liên đoàn; đóng niên liễm, phí và hội phí. Hội viên cá nhân: đơn xin gia nhập; văn bản cam kết; nộp hội phí theo quy định.', 12],
    ['Nộp hồ sơ ở đâu và ai xét duyệt?',
      'Hồ sơ nộp tại Văn phòng Liên đoàn. Việc công nhận hội viên do Ban Chấp hành Liên đoàn xem xét, quyết định.', 12],
    ['Hội viên có những quyền lợi gì?',
      'Hội viên được Liên đoàn bảo vệ quyền, lợi ích hợp pháp; được cung cấp thông tin và tham gia các hoạt động của Liên đoàn; được dự Đại hội, ứng cử, đề cử, bầu cử các cơ quan, chức danh lãnh đạo và Ban Kiểm tra theo quy định của Liên đoàn (hội viên danh dự không có quyền biểu quyết, ứng cử, đề cử, bầu cử); giám sát hoạt động của Ban Chấp hành, Ban Kiểm tra; được cấp thẻ hội viên và được khen thưởng khi có thành tích xuất sắc.', 10],
    ['Hội viên có được đồng thời tham gia liên đoàn Taekwondo quốc gia khác không?',
      'Hội viên không được đồng thời là thành viên của một liên đoàn Taekwondo quốc gia khác và không được tham gia các hoạt động Taekwondo trên lãnh thổ của liên đoàn Taekwondo quốc gia khác nếu không được sự cho phép của liên đoàn quốc gia đó, Liên đoàn Taekwondo Việt Nam, Liên đoàn Taekwondo Thế giới (WT), Hiệp hội Taekwondo châu Á (ATU) và Liên đoàn Taekwondo các nước ASEAN (ATF).', 11],
    ['Khi nào hội viên bị xóa tên?',
      'Hội viên không sinh hoạt liên tục trong 06 tháng mà không có lý do chính đáng mặc nhiên bị xóa tên trong danh sách hội viên.', 13],
    ['Muốn ra khỏi Liên đoàn thì làm thế nào?',
      'Hội viên gửi đơn tới Ban Chấp hành Liên đoàn để xem xét, quyết định. Quyền và nghĩa vụ hội viên chấm dứt sau khi Ban Chấp hành thông báo chấp thuận.', 13],
  ];
  const faqLd = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };
  shell({
    file: 'hoi-vien.html', path: '/hoi-vien', active: '/hoi-vien', title: 'Hội viên', desc: m.desc, ogImage: `og-${m.og}.jpg`, crumbs, extraLd: [faqLd],
    hero: pageHero(crumbs, 'Hội viên'),
    body: `
    <nav class="tabs" aria-label="Trong trang này"><div class="container"><a href="#tieu-chuan">Tiêu chuẩn</a><a href="#quyen-nghia-vu">Quyền và nghĩa vụ</a><a href="#thu-tuc">Thủ tục gia nhập</a>${FORMS_ON ? '<a href="#dang-ky">Đăng ký</a>' : ''}<a href="#ra-khoi">Ra khỏi Liên đoàn</a><a href="#hoi-dap">Hỏi đáp</a></div></nav>` + [
      sec('tieu-chuan', 'Hội viên và tiêu chuẩn hội viên', `<div class="grid g2">
          <div class="card big"><span class="tag">Hội viên chính thức</span><p>${esc(tidy(subOf(9, 1)[0].text, /^Hội viên chính thức:\s*/))}</p></div>
          <div class="card big"><span class="tag tag-red">Hội viên danh dự</span><p>${esc(tidy(subOf(9, 1)[1].text, /^Hội viên danh dự:\s*/))}</p></div>
        </div>
        <h3 class="h3">Tiêu chuẩn hội viên chính thức</h3>
        <div class="grid g2">
          <div class="card"><h3>Hội viên tổ chức</h3><p>${esc(tidy(subOf(9, 2)[0].text, /^Hội viên tổ chức:\s*/))}</p></div>
          <div class="card"><h3>Hội viên cá nhân</h3><p>${esc(tidy(subOf(9, 2)[1].text, /^Hội viên cá nhân:\s*/))}</p></div>
        </div>${src(`${dieuLink(9)} Điều lệ`)}`),
      sec('quyen-nghia-vu', 'Quyền và nghĩa vụ của hội viên', `<div class="grid g2 top">
          <div><h3 class="h3">Quyền của hội viên</h3>${ol(blocks(10).map(b => b.text))}${src(`${dieuLink(10)} Điều lệ`)}</div>
          <div><h3 class="h3">Nghĩa vụ của hội viên</h3>${ol(blocks(11).map(b => b.text))}${src(`${dieuLink(11)} Điều lệ`)}</div>
        </div>`, '', 'alt'),
      sec('thu-tuc', 'Thủ tục gia nhập Liên đoàn', `<ol class="steps">
          <li><b>Chuẩn bị hồ sơ</b><span>Theo loại hội viên tổ chức hoặc cá nhân (bên dưới).</span></li>
          <li><b>Nộp hồ sơ</b><span>Tại Văn phòng Liên đoàn.</span></li>
          <li><b>Xét công nhận</b><span>Ban Chấp hành Liên đoàn xem xét, quyết định.</span></li>
        </ol>
        <p class="note">${icon('info')}<span>Sau khi được công nhận, hội viên có quyền được cấp thẻ hội viên của Liên đoàn (${dieuLink(10, 'Điều 10, khoản 7')}).</span></p>
        <div class="grid g2 top">
          <div class="card checklist"><h3>Hồ sơ hội viên tổ chức</h3><ul>${subOf(12, 2).map(b => `<li>${icon('check')}<span>${esc(b.text.replace(/[;.]$/, ''))}</span></li>`).join('')}</ul></div>
          <div class="card checklist"><h3>Hồ sơ hội viên cá nhân</h3><ul>${subOf(12, 3).map(b => `<li>${icon('check')}<span>${esc(b.text.replace(/[;.]$/, ''))}</span></li>`).join('')}</ul></div>
        </div>${src(`${dieuLink(12)} Điều lệ`)}`),
      FORMS_ON ? sec('dang-ky', 'Gửi thông tin đăng ký gia nhập', `<div class="vf-wrap">${formHoiVien()}</div>`, `Gửi thông tin ban đầu để Liên đoàn nắm nhu cầu gia nhập. Hồ sơ chính thức nộp tại Văn phòng Liên đoàn theo ${dieuLink(12, 'Điều 12 Điều lệ')}; việc công nhận hội viên do Ban Chấp hành Liên đoàn xem xét, quyết định.`, 'alt') : '',
      sec('ra-khoi', 'Thể thức ra khỏi Liên đoàn', `<ol class="numlist one">${blocks(13).filter(b => b.loai === 'khoan').map(b => `<li>${esc(b.text)}${b.so === '2' ? `<ul class="sublist">${subOf(13, 2).map(d => `<li><b>${d.so})</b> ${esc(d.text)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ol>${src(`${dieuLink(13)} Điều lệ`)}`, '', FORMS_ON ? '' : 'alt'),
      sec('hoi-dap', 'Hỏi đáp về hội viên', `<div class="faq">${FAQ.map(([q, a, n], i) => `<details class="faq-item"${i === 0 ? ' open' : ''}><summary>${esc(q)}</summary><div class="faq-a"><p>${esc(a)}</p><p class="faq-src">Căn cứ: ${(Array.isArray(n) ? n : [n]).map(x => Array.isArray(x) ? dieuLink(...x) : dieuLink(x)).join('; ')} Điều lệ</p></div></details>`).join('')}</div>`, 'Câu trả lời tóm lược từ Điều lệ (sửa đổi, bổ sung); khi cần căn cứ chính xác, xem điều khoản được dẫn.', FORMS_ON ? 'alt' : ''),
    ].join(''),
  });
}

// ===== Dieu le (toan van + cong cu doc) =====
{
  const m = metaFor('/dieu-le'), crumbs = [['Điều lệ & Văn bản', '/dieu-le'], ['Điều lệ Liên đoàn', null]];
  const toc = DL.chuong.map(c => `<li><a href="#chuong-${c.so}"><b>Chương ${c.so}</b> ${esc(c.tieuDe.charAt(0) + c.tieuDe.slice(1).toLowerCase())}</a><ul>${c.dieu.map(a => `<li><a href="#dieu-${a.so}">Điều ${a.so}. ${esc(a.tieuDe)}</a></li>`).join('')}</ul></li>`).join('');
  const fullText = DL.chuong.map(c => `
            <section class="chuong" id="chuong-${c.so}" aria-labelledby="h-chuong-${c.so}">
              <h2 id="h-chuong-${c.so}"><span>Chương ${c.so}</span>${esc(c.tieuDe)}</h2>
              ${c.dieu.map(a => `<article class="dieu" id="dieu-${a.so}"><div class="dieu-h"><h3><span class="dieu-t">Điều ${a.so}. ${esc(a.tieuDe)}</span></h3><button class="copy-link" type="button" data-target="dieu-${a.so}" aria-label="Sao chép liên kết tới Điều ${a.so}">${icon('link')}</button></div>${articleBody(a)}</article>`).join('\n              ')}
            </section>`).join('');
  const docLd = { '@context': 'https://schema.org', '@type': 'DigitalDocument', name: DL.ten, inLanguage: 'vi-VN', datePublished: isoDate(DL.pheDuyet.ngay), dateCreated: isoDate(DL.daiHoiThongQua.ngay), publisher: { '@id': ORG_ID }, url: abs('/dieu-le'), associatedMedia: { '@type': 'MediaObject', contentUrl: abs(PDF_DL), encodingFormat: 'application/pdf' } };
  shell({
    file: 'dieu-le.html', path: '/dieu-le', active: '/dieu-le', title: 'Điều lệ Liên đoàn', desc: m.desc, ogImage: `og-${m.og}.jpg`, crumbs, extraLd: [docLd],
    hero: pageHero(crumbs, 'Điều lệ Liên đoàn'),
    body: `
    <div class="progress" aria-hidden="true"><span></span></div>
    <section class="section">
      <div class="container">
        <div class="charter-head">
          <p class="t">ĐIỀU LỆ (SỬA ĐỔI, BỔ SUNG)<br>LIÊN ĐOÀN TAEKWONDO VIỆT NAM</p>
          <p class="s">(Phê duyệt kèm theo Quyết định số ${nw(DL.pheDuyet.so)} ngày ${DL.pheDuyet.ngay} của Bộ trưởng Bộ Nội vụ)</p>
          <ul class="meta">
            <li><b>Thông qua:</b> Đại hội nhiệm kỳ ${DL.daiHoiThongQua.nhiemKy}, ngày ${DL.daiHoiThongQua.ngay} tại ${DL.daiHoiThongQua.diaDiem}</li>
            <li><b>Hiệu lực:</b> theo Quyết định phê duyệt số ${nw(DL.pheDuyet.so)} ngày ${DL.pheDuyet.ngay}</li>
            <li><b>Thay thế:</b> Điều lệ phê duyệt kèm Quyết định số ${nw(DL.thayThe.so)} ngày ${DL.thayThe.ngay}</li>
          </ul>
          ${docCards()}
        </div>
        <div class="charter-tools" role="search">
          <label class="search" for="dl-q">${icon('search')}<span class="sr">Tìm trong Điều lệ</span><input id="dl-q" type="search" placeholder="Tìm trong Điều lệ, ví dụ: hội phí, Ban Kiểm tra, ho so…" autocomplete="off" enterkeyhint="search"></label>
          <p class="search-status" id="dl-status" role="status" aria-live="polite"></p>
          <button class="btn btn-outline print-btn" type="button">${icon('printer')}In Điều lệ</button>
        </div>
        <div class="charter">
          <details class="toc" open><summary class="toc-h">Mục lục</summary><ul>${toc}</ul></details><script>if(innerWidth<=1024)document.currentScript.previousElementSibling.removeAttribute('open')</script>
          <div class="charter-body">${fullText}
            <p class="no-result" hidden>${icon('search')}Không tìm thấy nội dung phù hợp. Thử từ khóa khác hoặc gõ không dấu.</p>
          </div>
        </div>
      </div>
    </section>`,
  });
}

// ===== Van ban phap ly =====
{
  const m = metaFor('/van-ban'), crumbs = [['Điều lệ & Văn bản', '/dieu-le'], ['Văn bản pháp lý', null]];
  const td = (label, v) => `<td data-label="${label}">${v}</td>`;
  // Van ban quan ly nha nuoc ve the duc the thao + quy dinh chuyen mon (data/van-ban-qlnn.json; PDF o data/docs). Kiem tra chat de khong dang trung / thieu tep.
  const VBQ = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'van-ban-qlnn.json'), 'utf8')).vanBan;
  const docHash = new Map(), seenSo = new Set();
  for (const f of fs.readdirSync(path.join(HERE, 'data', 'docs'))) {
    const h = crypto.createHash('sha256').update(fs.readFileSync(path.join(HERE, 'data', 'docs', f))).digest('hex');
    if (docHash.has(h)) throw new Error(`data/docs: hai tệp giống hệt nhau "${docHash.get(h)}" và "${f}" (văn bản bị đăng trùng)`);
    docHash.set(h, f);
  }
  for (const v of VBQ) {
    const f = path.join(HERE, 'data', 'docs', String(v.pdf));
    if (!v.so || !/^\d{4}-\d{2}-\d{2}$/.test(v.ngay) || !v.trichYeu || !v.coQuan || !/^[a-z0-9-]+\.pdf$/.test(v.pdf) || !fs.existsSync(f) || !Number.isInteger(v.trang) || v.trang < 1)
      throw new Error(`data/van-ban-qlnn.json: kiểm tra mục "${v.so}" (số, ngày yyyy-mm-dd, trích yếu, cơ quan, tệp PDF có trong data/docs, số trang)`);
    if (seenSo.has(v.so)) throw new Error(`data/van-ban-qlnn.json: trùng văn bản "${v.so}"`);
    seenSo.add(v.so); v.bytes = fs.statSync(f).size;
  }
  const fsz = b => (b >= 1048576 ? `${Math.round(b / 104857.6) / 10} MB` : `${Math.round(b / 1024)} KB`);
  const vbqRows = VBQ.map(v => `<tr>${td('Số, ký hiệu', v.so.length <= 22 ? nw(v.so) : esc(v.so))}${td('Ngày', viDate(v.ngay))}${td('Trích yếu', `${esc(v.trichYeu)}${v.ghiChu ? `<br><small>${esc(v.ghiChu)}</small>` : ''}`)}${td('Cơ quan', esc(v.coQuan))}${td('Tệp', `${fileBtns('/docs/' + esc(v.pdf), esc(v.so))}<br><small class="nw">${v.trang} trang · ${fsz(v.bytes)}</small>`)}</tr>`).join('\n          ');
  shell({
    file: 'van-ban.html', path: '/van-ban', active: '/dieu-le', title: 'Văn bản pháp lý', desc: m.desc, ogImage: `og-${m.og}.jpg`, crumbs,
    hero: pageHero(crumbs, 'Văn bản pháp lý'),
    body: [
      sec('danh-sach', 'Danh sách văn bản', `<table class="table docs-table"><thead><tr><th scope="col">Số, ký hiệu</th><th scope="col">Ngày</th><th scope="col">Trích yếu</th><th scope="col">Cơ quan</th><th scope="col">Hiệu lực</th><th scope="col">Tệp</th></tr></thead><tbody>
          <tr>${td('Số, ký hiệu', nw(DL.pheDuyet.so))}${td('Ngày', DL.pheDuyet.ngay)}${td('Trích yếu', 'Quyết định về việc phê duyệt Điều lệ (sửa đổi, bổ sung) Liên đoàn Taekwondo Việt Nam')}${td('Cơ quan', 'Bộ Nội vụ')}${td('Hiệu lực', '<span class="status ok">Còn hiệu lực</span>')}${td('Tệp', fileBtns(PDF_QD, `Quyết định số ${DL.pheDuyet.so}`))}</tr>
          <tr>${td('Số, ký hiệu', 'Điều lệ')}${td('Ngày', DL.daiHoiThongQua.ngay)}${td('Trích yếu', `Điều lệ (sửa đổi, bổ sung) Liên đoàn Taekwondo Việt Nam – Đại hội nhiệm kỳ ${DL.daiHoiThongQua.nhiemKy} thông qua (8 chương, 29 điều)`)}${td('Cơ quan', 'Đại hội Liên đoàn')}${td('Hiệu lực', '<span class="status ok">Còn hiệu lực</span>')}${td('Tệp', `${fileBtns(PDF_DL, 'Điều lệ Liên đoàn')}<br><small><a href="/dieu-le">Đọc toàn văn trên web</a></small>`)}</tr>
          <tr class="old">${td('Số, ký hiệu', nw(DL.thayThe.so))}${td('Ngày', DL.thayThe.ngay)}${td('Trích yếu', `Điều lệ Liên đoàn phê duyệt kèm Quyết định số ${nw(DL.thayThe.so)} ngày ${DL.thayThe.ngay}; được thay thế theo ${dieuLink(29, 'Điều 29, khoản 2')} Điều lệ hiện hành`)}${td('Cơ quan', 'Bộ Nội vụ')}${td('Hiệu lực', '<span class="status off">Đã được thay thế</span>')}${td('Tệp', '—')}</tr>
        </tbody></table>${REVIEW_DATE ? `<p class="note">${icon('info')}<span>Tình trạng hiệu lực ghi theo các văn bản Liên đoàn cung cấp, rà soát ngày <time datetime="${REVIEW_DATE}">${viDate(REVIEW_DATE)}</time>.</span></p>` : ''}`),
      sec('can-cu', 'Căn cứ phê duyệt Điều lệ', `<ul class="bullets">
          <li>Luật quy định quyền lập hội ngày 20 tháng 5 năm 1957</li>
          <li>Nghị định số 63/2022/NĐ-CP ngày 12/9/2022 của Chính phủ quy định chức năng, nhiệm vụ, quyền hạn và cơ cấu tổ chức của Bộ Nội vụ</li>
          <li>Nghị định số 45/2010/NĐ-CP ngày 21/4/2010 của Chính phủ quy định về tổ chức, hoạt động và quản lý hội</li>
          <li>Nghị định số 33/2012/NĐ-CP ngày 13/4/2012 của Chính phủ sửa đổi, bổ sung một số điều của Nghị định số 45/2010/NĐ-CP</li>
        </ul>${src(`Quyết định số ${nw(DL.pheDuyet.so)} ngày ${DL.pheDuyet.ngay} của ${DL.pheDuyet.coQuan}`)}`, '', 'alt'),
      sec('van-ban-the-thao', 'Văn bản quản lý thể thao', `<table class="table docs-table"><thead><tr><th scope="col">Số, ký hiệu</th><th scope="col">Ngày</th><th scope="col">Trích yếu</th><th scope="col">Cơ quan</th><th scope="col">Tệp</th></tr></thead><tbody>
          ${vbqRows}
        </tbody></table><p class="note">${icon('info')}<span>Các văn bản này do Liên đoàn đăng để tiện tra cứu, theo bản PDF Liên đoàn cung cấp. Tình trạng hiệu lực chưa được rà soát: trước khi áp dụng, hãy đối chiếu với bản mới nhất trên Cơ sở dữ liệu quốc gia về văn bản pháp luật (<a href="https://vbpl.vn" target="_blank" rel="noopener">vbpl.vn</a>). Một số bản là ảnh quét nên không tìm kiếm được chữ trong tệp.</span></p>`, 'Quy định của Nhà nước và của Liên đoàn về tuyển chọn đội tuyển, phong đẳng cấp vận động viên, tập huấn chuyên môn, thi thăng cấp, đẳng, hội thể thao quốc gia, tổ chức và quản lý hội, và môn Taekwondo.'),
      sec('van-ban-dai-hoi', `Văn bản ${DH.tenNgan} – môn ${DH.mon}`, `<div class="docs">
          ${dhDocCards()}
        </div>
        <p class="more"><a class="ref" href="${DH_PATH}#ban-to-chuc-trong-tai">Xem Ban Tổ chức, Ban Trọng tài và thông tin thi đấu</a></p>`, `Văn bản của Ban Tổ chức ${esc(DH.ten)} về môn ${esc(DH.mon)} (${dhRange}).`, 'alt'),
    ].join(''),
  });
}

// ===== Tin tuc: danh sach (phan trang) + trang bai =====
{
  const m = metaFor('/tin-tuc'), PER = 9;
  const pages = Math.max(1, Math.ceil(news.length / PER));
  for (let i = 0; i < pages; i++) {
    const list = news.slice(i * PER, (i + 1) * PER);
    const urlPath = i === 0 ? '/tin-tuc' : `/tin-tuc/trang-${i + 1}`;
    const crumbs = i === 0 ? [['Tin tức', null]] : [['Tin tức', '/tin-tuc'], [`Trang ${i + 1}`, null]];
    const pager = pages > 1 ? `<nav class="pager" aria-label="Phân trang">${Array.from({ length: pages }, (_, k) => k === i ? `<span aria-current="page">${k + 1}</span>` : `<a href="${k === 0 ? '/tin-tuc' : `/tin-tuc/trang-${k + 1}`}">${k + 1}</a>`).join('')}</nav>` : '';
    shell({
      file: i === 0 ? 'tin-tuc.html' : `tin-tuc/trang-${i + 1}.html`, path: urlPath, active: '/tin-tuc', title: i === 0 ? 'Tin tức' : `Tin tức – trang ${i + 1}`, desc: m.desc, ogImage: `og-${m.og}.jpg`, crumbs,
      hero: pageHero(crumbs, 'Tin tức'),
      body: sec('tin-lien-doan', 'Tin Liên đoàn', list.length
        ? `<div class="grid g3 news-grid">${list.map(newsCard).join('')}</div>${pager}`
        : `<div class="placeholder">${icon('calendar')}<strong>Chưa có tin bài</strong><p>Tin tức hoạt động của Liên đoàn đang được cập nhật. Trong lúc chờ, bạn có thể đọc <a href="/dieu-le">Điều lệ</a> hoặc tìm hiểu <a href="/hoi-vien#thu-tuc">thủ tục gia nhập</a>.</p><p><a class="ref" href="/rss.xml">${icon('rss')}Theo dõi RSS để nhận tin mới</a></p></div>`)
      + (FORMS_ON ? sec('nhan-tin', 'Đăng ký nhận tin', `<div class="vf-wrap">${formNhanTin()}</div>`, 'Để lại email để nhận tin tức, thông báo của Liên đoàn.', 'alt') : ''),
    });
  }
  // Bang tra cuu kem bai tin: front matter "traCuu: <ten tep trong data/, khong .json>" (vd danh sach phong dang cap VDV 2026).
  // Du lieu chep tu ban scan; build dung lai neu so dong / STT tung phan khong khop tong so trong van ban hoac con o trong, o [?].
  const traCuuSec = name => {
    if (!/^[a-z0-9-]+$/.test(String(name))) throw new Error(`traCuu "${name}": tên tệp không hợp lệ`);
    const T = JSON.parse(fs.readFileSync(path.join(HERE, 'data', name + '.json'), 'utf8'));
    for (const p of T.phan) {
      if (p.ds.length !== p.tong || p.ds.some((r, i) => r[0] !== i + 1 || r.length !== T.cot.length || r.some(v => String(v).trim() === '' || /\[\?\]/.test(String(v)))))
        throw new Error(`data/${name}.json: phần "${p.ten}" sai số dòng / STT hoặc còn ô trống, ô [?]`);
    }
    const tong = T.phan.reduce((s, p) => s + p.tong, 0);
    const groups = T.phan.map(p => `<div class="tc-group" data-filter-group>
          <h3 class="sub-h" id="pc-${p.id}">${esc(p.so)}. ${esc(p.ten)} <small>(${p.tong} vận động viên)</small></h3>
          <table class="table docs-table roster" id="tc-${p.id}"><thead><tr>${T.cot.map(c => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${p.ds.map(r => `
            <tr>${r.map((v, i) => `<td data-label="${esc(T.cot[i])}">${i === 1 ? `<strong>${esc(v)}</strong>` : esc(v)}</td>`).join('')}</tr>`).join('')}
          </tbody></table>
        </div>`).join('\n        ');
    return sec('tra-cuu', T.tieuDe, `<label class="search roster-search" for="tc-q">${icon('search')}<span class="sr">Tìm vận động viên theo tên hoặc đơn vị</span><input id="tc-q" class="roster-filter" type="search" placeholder="Tìm theo họ tên hoặc đơn vị, ví dụ: Đà Nẵng" autocomplete="off" aria-controls="${T.phan.map(p => 'tc-' + p.id).join(' ')}" data-status="tc-status"></label>
        <p id="tc-status" class="search-status" role="status"></p>
        ${groups}
        ${src(`danh sách kèm theo Quyết định số ${esc(T.nguon.so)} ngày ${viDate(T.nguon.ngay)} của Ban Chấp hành Liên đoàn Taekwondo Việt Nam, chép lại từ bản scan để tiện tra cứu. Nếu có khác biệt, <a href="/docs/${esc(T.nguon.pdf)}">bản PDF</a> là căn cứ chính thức`)}`, `${tong} vận động viên. Gõ họ tên hoặc đơn vị (có dấu hay không dấu đều được) để lọc danh sách.`, 'alt');
  };
  for (const n of news) {
    const crumbs = [['Tin tức', '/tin-tuc'], [n.title, null]];
    const artLd = { '@context': 'https://schema.org', '@type': 'NewsArticle', headline: n.title, datePublished: n.date, dateModified: n.date, inLanguage: 'vi-VN', author: { '@id': ORG_ID }, publisher: { '@id': ORG_ID }, mainEntityOfPage: abs(`/tin-tuc/${n.slug}`), ...(n.image ? { image: [/^https?:\/\//.test(n.image) ? n.image : abs(n.image)] } : {}) };
    shell({
      file: `tin-tuc/${n.slug}.html`, path: `/tin-tuc/${n.slug}`, active: '/tin-tuc', title: n.title, desc: n.summary || clip(n.text, 155), crumbs, extraLd: [artLd], type: 'article', article: { date: n.date },
      ogImage: n.image || 'og-tin-tuc.jpg', ogAlt: n.image ? (n.imageAlt || n.title) : null,
      hero: pageHero(crumbs, n.title, `<time datetime="${n.date}">${viDate(n.date)}</time>${n.category ? ` · ${esc(n.category)}` : ''}`),
      body: `
    <section class="section"><div class="container prose">
      ${n.image ? `<figure class="lead-img"><img src="${esc(n.image)}" alt="${esc(n.imageAlt || '')}" width="1600" height="900"></figure>` : ''}
      ${n.html}
      <p class="more"><a class="ref" href="/tin-tuc">Quay lại danh sách tin</a></p>
    </div></section>${n.traCuu ? traCuuSec(n.traCuu) : ''}`,
    });
  }
}

// ===== Lien he =====
{
  const m = metaFor('/lien-he'), crumbs = [['Liên hệ', null]];
  const row = (k, v) => `<tr><th scope="row">${esc(k)}</th><td>${v || PENDING}</td></tr>`;
  shell({
    // mo ta lay dia chi tu site.json (sua dia chi mot cho la du); chua co dia chi thi dung mo ta chung trong meta.mjs
    desc: cfg.diaChiDuong ? `Liên hệ Liên đoàn Taekwondo Việt Nam: trụ sở ${cfg.diaChiDuong.replace(/^Số /, 'số ')}, ${cfg.truSoThanhPho.replace(/^Thành phố /, 'TP. ')}; điện thoại, email và nơi tiếp nhận hồ sơ hội viên.` : m.desc,
    file: 'lien-he.html', path: '/lien-he', active: '/lien-he', title: 'Liên hệ', ogImage: `og-${m.og}.jpg`, crumbs,
    hero: pageHero(crumbs, 'Liên hệ'),
    body: sec('van-phong', 'Văn phòng Liên đoàn', `<table class="table kv"><tbody>
          ${row('Tên đơn vị', `${esc(cfg.tenTiengViet)} (${esc(cfg.tenTiengAnh)} – ${esc(cfg.tenVietTat)})`)}
          ${row('Trụ sở', cfg.diaChi ? `${esc(cfg.diaChi)}<br><a href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(cfg.diaChi)}" target="_blank" rel="noopener">${icon('pin')}Xem bản đồ</a>` : `${esc(cfg.truSoThanhPho)} — <em>địa chỉ chi tiết đang cập nhật</em>`)}
          ${cfg.diaChiTiengAnh ? row('Địa chỉ (tiếng Anh)', `<span lang="en">${esc(cfg.diaChiTiengAnh)}</span>`) : ''}
          ${row('Điện thoại', cfg.dienThoai && `<a href="tel:${esc(cfg.dienThoai.replace(/\s/g, ''))}">${esc(cfg.dienThoai)}</a>`)}
          ${row('Email', cfg.email && `<a href="mailto:${esc(cfg.email)}">${esc(cfg.email)}</a>`)}
          ${row('Website', cfg.website && `<a href="${esc(cfg.website)}" target="_blank" rel="noopener">${esc(cfg.website)}</a>`)}
        </tbody></table>
        <div class="grid g2 top">
          <div class="card feature"><span class="feat-ic">${icon('file')}</span><h3>Tiếp nhận hồ sơ hội viên</h3><p>Tổ chức, công dân Việt Nam có đủ điều kiện theo ${dieuLink(9, 'Điều 9')}, có nguyện vọng trở thành hội viên, nộp hồ sơ xin gia nhập tại Văn phòng Liên đoàn (${dieuLink(12, 'Điều 12')}).</p></div>
          <div class="card feature"><span class="feat-ic">${icon('building')}</span><h3>Văn phòng đại diện</h3><p>Việc thành lập văn phòng đại diện của Liên đoàn tại các tỉnh, thành phố trực thuộc Trung ương thực hiện theo quy định của pháp luật (${dieuLink(3, 'Điều 3')}).</p></div>
        </div>`)
      + (FORMS_ON ? sec('gui-lien-he', 'Gửi tin nhắn cho Liên đoàn', `<div class="vf-wrap">${formLienHe()}</div>`, 'Điền biểu mẫu dưới đây; Liên đoàn tiếp nhận qua hệ thống của website.', 'alt') : ''),
  });
}

// ===== Quyen rieng tu (mo ta dung cach website hoat dong) =====
shell({
  file: 'quyen-rieng-tu.html', path: '/quyen-rieng-tu', active: '', title: 'Quyền riêng tư',
  desc: FORMS_ON ? 'Chính sách quyền riêng tư của website Liên đoàn Taekwondo Việt Nam: chỉ thu thập thông tin bạn tự gửi qua biểu mẫu đăng ký gia nhập, liên hệ, nhận tin; không dùng cookie theo dõi hay công cụ quảng cáo.' : 'Chính sách quyền riêng tư của website Liên đoàn Taekwondo Việt Nam: website không thu thập dữ liệu cá nhân, không dùng cookie theo dõi hay công cụ quảng cáo.',
  crumbs: [['Quyền riêng tư', null]], hero: pageHero([['Quyền riêng tư', null]], 'Quyền riêng tư'),
  body: sec('chinh-sach', 'Website này xử lý dữ liệu như thế nào', `<div class="prose">
          <ul class="bullets">
            ${FORMS_ON ? `<li>Website có <strong>ba biểu mẫu</strong>: đăng ký gia nhập hội viên, liên hệ và đăng ký nhận tin; thông tin bạn gửi qua đó được mô tả ở mục "Thông tin bạn gửi qua biểu mẫu". Ngoài ba biểu mẫu này, website không có đăng nhập dành cho người truy cập và không thu thập họ tên, email hay số điện thoại của bạn. Có một trang quản trị riêng cho người được Liên đoàn giao quyền cập nhật nội dung.</li>` : `<li>Website là trang thông tin: <strong>không có biểu mẫu</strong>, không có đăng nhập dành cho người truy cập, không thu thập họ tên, email hay số điện thoại của người truy cập. Chỉ có một trang quản trị riêng cho người được Liên đoàn giao quyền cập nhật nội dung.</li>`}
            <li><strong>Không dùng cookie theo dõi</strong>, không cài công cụ quảng cáo hay đo lường của bên thứ ba. Phông chữ được phục vụ trực tiếp từ website, không tải từ dịch vụ bên ngoài.</li>${CMS_ENDPOINT ? `
            <li>Khi mở trang, trình duyệt của bạn tải thêm phần nội dung do Liên đoàn chỉnh sửa từ <strong>Google Apps Script</strong> (script.google.com); ảnh do Liên đoàn đăng có thể được tải từ <strong>Google Drive</strong>, và video (nếu trang có) được nhúng từ <strong>YouTube</strong> (youtube-nocookie.com). Các dịch vụ này có thể ghi nhật ký kỹ thuật (địa chỉ IP, thời gian) theo chính sách của họ; website không gửi cho họ thông tin nào về bạn.</li>` : ''}
            <li><strong>Trợ lý ảo LinhKate</strong> (khi đang hoạt động): nội dung câu hỏi bạn nhập được gửi tới máy chủ của website và tới nhà cung cấp dịch vụ trí tuệ nhân tạo <strong>Kira AI</strong> (kiraai.vn) để soạn câu trả lời. Website không lưu lại cuộc trò chuyện; lịch sử chỉ nằm trong tab trình duyệt của bạn đến khi bạn đóng tab hoặc bấm "Làm mới". Nhà cung cấp có thể ghi nhật ký kỹ thuật theo chính sách của họ. Xin đừng nhập số căn cước, mật khẩu hay thông tin cá nhân khác vào khung chat; câu trả lời của AI có thể chưa đầy đủ, thông tin chính thức xem ở Điều lệ và các văn bản trên website.</li>
            <li>Trình duyệt của bạn chỉ lưu <strong>lựa chọn giao diện sáng/tối</strong> (localStorage) và <strong>bộ nhớ đệm</strong> giúp trang mở nhanh, đọc được khi mất mạng. Bạn có thể xóa trong phần cài đặt trình duyệt.</li>
            <li>Nhà cung cấp lưu trữ website có thể ghi nhật ký truy cập kỹ thuật (địa chỉ IP, thời gian) theo chính sách của họ để vận hành và bảo đảm an toàn dịch vụ.</li>
          </ul>
          <p class="note">${icon('info')}<span>${FORMS_ON ? 'Khi website bổ sung công cụ thống kê hoặc thay đổi cách xử lý dữ liệu, chính sách này sẽ được cập nhật trước, bao gồm việc xin đồng ý theo quy định của pháp luật.' : 'Khi website bổ sung biểu mẫu liên hệ, đăng ký hay công cụ thống kê, chính sách này sẽ được cập nhật trước, bao gồm việc xin đồng ý xử lý dữ liệu cá nhân theo quy định của pháp luật.'}</span></p>
        </div>`)
    + (FORMS_ON ? sec('bieu-mau', 'Thông tin bạn gửi qua biểu mẫu', `<div class="prose">
          <ul class="bullets">
            <li><strong>Đăng ký gia nhập hội viên</strong>: loại hội viên, họ tên hoặc tên tổ chức, người đại diện, số điện thoại, email, tỉnh/thành phố, địa chỉ, đơn vị công tác/CLB và ghi chú (những mục bạn điền).</li>
            <li><strong>Liên hệ</strong>: họ và tên, email, số điện thoại (không bắt buộc), chủ đề và nội dung tin nhắn.</li>
            <li><strong>Đăng ký nhận tin</strong>: email và họ tên (không bắt buộc).</li>
            <li><strong>Mục đích</strong>: tiếp nhận và phản hồi yêu cầu của bạn; với đăng ký nhận tin là gửi tin tức, thông báo của Liên đoàn. Mỗi biểu mẫu có ô đồng ý bắt buộc: chưa đồng ý thì không gửi được và không có thông tin nào được lưu.</li>
            <li><strong>Nơi lưu</strong>: các bảng tính Google Sheets riêng tư thuộc tài khoản Google của Liên đoàn, đặt trong thư mục riêng tư trên Google Drive; chỉ tài khoản được Liên đoàn cấp quyền mới xem được. Thông tin được chuyển tới đó qua Google Apps Script (script.google.com); Google có thể ghi nhật ký kỹ thuật (địa chỉ IP, thời gian) theo chính sách của họ. Website không gửi thông tin này cho đơn vị quảng cáo hay đo lường.</li>
            <li><strong>Chống thư rác</strong>: biểu mẫu có một ô ẩn và giới hạn số lần gửi để chặn chương trình tự động; các biện pháp này không theo dõi bạn.</li>
            <li><strong>Quyền của bạn</strong>: yêu cầu xem, sửa, xóa thông tin đã gửi hoặc rút lại đồng ý bằng cách gửi email${cfg.email ? ` tới <a href="mailto:${esc(cfg.email)}">${esc(cfg.email)}</a>` : ' tới Liên đoàn'}, nêu rõ email (và mã hồ sơ nếu có) bạn đã dùng.</li>
          </ul>
          <p class="note">${icon('info')}<span>Thông tin gửi qua biểu mẫu không thay thế hồ sơ chính thức xin gia nhập; hồ sơ nộp tại Văn phòng Liên đoàn theo Điều lệ.</span></p>
        </div>`, '', 'alt') : ''),
});

// ===== 404 + trang ngoai tuyen =====
shell({
  file: '404.html', path: '/404', active: '', title: 'Không tìm thấy trang', noindex: true,
  desc: 'Trang bạn tìm không có trên website Liên đoàn Taekwondo Việt Nam.',
  hero: pageHero([['Không tìm thấy trang', null]], 'Không tìm thấy trang'),
  body: sec('khong-tim-thay', 'Trang không tồn tại', `<p>Đường dẫn có thể đã thay đổi hoặc bị gõ sai. Bạn có thể thử:</p><ul class="bullets links"><li><a href="/">Trang chủ</a></li><li><a href="/dieu-le">Toàn văn Điều lệ</a> (có ô tìm kiếm)</li><li><a href="/hoi-vien">Thông tin hội viên</a></li></ul>`),
});
shell({
  file: 'offline.html', path: '/offline', active: '', title: 'Đang ngoại tuyến', noindex: true,
  desc: 'Không có kết nối mạng.',
  hero: pageHero([['Ngoại tuyến', null]], 'Bạn đang ngoại tuyến'),
  body: sec('ngoai-tuyen', 'Không có kết nối mạng', `<p>Trang này chưa được lưu để đọc khi mất mạng. Các trang bạn đã mở trước đó vẫn xem được; hãy kết nối lại để tải trang mới.</p><p class="more"><a class="btn btn-red" href="/">Về trang chủ</a></p>`),
});

// ===== Trang quan tri /admin.html: sua moi chu, anh, lien ket, video; xem truoc truc tiep; luu vao Google Sheet (Apps Script). Khong vao sitemap, noindex =====
{
  const pagesJson = JSON.stringify(built.map(b => ({ path: b.path, title: b.title }))).replace(/</g, '\\u003c');
  const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Quản trị website | ${esc(cfg.tenTiengViet)}</title>
  <meta name="robots" content="noindex, nofollow">
  <meta name="theme-color" content="#0B1F4D">
  ${LOGO ? '<link rel="icon" type="image/png" sizes="48x48" href="/img/favicon-48.png">' : '<link rel="icon" type="image/svg+xml" href="/favicon.svg">'}
  <link rel="stylesheet" href="/${ADMIN_CSS}">
  <script>window.__VTF_CMS_NOBOOT = true;</script>
  <script src="/${CMS_FILE}"></script>
  <script defer src="/${ADMIN_JS}" data-endpoint="${esc(CMS_ENDPOINT)}" data-base="${BASE}" data-logo="${LOGO_URL ? BASE + LOGO_URL : ''}"></script>
</head>
<body>
  <div id="app"><p class="qt-loading">Đang tải trang quản trị…</p></div>
  <noscript><p class="qt-loading">Trang quản trị cần bật JavaScript.</p></noscript>
  <script type="application/json" id="cms-pages">${pagesJson}</script>
</body>
</html>
`;
  fs.writeFileSync(path.join(DIST, 'admin.html'), BASE ? html.replace(/(href|src)="\/(?!\/)/g, `$1="${BASE}/`) : html, 'utf8');
}

// ---------------- sitemap, robots, RSS, manifest, service worker ----------------
const xmlEsc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
fs.writeFileSync(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${built.map(b => `  <url><loc>${xmlEsc(abs(b.path))}</loc>${b.lastmod ? `<lastmod>${b.lastmod}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`, 'utf8');
fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${abs('/sitemap.xml')}\n`, 'utf8');
const rfc822 = iso => new Date(iso + 'T08:00:00+07:00').toUTCString();
fs.writeFileSync(path.join(DIST, 'rss.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>Tin tức – ${xmlEsc(cfg.tenTiengViet)}</title>
  <link>${xmlEsc(abs('/tin-tuc'))}</link>
  <atom:link href="${xmlEsc(abs('/rss.xml'))}" rel="self" type="application/rss+xml"/>
  <description>Tin tức hoạt động của ${xmlEsc(cfg.tenTiengViet)}</description>
  <language>vi-vn</language>
  <lastBuildDate>${rfc822(BUILD_DATE)}</lastBuildDate>
${news.slice(0, 30).map(n => `  <item><title>${xmlEsc(n.title)}</title><link>${xmlEsc(abs(`/tin-tuc/${n.slug}`))}</link><guid isPermaLink="true">${xmlEsc(abs(`/tin-tuc/${n.slug}`))}</guid><pubDate>${rfc822(n.date)}</pubDate><description>${xmlEsc(n.summary || clip(n.text, 300))}</description></item>`).join('\n')}
</channel>
</rss>
`, 'utf8');
fs.writeFileSync(path.join(DIST, 'manifest.webmanifest'), JSON.stringify({
  name: cfg.tenTiengViet, short_name: cfg.tenVietTat, description: metaFor('/').desc, lang: 'vi', dir: 'ltr',
  start_url: `${BASE}/`, scope: `${BASE}/`, display: 'standalone', background_color: '#ffffff', theme_color: '#0B1F4D',
  icons: [
    { src: `${BASE}/img/icon-192.png`, sizes: '192x192', type: 'image/png' },
    { src: `${BASE}/img/icon-512.png`, sizes: '512x512', type: 'image/png' },
    { src: `${BASE}/img/icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}, null, 2), 'utf8');
const PRECACHE_FILES = ['/', '/offline', `/${CSS_FILE}`, `/${JS_FILE}`, '/fonts/be-vietnam-pro-400-latin.woff2', '/fonts/be-vietnam-pro-400-vietnamese.woff2', '/fonts/be-vietnam-pro-800-latin.woff2', '/fonts/be-vietnam-pro-800-vietnamese.woff2',
  ...(LOGO ? new Set([LOGO.url, LOGO_DARK.url, '/img/favicon-48.png']) : ['/favicon.svg'])]; // logo: trang ngoai tuyen van co dau trang day du
const PRECACHE = PRECACHE_FILES.map(p => BASE + p);
// Phien ban service worker = ma bam noi dung moi tep no luu (ca logo, icon, trang chu, trang ngoai tuyen):
// doi logo/dia chi cung ngay van day ban moi toi nguoi da tung vao web (tep /img/ duoc phuc vu tu bo nho dem truoc)
const swHash = crypto.createHash('sha1').update(HASH);
for (const p of PRECACHE_FILES) swHash.update(fs.readFileSync(path.join(DIST, p === '/' ? 'index.html' : p === '/offline' ? 'offline.html' : p.slice(1))));
for (const f of fs.readdirSync(path.join(DIST, 'img')).sort()) swHash.update(f).update(fs.readFileSync(path.join(DIST, 'img', f)));
const SW_VERSION = swHash.digest('hex').slice(0, 10);
fs.writeFileSync(path.join(DIST, 'sw.js'), fs.readFileSync(path.join(HERE, 'src', 'sw.js'), 'utf8')
  .replace(/__VERSION__/g, () => SW_VERSION).replace(/__BASE__/g, () => BASE).replace('"__PRECACHE__"', () => JSON.stringify(PRECACHE)), 'utf8');

// cau hinh Vercel: vercel.json o goc (Vercel build tu GitHub) la nguon duy nhat; ban trong dist/ (tai thang len Vercel) bo cac lenh build
const { buildCommand: _b, installCommand: _i, outputDirectory: _o, framework: _f, functions: _fn, ...vercelServe } = JSON.parse(fs.readFileSync(path.join(HERE, 'vercel.json'), 'utf8'));
fs.writeFileSync(path.join(DIST, 'vercel.json'), JSON.stringify(vercelServe, null, 2), 'utf8');
fs.writeFileSync(path.join(DIST, '.nojekyll'), '', 'utf8');

// Co so kien thuc cho tro ly AI LinhKate (api/chat.mjs doc tep chat-kb.json tu chinh website): chi trich lai chu co tren cac trang
{
  const lienHe = [`Liên đoàn Taekwondo Việt Nam (${cfg.tenVietTat || 'VTF'}) – thông tin liên hệ Văn phòng.`, cfg.diaChi && `Địa chỉ trụ sở: ${cfg.diaChi}.`, cfg.dienThoai && `Điện thoại: ${cfg.dienThoai}.`, cfg.email && `Email: ${cfg.email}.`, SITE_URL && `Website: ${SITE_URL}.`].filter(Boolean).join('\n');
  buildChatKb({ dist: DIST, siteUrl: SITE_URL, log: true, docsDir: path.join(HERE, 'data', 'kb-docs'), site: { ten: cfg.tenTiengViet, vietTat: cfg.tenVietTat, diaChi: cfg.diaChi, dienThoai: cfg.dienThoai, email: cfg.email, url: SITE_URL },
    extraChunks: [{ p: '/lien-he', pt: 'Liên hệ', h: 'Thông tin liên hệ Văn phòng Liên đoàn', t: lienHe }] });
}

// ban dung cho khoahlv.tkdai.vn: thay trang chu bang trang khoa HLV (sau khi da dung xong co so kien thuc LinhKate)
// lien ket <a href="/..."> (menu, Trang chu, chan trang) tro ve tkdai.vn; tep tinh (css, js, anh, font) van lay tai cho; tro ly LinhKate goi may chu tkdai.vn (CORS trong api/chat.js)
if (KHOA_HLV_SITE) fs.writeFileSync(path.join(DIST, 'index.html'), fs.readFileSync(path.join(DIST, 'khoa-hlv-2026.html'), 'utf8').replace(/(<a\b[^>]*?\shref=")\/(?!\/)/g, '$1https://tkdai.vn/').replace(`src="/${CHAT_FILE}" data-base=""`, `src="/${CHAT_FILE}" data-base="https://tkdai.vn"`), 'utf8');

console.log(JSON.stringify({ out: path.relative(HERE, DIST) || '.', base: BASE || '/', siteUrl: SITE_URL, hash: HASH, pages: built.map(b => b.path), news: news.length }, null, 1));
