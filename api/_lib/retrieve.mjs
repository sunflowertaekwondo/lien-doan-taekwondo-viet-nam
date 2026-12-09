// retrieve.mjs - tim cac doan noi dung website lien quan toi cau hoi (BM25 tren van ban da bo dau, co mo rong tu dong nghia).
import { tokens, fold } from './text.mjs';

const STOP = new Set(['la', 'cua', 'va', 'co', 'cho', 'nhu', 'the', 'nao', 'gi', 'khong', 'vay', 'a', 'anh', 'chi', 'em', 'minh', 'toi', 'xin', 'cam', 'on', 'hay', 'duoc', 'bi', 'o', 'tai', 'trong', 've', 'voi', 'nay', 'do', 'de', 'mot', 'nhung', 'cac', 'khi', 'sao', 'ma', 'hoi', 'biet', 'muon', 'can', 'lam', 'nhe', 'ah', 'ha', 'oi', 'thi', 'ra', 'lai', 'rat', 'va']);
STOP.delete('thi');   // "thi dau", "thi dang": tu khoa chinh

// cum tu (da bo dau) -> them tu khoa de tim dung muc du khach hoi theo cach khac voi noi dung website
const SYN = [
  [/thang dang|len dang|thi dang|thi dai|thang cap|len cap|dai den|dang cap/, 'thang dang thi dang ky thi'],
  [/\b(1|mot|nhat) dang\b|\b(1|mot) dan\b|\bpoom 1\b/, 'nhat 01 dang thi len nhat'],
  [/\b(2|hai|nhi) dang\b|\b2 dan\b/, 'nhi 02 dang thi len nhi'],
  [/\b(3|ba|tam) dang\b|\b3 dan\b/, 'tam 03 dang thi len tam'],
  [/\b(4|bon|tu) dang\b|\b4 dan\b/, 'tu 04 dang thi len tu'],
  [/\b(5|nam|ngu) dang\b|\b5 dan\b/, 'ngu 05 dang thi len ngu'],
  [/\b(6|sau|luc) dang\b|\b6 dan\b/, 'luc 06 dang thi len luc'],
  [/\b(7|bay|that) dang\b|\b7 dan\b/, 'that 07 dang thi len that'],
  [/\b8 dang\b|\b8 dan\b|bat dang/, 'bat 08 dang thi len bat'],
  [/le phi|tien thi|hoc phi|phi thi|chi phi|bao nhieu tien/, 'tien thi tien tham du tien cap le phi'],
  [/noi dung thi|thi nhung gi|thi gi\b|thi nhu the nao|mon thi/, 'noi dung thi ky thuat doi luyen cong pha the luc quyen'],
  [/ban giam khao|giam khao thi/, 'thanh phan ban giam khao'],
  [/do tuoi|bao nhieu tuoi|tuoi thi|may tuoi/, 'do tuoi gioi han thoi gian toi thieu'],
  [/uu tien|thi som|thi truoc/, 'quyen uu tien'],
  [/van bang|chung chi|the dang|cap bang/, 'van bang chung chi cap van bang'],
  [/dang ky|gia nhap|vao lien doan|lam hoi vien|tham gia lien doan|xin vao/, 'hoi vien gia nhap thu tuc ho so dang ky'],
  [/dia chi|van phong|tru so|lien lac|goi dien|hotline|so dien thoai|sdt|email|mail|zalo|(lien doan|vtf) o dau/, 'lien he tru so dien thoai email dia chi van phong'],
  [/\btai\b|tai ve|download|file pdf|tep pdf|ban pdf|xem van ban/, 'tai ve tep pdf van ban dieu le'],
  [/lich|giai dau|khi nao|bao gio|thoi gian|ngay nao|sap toi/, 'lich thi dau thoi gian dia diem'],
  [/check ?in|khung gio|diem danh/, 'check in khung gio dang ky'],
  [/trong tai|giam khao|giam sat/, 'trong tai giam khao ban trong tai'],
  [/dai hoi.*(cac buoc|chuan bi|can lam gi|tham gia)|(cac buoc|chuan bi|can lam gi).*dai hoi/, 'lo trinh giai doan truoc dai hoi check in nop nhac chuong trinh'],
  [/dai hoi.*(the thao|toan quoc)|the thao toan quoc|dhtt|dai hoi x\b|dai hoi lan thu x|sea games|tdtt toan quoc/, 'dai hoi the thao toan quoc chuong trinh lich hoat dong taekwondo'],
  [/doi khang|dong doi|hang can|\bkg\b|can kiem tra|can chinh thuc|can van dong vien|can vdv|trao thuong|khen thuong/, 'doi khang hang can can kiem tra can chinh thuc trao thuong chuong trinh thi dau'],
  [/farewell|tiec chia tay|tiec tat nien|bua tiec/, 'farewell party khach san de nhat chuong trinh'],
  [/hop lanh doi|lanh doi|boc tham|tap huan trong tai/, 'hop lanh doi boc tham tap huan trong tai chuong trinh'],
  [/chu tich|ai la|lanh dao|ban chap hanh|tong thu ky|pho chu tich/, 'ban chap hanh lanh dao co cau to chuc chu tich'],
  [/dieu le|quy dinh|van ban|nghi dinh|thong tu|phap ly|quyet dinh/, 'dieu le van ban quyet dinh nghi dinh'],
  [/ky niem chuong|vinh danh|tri an|huy chuong/, 'ky niem chuong tri an ton vinh vinh danh'],
  [/quyen han|nhiem vu|chuc nang/, 'quyen han nhiem vu'],
  [/doi tuyen|van dong vien|vdv|tuyen chon/, 'doi tuyen van dong vien tuyen chon'],
  [/\bha (noi|tinh|giang|nam)\b/, 'ha'],   // "Hà" trong dia danh trung voi tu dem "hả" (nam trong STOP)
  [/bo cuoc|rut lui|\bmuon the\b|cho muon the|ky cuong|nhuong diem|dan xep|truat quyen|\b263\b|cmkt/, 'ky cuong ky luat thi dau bo cuoc rut lui the dai hoi xu ly vi pham van ban giai trinh'],
  // duong vao nha thi dau (video 3 loi vao): "cua" (cua/cua) la tu bo qua; moi nhom di mot loi nen goi y theo nhom de dung tuyen len truoc
  [/\bloi vao\b|\bcua vao\b|\bvao cua\b|\bcong (chinh|phu)\b|\bvao (nha thi dau|khuon vien|khan dai)\b|\b(vao|di) (bang )?(cua|cong|loi|duong)\b/, 'loi vao nha thi dau cong chinh'],
  [/(?=.*(nha thi dau|khan dai|\bcua\b|\bcong\b|\bloi\b|\bduong\b|khuon vien))(?=.*(trong tai|\bhcm\b|ho chi minh|\btp\b))/, 'trong tai doan thanh pho ho chi minh phong hop chuyen mon lau 1 sanh mui ten vang'],
  [/(?=.*(nha thi dau|khan dai|\bcua\b|\bcong\b|\bloi\b|\bduong\b|khuon vien))(?=.*(\bhlv\b|huan luyen vien|van dong vien|\bvdv\b))/, 'huan luyen vien van dong vien re trai cua rieng mui ten do'],
  [/(?=.*(nha thi dau|khan dai|\bcua\b|\bcong\b|\bloi\b|\bduong\b|khuon vien))(?=.*(khan gia|co dong vien|\bvip\b|quan chuc|dai bieu|khach moi))/, 'khan gia co dong vien vip quan chuc hem 350 re phai ham de xe bai do xe mui ten xanh'],
  [/\bhem 350\b|\bham (de|gui) xe\b|bai (do )?xe|\bdo xe\b|\bgui xe\b/, 'hem 350 ham de xe bai do xe khan gia'],
  [/\bmui ten\b|\bky hieu\b/, 'mui ten do xanh vang ky hieu ban do'],
  // quy trinh 4 buoc dieu phoi VDV vao san thi dau (video thuyet minh): xet giap, Call Room, Waiting Area, vao san, Exit Route, Check-out
  [/\bxet giap\b|\bkiem tra giap\b|\b(hoan )?tra giap\b|\bcheck ?out\b|\bcall room\b|\bwaiting area\b|\bexit route\b|\bdieu phoi\b|\bquy trinh 4 buoc\b|\b4 buoc\b|\btap ket\b/, 'quy trinh 4 buoc dieu phoi van dong vien vao san thi dau xet giap call room waiting area check out exit route tap ket'],
  [/\bvao san\b|\btien vao san\b|\bbuoc len tham\b|\bxuong ten\b|\bcong chao\b/, 'tien vao san thi dau cong chao chinh mui ten do mc xuong ten dieu phoi vien tham dau'],
  [/\broi san\b|\bra khoi san\b|\bthi xong\b|\bhoan tat thi dau\b/, 'hoan tat thi dau roi san exit route mui ten vang check out hoan tra giap'],
  // diem danh HLV, VDV, TT, TNV qua ung dung "Dai hoi The thao X" (ma QR ca nhan, tinh nguyen vien quet o cua)
  [/\bung dung\b|\bapp\b|\bma qr\b|\bqr\b|\bquet ma\b|\bdang nhap\b|\bmat khau\b|\bcccd\b|\btai khoan\b|\btnv\b|\btinh nguyen vien\b|\bapp store\b|\bch play\b|\bgoogle play\b/, 'diem danh qua ung dung ma qr ca nhan dang nhap tai khoan cccd mat khau tinh nguyen vien quet ma cua ra vao nha thi dau app store ch play'],
  [/(?=.*(trong tai|\btt\b|\bhlv\b|\bvdv\b|\btnv\b))(?=.*(ung dung|\bapp\b|\bqr\b|dang nhap|tai khoan))/, 'danh sach chinh thuc nhap len he thong cap tai khoan hlv vdv trong tai tt tnv phoi hop cuc bo mon'],
  // Le Khai mac Dai hoi (21/11/2026, Cong vien Bo song Sai Gon): lich trinh khan gia, cho ngoi 3 zone, so do khu vuc, quy dinh khan gia
  [/\bkhai mac\b|\bthao xanh\b|\bdai lo vinh quang\b|\bbo song sai gon\b|\ble khai\b|\bruoc duoc\b/, 'le khai mac khan gia cong vien bo song sai gon'],
  [/\bvong tay\b|\bdoi vong\b|\bnhan vong\b/, 'vong tay khai mac khan gia ma qr email'],
  [/\b(zone|zon)\b/, 'zone khai mac khan gia cho ngoi thu tu check in'],
  [/\bkhu vuc su kien\b|\bkhu vuc san khau\b/, 'so do khu vuc su kien san khau khai mac'],
  [/(?=.*(khai mac|bo song sai gon|khu vuc su kien))(?=.*(\bxe\b|do xe|gui xe|bai giu|bai do))/, 'bai giu xe khan gia o to xe gan may khu vuc xe vip cac doan nhan vien so do khu vuc su kien'],
  [/(?=.*(khai mac|bo song sai gon|khu vuc su kien))(?=.*(\bwc\b|ve sinh|tram y te|cap cuu|pccc|y te))/, 'chu thich tren so do wc nha ve sinh tram y te xe cap cuu khu vuc xe mau xe y te pccc tien ich an toan'],
  [/(?=.*(\bmuon\b|\btre\b|sau thoi gian))(?=.*(vong tay|khai mac|khan gia))/, 'khan gia vui long co mat dung gio btc tu choi giai quyet cac truong hop den sau thoi gian quy dinh doi vong tay'],
  // khoa dao tao, boi duong HLV toan quoc 2026: ho so nop cho khoa hoc (doan "Ho so" bi gop vao doan Buoc 2 nen can goi y tu)
  [/(?=.*\bho so\b)(?=.*(\bkhoa\b|\bhlv\b|huan luyen vien|huong dan vien|\blop\b|tuyen chon|\bgsgk\b|\bhdkt\b))/, 'ho so danh sach tham du theo don vi dong dau tron ban photo van bang hoc luc van bang dang vtf anh mau 3 x 4 cm the huan luyen vien'],
  // the Dai hoi o cua vao nha thi dau ("the" mat dau thanh trung voi "the thao", nen can them tu goi y)
  [/(?=.*\bthe\b)(?=.*(nha thi dau|khan dai|kiem soat|cua vao|vao cua|loi vao))/, 'xuat trinh deo the dai hoi chinh thuc cua kiem soat khu vuc quy dinh'],
  [/quyen rieng tu|du lieu ca nhan|bao mat|thong tin ca nhan/, 'quyen rieng tu du lieu ca nhan'],
  [/doping|chat cam|thuoc cam|phuong phap cam|\btue\b|mien tru|lay mau|xet nghiem|nuoc tieu|glucocorticoid|salbutamol|thuc pham (bo sung|chuc nang)/, 'doping'],
  [/\bmau (a|b)\b|lay mau|nuoc tieu|mau mau|ong mau/, 'doping niem phong phong xet nghiem'],
  [/tieu ban.*(kiem tra|doping)|(ai la|ten|danh sach).*(truong|pho truong|thanh vien).*tieu ban/, 'doping tieu ban truong pho thanh vien'],
  [/(doping|kiem tra).*(hoan|tri hoan|cham)|(hoan|tri hoan|cham).*(doping|kiem tra doping)/, 'doping cham den tram kiem tra tham gia le trao giai tra loi phong van thi dau noi dung khac tha long'],
  [/(doping|chat cam).*(phat|xu ly|ky luat|hau qua|bi gi)|(phat|xu ly|ky luat|hau qua).*(doping|chat cam)|vi pham.*(doping|quy dinh phong chong)/, 'hau qua vi pham tuoc quyen thi dau cam thi dau dinh chi tam thoi quan ly ket qua'],
];

// ý định -> dấu hiệu trong nội dung: hỏi giá/lệ phí thì ưu tiên các đoạn có số tiền (vd. "400.000 đồng"); hỏi thời gian thì ưu tiên đoạn có ngày tháng
const INTENT = [
  [/le phi|tien thi|hoc phi|phi thi|chi phi|bao nhieu tien|gia tien|muc thu|nop bao nhieu/, /\d{1,3}(?:\.\d{3})+\s*(?:đồng|đ)\b/, 12],
  [/\bkhi nao\b|\bbao gio\b|ngay nao|thoi gian|\blich\b/, /\b\d{1,2}\/\d{1,2}(?:\/\d{4})?\b|\bngày \d{1,2} tháng \d{1,2}\b/, 4],
  [/(?=.*\b2026\b)(?=.*(\bkhoa\b|\bhlv\b|huan luyen vien))(?=.*(o dau|dia diem|khi nao|bao gio|thoi gian|dien ra))/, /Tân Sơn Nhất/, 6],
  [/\bso do\b.*\bkhan dai\b|\bkhan dai\b.*\bso do\b|phan khu khan dai/, /Khán đài Xanh dương/, 8],
  [/\bdang nhap\b|\btai khoan\b|\bmat khau\b/, /Tên đăng nhập/, 10],
];

// Hoi KET QUA mot noi dung thi dau ("ai vo dich", "ai gianh HCV", "doi nao thang"): doan ket qua rat ngan va ghi "HCV" nen thua
// cac doan huong dan trao thuong / chuong trinh lap lai nhieu chu "huy chuong", "doi khang". Nhan ra noi dung duoc hoi roi day dung doan len dau.
const ASK_RESULT = /\bket qua\b|\bvo dich\b|\bgianh\b|\bdoat\b|\bhc ?[vbd]\b|\bhuy chuong\b|\b(ai|doi nao|don vi nao|tinh nao|nguoi nao)\b.*\b(thang|nhat)\b/;
const NOT_RESULT = /\b(quy trinh|thu tu|kich ban|huong dan|nghi thuc|le trao|nguoi trao|ai trao|khu vuc cho|doping|may gio|khi nao|bao gio|ngay nao|lich|to chuc o dau)\b|\btrao\b.*\blinh vat\b|\bgiai\b.{0,25}\bvo dich\b|\b202[7-9]\b/;
const FOLLOW_UP = /^(con|the con|vay con|the|vay)\b|\bthi sao\b/;
const RESULT_BOOST = 40;

// dac diem cua mot noi dung thi, doc tu cau hoi hoac tu tieu de doan ket qua
function eventOf(text) {
  // "năm" bo dau thanh "nam": loai truoc khi xet gioi tinh
  const f = fold(String(text).normalize('NFC').toLowerCase().replace(/năm/g, ' ').replace(/việt nam|viet nam/g, ' ').replace(/\bnam (20\d\d|nay|ngoai|sau|truoc)\b/g, ' '));
  const e = {};
  const w = /(tren ?|\+ ?)?\b(\d{2}) ?kg\b/.exec(f) || /\bhang(?: can)? (tren ?|\+ ?)?(\d{2})\b/.exec(f);
  if (w) { e.kg = w[2]; if (w[1]) e.over = true; else if (/\bduoi\b|-\d{2} ?kg/.test(f)) e.over = false; }
  if (/\bquyen\b|\bp[ou]+msae\b/.test(f)) e.kind = 'quyen';
  else if (w || /\bdoi khang\b|\bkyorugi\b/.test(f)) e.kind = 'doikhang';
  if (/\bhon hop\b/.test(f)) { e.team = 'namnu'; e.mixed = true; }
  else if (/\bnam nu\b/.test(f)) e.team = 'namnu';
  else if (/\bdong doi\b|\bteam\b|\bdoi (nam|nu)\b/.test(f)) e.team = 'team';
  else if (/\bca nhan\b/.test(f)) e.team = 'solo';
  const nu = /\bnu\b/.test(f), nam = /\bnam\b/.test(f);
  if (e.team !== 'namnu' && nu !== nam) e.gender = nu ? 'nu' : 'nam';
  return e;
}

// noi dung dang duoc hoi ket qua (gom ca cau hoi tiep kieu "con dong doi nam thi sao?"); null neu khong phai
function resultAsk(question, history) {
  let ask = null;
  for (const q of [...history.filter(m => m.role === 'user').map(m => m.content).slice(-3), question]) {
    const f = fold(q), e = eventOf(q), follow = FOLLOW_UP.test(f) || tokens(q).length <= 3;
    if (NOT_RESULT.test(f)) ask = null;
    else if (!follow) ask = ASK_RESULT.test(f) ? e : null;
    else if (ask && Object.keys(e).length) {
      const keep = { ...ask };
      if (e.kg || e.team || e.kind === 'quyen') { delete keep.kg; delete keep.over; delete keep.team; delete keep.mixed; }
      if (e.team === 'namnu') delete keep.gender;
      ask = { ...keep, ...e };
    } else ask = ASK_RESULT.test(f) ? e : null;
  }
  return ask && (ask.kg || ask.team || (ask.kind && ask.gender)) ? ask : null;
}

function sameEvent(ask, ev) {
  if (['kind', 'gender', 'kg'].some(k => ask[k] !== undefined && ask[k] !== ev[k])) return false;
  if (ask.over !== undefined && ask.over !== ev.over) return false;
  // "dong doi" khong noi nam hay nu thi gom ca dong doi hon hop
  return ask.team === undefined || ask.team === ev.team || (ask.team === 'team' && !ask.gender && ev.mixed === true);
}

export function buildIndex(kb) {
  const docs = kb.chunks.map(c => {
    const body = tokens(c.t), head = tokens(`${c.pt} ${c.h}`);
    const tf = new Map();
    for (const t of body) tf.set(t, (tf.get(t) || 0) + 1);
    for (const t of head) tf.set(t, (tf.get(t) || 0) + 3);   // tieu de trang/muc co trong so cao
    const dieu = new Set([...c.t.matchAll(/(?:^|\n)Điều (\d+)\./g)].map(m => m[1]));   // cac "Điều N." co dong tieu de trong doan
    const ev = c.t.includes('Huy chương |') ? eventOf(c.h) : null;   // doan co bang huy chuong cua mot noi dung thi
    return { c, tf, dieu, ev, len: body.length + head.length * 3, flat: ' ' + [...head, ...body].join(' ') + ' ' };
  });
  const df = new Map();
  for (const d of docs) for (const t of d.tf.keys()) df.set(t, (df.get(t) || 0) + 1);
  return { docs, df, N: docs.length, avg: docs.reduce((a, d) => a + d.len, 0) / Math.max(1, docs.length) };
}

function queryTerms(q) {
  const f = fold(q);
  const base = (f.match(/[a-z0-9]+/g) || []);
  const kept = base.filter(t => !STOP.has(t));
  const extra = [];
  for (const [re, add] of SYN) if (re.test(f)) extra.push(...add.split(' '));
  return { kept, extra, base };
}

// history: cac tin nhan truoc (chi lay cau hoi cua khach). Cau ngan/mo ho -> ghep them cau truoc de hieu "con ... thi sao?"
export function search(index, question, { k = 6, history = [] } = {}) {
  const cur = queryTerms(question);
  const prevQs = history.filter(m => m.role === 'user').map(m => m.content).slice(-2);
  const weights = new Map();
  const add = (t, w) => weights.set(t, Math.max(weights.get(t) || 0, w));
  for (const t of cur.kept) add(t, 1);
  for (const t of cur.extra) add(t, 0.6);
  if (cur.kept.length < 3) for (const q of prevQs) { const p = queryTerms(q); for (const t of p.kept) add(t, 0.45); for (const t of p.extra) add(t, 0.3); }
  const bigrams = [];
  for (let i = 0; i + 1 < cur.base.length; i++) if (!STOP.has(cur.base[i]) && !STOP.has(cur.base[i + 1])) bigrams.push(cur.base[i] + ' ' + cur.base[i + 1]);
  const fq = fold(question);
  const dm = /\bdieu\s*(\d{1,2})\b/.exec(fq);   // "Điều 9 nói gì" -> đoạn có tiêu đề Điều 9 lên đầu
  // hoi ve mot ngay cu the ("ngay 29/11", "29/11/2026", "ngay 29 thang 11") -> uu tien doan co dung ngay do
  const dates = new Set();
  for (const m of fq.matchAll(/\b(\d{1,2})\s*[\/.-]\s*(\d{1,2})\b/g)) dates.add(`${+m[1]}/${+m[2]}`);
  for (const m of fq.matchAll(/\bngay\s*(\d{1,2})\s*thang\s*(\d{1,2})\b/g)) dates.add(`${+m[1]}/${+m[2]}`);
  const dateRes = [...dates].map(d => { const [dd, mm] = d.split('/'); return new RegExp(`(?<!\\d)0?${dd}\\s*/\\s*0?${mm}(?!\\d)|ngày 0?${dd} tháng 0?${mm}(?!\\d)`); });
  const result = resultAsk(question, history);
  const k1 = 1.4, b = 0.75;
  const scored = [];
  for (const d of index.docs) {
    let s = 0;
    for (const [t, w] of weights) {
      const tf = d.tf.get(t);
      if (!tf) continue;
      const n = index.df.get(t) || 0;
      const idf = Math.log(1 + (index.N - n + 0.5) / (n + 0.5));
      s += w * idf * (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * d.len / index.avg));
    }
    for (const bg of bigrams) if (d.flat.includes(' ' + bg + ' ')) s += 1.2;
    if (dm && d.dieu.has(dm[1])) s += 25;
    if (s > 0 && dateRes.length && dateRes.some(re => re.test(d.c.t))) s += 8;
    if (s > 0) for (const [qre, dre, w] of INTENT) if (qre.test(fq) && dre.test(d.c.t)) s += w;
    if (result && d.ev && sameEvent(result, d.ev)) s += RESULT_BOOST;
    if (s > 0) scored.push({ c: d.c, score: s });
  }
  scored.sort((x, y) => y.score - x.score);
  return scored.slice(0, k);
}
