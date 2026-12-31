// chat-eval.mjs - bo cau hoi mau kiem tra viec tim doan noi dung cho tro ly LinhKate (dung trong check.mjs va chay tay: node tools/chat-eval.mjs [dist])
import fs from 'node:fs';
import path from 'node:path';
import { buildIndex, search } from '../api/_lib/retrieve.mjs';

const DH = '/dai-hoi-the-thao-toan-quoc-2026';
const KH = '/khoa-hlv-2026';
export const CASES = [
  ['Điều kiện để gia nhập hội viên Liên đoàn là gì?', ['/hoi-vien']],
  ['Thủ tục đăng ký hội viên cá nhân như thế nào', ['/hoi-vien']],
  ['Hội viên có quyền và nghĩa vụ gì', ['/hoi-vien']],
  ['Địa chỉ văn phòng Liên đoàn ở đâu', ['/lien-he']],
  ['Cho em xin số điện thoại liên hệ', ['/lien-he']],
  ['Email của Liên đoàn là gì', ['/lien-he']],
  ['Đại hội Thể thao toàn quốc 2026 môn Taekwondo tổ chức khi nào', [DH, '/', '/lich-thi-dau']],
  ['Check-in đại hội mấy giờ, đăng ký khung giờ ra sao', [DH]],
  ['Sắp tới có giải Taekwondo nào', ['/lich-thi-dau', '/']],
  ['Lịch thi đấu năm 2027 dự kiến', ['/lich-thi-dau']],
  ['Kỳ thi thăng đẳng ở Cần Thơ', ['/tin-tuc/ky-thi-thang-dang-khu-vuc-1-can-tho-lan-2-2026']],
  ['Thi thăng đẳng Đà Nẵng khi nào', ['/tin-tuc/ky-thi-thang-dang-khu-vuc-2-da-nang-lan-1-2026']],
  ['Kỳ thi đẳng tại Hà Nội', ['/tin-tuc/ky-thi-thang-dang-thanh-pho-ha-noi-lan-2-2026']],
  ['Tây Ninh thi lên đẳng', ['/tin-tuc/ky-thi-thang-dang-khu-vuc-1-tay-ninh-lan-2-2026']],
  ['Đắk Lắk kỳ thi thăng đẳng', ['/tin-tuc/ky-thi-thang-dang-khu-vuc-1-dak-lak-lan-2-2026']],
  ['Cơ cấu tổ chức của Liên đoàn gồm những gì', ['/co-cau-to-chuc']],
  ['Ai là chủ tịch Liên đoàn', ['/co-cau-to-chuc', '/']],
  ['Quyền hạn của Liên đoàn Taekwondo Việt Nam', ['/quyen-han-nhiem-vu']],
  ['Nhiệm vụ của Liên đoàn', ['/quyen-han-nhiem-vu']],
  ['Điều lệ Liên đoàn có bao nhiêu chương, bao nhiêu điều', ['/dieu-le', '/']],
  ['Tải Điều lệ ở đâu', ['/dieu-le', '/van-ban']],
  ['Kỷ niệm chương 30 năm Liên đoàn', ['/']],
  ['Nghị định 126 về quản lý hội', ['/van-ban']],
  ['Dữ liệu cá nhân của em được dùng thế nào', ['/quyen-rieng-tu']],
  ['Tôn chỉ mục đích của Liên đoàn', ['/gioi-thieu', '/']],
  ['Tên tiếng Anh của Liên đoàn', ['/gioi-thieu', '/']],
  ['Ban trọng tài Đại hội Thể thao toàn quốc môn Taekwondo', [DH]],
  ['Trọng tài giải Taekwondo Vĩnh Long', ['/lich-thi-dau']],
  ['Thông tư tiêu chuẩn tuyển chọn huấn luyện viên đội tuyển', ['/van-ban']],
  ['Còn Điều 9 nói gì?', ['/dieu-le']],
  ['Nội dung thi lên 1 đẳng', ['/van-ban'], 'Taegeuk 8'],
  ['Nội dung thi lên 3 đẳng gồm những gì', ['/van-ban'], 'Keumgang'],
  ['Lệ phí thi lên đẳng là bao nhiêu?', ['/van-ban'], '400.000'],
  ['Võ sinh dưới 6 tuổi có được thi lên cấp không?', ['/van-ban'], '6 tuổi'],
  ['Thành phần ban giám khảo thi thăng đẳng', ['/van-ban'], 'số lẻ'],
  ['Ai được ưu tiên thi thăng đẳng sớm?', ['/van-ban'], 'ưu tiên'],
  ['Thi lên 4 đẳng cần độ tuổi tối thiểu bao nhiêu', ['/van-ban'], '18 tuổi'],
  ['Tiêu chuẩn tuyển chọn huấn luyện viên đội tuyển Taekwondo quốc gia', ['/van-ban'], 'huấn luyện viên'],
  ['Điều 12 Điều lệ quy định thủ tục kết nạp hội viên thế nào', ['/dieu-le']],
  // Đại hội TDTT toàn quốc: hỏi chung chung, hỏi theo ngày, theo nội dung (mô hình từng trả lời nhầm "chưa có thông tin")
  ['Lịch thi đấu Taekwondo Đại hội Thể thao toàn quốc lần thứ X', [DH], '29/11'],
  ['Đại hội thể thao toàn quốc môn Taekwondo, đối kháng đồng đội thi ngày nào và mấy giờ?', [DH], 'đồng đội'],
  ['Ngày 29/11 Đại hội thể thao toàn quốc có nội dung gì?', [DH], 'Farewell'],
  ['Ngày 25/11 thi gì', [DH], 'quyền'],
  ['Hạng cân nam thi ngày 27/11', [DH], '58kg'],
  ['Cân chính thức mấy giờ', [DH], '10:00 – 12:00'],
  ['Họp lãnh đội lúc mấy giờ ở đâu', [DH], 'Họp Lãnh đội'],
  ['Tập huấn trọng tài ngày nào', [DH], 'Tập huấn'],
  ['Tiệc chia tay Farewell Party ở khách sạn nào', [DH], 'Đệ Nhất'],
  ['Lễ trao thưởng diễn ra khi nào', [DH], 'trao thưởng'],
  ['Thi đấu ở đâu, địa chỉ nhà thi đấu Đại hội', [DH], 'Nguyễn Văn Lượng'],
  // phân khu khán đài, lối vào (thông báo của Ban Tổ chức 03/11/2026)
  ['Khán giả cổ động viên ngồi khán đài màu gì ở Đại hội?', [DH], 'Khán đài Tím'],
  ['Khu vực VIP, khách mời ngồi ở đâu', [DH], 'VIP'],
  ['Đoàn TP. Hồ Chí Minh ngồi khán đài nào', [DH], 'Xanh lá'],
  ['HLV VĐV các đoàn ngồi khu nào trong nhà thi đấu', [DH], 'Xanh ngọc'],
  ['Vào nhà thi đấu cần mang thẻ gì, có cửa riêng không', [DH], 'Thẻ Đại hội'],
  ['Sơ đồ khán đài nhà thi đấu Đại hội Thể thao toàn quốc', [DH], 'Khán đài Xanh dương'],
  // hướng dẫn 3 lối vào nhà thi đấu (video + bản đồ)
  ['Huấn luyện viên và vận động viên vào nhà thi đấu bằng cửa nào?', [DH], 'rẽ trái'],
  ['Khán giả cổ động viên đi vào nhà thi đấu bằng đường nào?', [DH], 'hẻm số 350'],
  ['Trọng tài vào nhà thi đấu ở đâu', [DH], 'Phòng họp Chuyên môn'],
  ['Đoàn TP. Hồ Chí Minh đi lối nào vào nhà thi đấu', [DH], 'Phòng họp Chuyên môn'],
  ['Hầm để xe, bãi đỗ xe ở nhà thi đấu đi lối nào', [DH], 'hầm để xe'],
  ['Mũi tên đỏ, xanh, vàng trên bản đồ lối vào nghĩa là gì', [DH], 'mũi tên'],
  // quy trình 4 bước điều phối vận động viên vào sân thi đấu (video thuyết minh)
  ['Quy trình điều phối vận động viên vào sân thi đấu gồm mấy bước?', [DH], '4 bước'],
  ['Kiểm tra giáp và trang thiết bị bảo hộ trước mấy trận so với trận đang diễn ra', [DH], '03 trận'],
  ['Vận động viên thi Quyền Poomsae tập trung ở Call Room trước giờ thi bao lâu', [DH], '15 phút'],
  ['Waiting Area là gì, vận động viên chờ ở đâu trước khi vào sân', [DH], 'Waiting Area'],
  ['Vào sân thi đấu đi theo mũi tên màu gì', [DH], 'mũi tên màu đỏ'],
  ['Thi đấu đối kháng xong trả giáp ở đâu', [DH], 'Check-out'],
  ['Rời sân thi đấu đi lối nào', [DH], 'Exit Route'],
  // điểm danh HLV, VĐV qua ứng dụng (mã QR cá nhân)
  ['Điểm danh HLV VĐV bằng ứng dụng như thế nào?', [DH], 'mã QR'],
  ['Tải ứng dụng Đại hội Thể thao X ở đâu, có trên iOS và Android không?', [DH], 'App Store'],
  ['Đăng nhập ứng dụng Đại hội bằng tài khoản nào?', [DH], 'Số CCCD'],
  ['Mật khẩu mặc định ứng dụng Đại hội là gì?', [DH], 'Mật khẩu'],
  ['Tình nguyện viên quét mã QR ở cửa nhà thi đấu thế nào?', [DH], 'túc trực'],
  ['Mã QR cá nhân lấy ở mục nào trong ứng dụng?', [DH], 'QR của tôi'],
  ['Trọng tài có phải đăng nhập ứng dụng điểm danh không?', [DH], 'Trọng tài (TT)'],
  // hướng dẫn trao huy chương / khen thưởng
  ['Quy trình trao huy chương ở Đại hội như thế nào?', [DH], 'trao'],
  ['Ai là người trao huy chương và linh vật cho vận động viên?', [DH], 'lãnh đạo'],
  ['Thứ tự trao huy chương đồng, bạc, vàng', [DH], 'đồng'],
  ['Lễ trao huy chương cần mấy lễ tân, mấy MC?', [DH], 'lễ tân'],
  ['Khu vực chờ của vận động viên đạt huy chương ở đâu', [DH], 'chờ'],
  ['Tải hướng dẫn trao huy chương Đại hội', [DH], 'huy chương'],
  // lộ trình theo giai đoạn (Tổng quan)
  ['Đoàn em cần chuẩn bị những gì trước khi đến Đại hội?', [DH], 'Trước Đại hội'],
  ['Các bước tham gia Đại hội từ đăng ký đến ngày thi đấu', [DH], 'Lộ trình'],
  // phòng chống doping (Sổ tay của Tiểu ban Kiểm tra Doping)
  ['VĐV có bị kiểm tra doping không báo trước không?', [DH], 'không báo trước'],
  ['Cần dùng thuốc điều trị thì phải làm gì để không vi phạm doping?', [DH], 'Miễn trừ do điều trị'],
  ['Hạn nộp hồ sơ miễn trừ do điều trị TUE là khi nào', [DH], '30/9/2026'],
  ['Gửi hồ sơ TUE về email nào', [DH], 'VADA.TUEC'],
  ['Quy trình lấy mẫu nước tiểu có mấy bước', [DH], 'Chia mẫu'],
  ['Lấy mẫu máu cần ngồi nghỉ bao lâu', [DH], '10 phút'],
  ['VĐV chưa thành niên bị kiểm tra doping thì cần ai đi cùng', [DH], 'đại diện'],
  ['Salbutamol thuốc hen có bị cấm không', [DH], 'Salbutamol'],
  ['Danh mục chất cấm 2026 của WADA tải ở đâu', [DH], 'Danh mục cấm 2026'],
  ['Vi phạm doping bị xử lý thế nào, có bị tước huy chương không', [DH], 'huy chương'],
  ['Thực phẩm bổ sung có an toàn với kiểm tra doping không', [DH], 'thực phẩm bổ sung'],
  ['Ai là trưởng Tiểu ban Kiểm tra Doping', [DH], 'Lê Minh Hà'],
  ['Tra cứu thuốc có bị cấm không ở đâu', [DH], 'GlobalDRO'],
  ['Mẫu B là gì, khi nào được mở', [DH], 'Mẫu B'],
  // kỷ cương, kỷ luật thi đấu (Công văn 263/CMKT)
  ['Vận động viên bỏ cuộc thì phải làm thủ tục gì?', [DH], 'giải trình'],
  ['Bỏ cuộc vì chấn thương cần giấy tờ gì?', [DH], 'Bác sĩ'],
  ['Cho người khác mượn thẻ Đại hội có bị xử lý không?', [DH], 'mượn'],
  ['Vi phạm kỷ luật thi đấu bị xử lý thế nào?', [DH], 'truất quyền'],
  ['Công văn 263/CMKT nói về nội dung gì?', [DH], '263'],
  ['Tự ý bỏ cuộc thì kết quả có bị hủy không?', [DH], 'hủy bỏ'],
  ['Nhà báo có được vào khu vực kiểm tra doping không', [DH], 'Nhà báo'],
  ['Được hoãn kiểm tra doping để dự lễ trao huy chương không', [DH], 'trao giải'],
  // Le Khai mac 21/11/2026 (khan gia)
  ['Lễ Khai mạc Đại hội Thể thao toàn quốc lần thứ X diễn ra khi nào, ở đâu?', [DH], 'Công viên Bờ sông Sài Gòn'],
  ['Khán giả đổi vòng tay và check-in Lễ Khai mạc lúc mấy giờ?', [DH], '17:30'],
  ['Chương trình Thảm xanh Đại lộ vinh quang bắt đầu lúc nào?', [DH], '18:00'],
  ['Zone Toàn quốc có bao nhiêu ghế?', [DH], '360'],
  ['Chỗ ngồi xem Lễ Khai mạc được xếp theo thứ tự nào, Zone nào đầy trước?', [DH], 'Zone Toàn quốc'],
  ['Một mã QR đổi được mấy vòng tay tham dự Lễ Khai mạc?', [DH], '01 vòng tay'],
  ['Bãi giữ xe khán giả xem Lễ Khai mạc nằm ở đâu?', [DH], 'Bãi giữ xe khán giả'],
  ['Đến muộn sau 17:30 có được nhận vòng tay xem Lễ Khai mạc không?', [DH], 'từ chối'],
  ['Quy định dành cho khán giả tham gia Lễ Khai mạc xem ở đâu?', [DH], 'QUY ĐỊNH'],
  // Lich nam 2027: giai trong nuoc, hoat dong cua Lien doan, giai quoc te o nuoc ngoai
  ['Lịch hoạt động và thi đấu của Taekwondo Việt Nam năm 2027 có những gì?', ['/lich-thi-dau']],
  ['SEA Games 2027 tổ chức ở đâu, khi nào?', ['/lich-thi-dau'], 'Sarawak'],
  ['Giải vô địch thế giới Taekwondo 2027 tổ chức ở đâu?', ['/lich-thi-dau'], 'Astana'],
  ['Giải vô địch Đông Nam Á tháng 5 năm 2027', ['/lich-thi-dau'], 'Đông Nam Á'],
  ['Khóa đào tạo trọng tài quốc gia năm 2027 khi nào?', ['/lich-thi-dau'], 'trọng tài quốc gia'],
  ['Khóa bồi dưỡng huấn luyện viên toàn quốc năm 2027 vào tháng mấy?', ['/lich-thi-dau'], 'huấn luyện viên'],
  ['Giải Virtual Taekwondo thế giới 2027 tổ chức ở đâu?', ['/lich-thi-dau'], 'Muju'],
  ['Hanmadang 2027 biểu diễn công phá diễn ra khi nào?', ['/lich-thi-dau'], 'Hanmadang'],
  ['Giải CJ Vietnam Open 2027 ngày nào?', ['/lich-thi-dau'], '20–21/8/2027'],
  ['Giải vô địch Châu Á cadet junior 2027 tổ chức ở đâu?', ['/lich-thi-dau'], 'Chuncheon'],
  ['Kỳ thi thăng đẳng Kukkiwon đặc biệt năm 2027 khi nào?', ['/lich-thi-dau'], 'Kukkiwon'],
  ['Giải vô địch Taekwondo quốc gia 2027 tổ chức ở đâu?', ['/lich-thi-dau'], 'Đà Lạt'],
  // Ket qua thi dau Dai hoi X (24 noi dung)
  ['Ai giành huy chương vàng đối kháng nữ dưới 49kg ở Đại hội Thể thao toàn quốc?', [DH], 'Nguyễn Thị Mai'],
  ['Kết quả đối kháng nam dưới 63kg Đại hội X', [DH], 'Lê Tuấn'],
  ['Huy chương vàng đối kháng nam dưới 87kg Đại hội Thể thao toàn quốc lần thứ X', [DH], 'Trần Hồ Nhân Văn'],
  ['Kết quả đối kháng đồng đội nam Đại hội X', [DH], 'Võ Minh Mẫn'],
  ['Đội nào vô địch đối kháng đồng đội hỗn hợp?', [DH], 'Vĩnh Long'],
  ['Kết quả quyền cá nhân nữ Đại hội Thể thao toàn quốc', [DH], 'Nguyễn Phan Khánh Hân'],
  ['Bảng tổng sắp huy chương môn Taekwondo Đại hội X', [DH], 'Bảng tổng sắp'],
  // Hỏi ai vô địch: đoạn kết quả đúng nội dung phải đứng ĐẦU (phần tử thứ 4 = anchor), không bị đoạn trao huy chương / chương trình đè lên
  ['Ai giành huy chương vàng đối kháng đồng đội nữ tại Đại hội?', [DH], 'Đà Nẵng', 'doi-khang-dong-doi-nu'],
  ['Đối kháng đồng đội nam đội nào vô địch?', [DH], 'TP. Hồ Chí Minh', 'doi-khang-dong-doi-nam'],
  ['Đối kháng đồng đội hỗn hợp đội nào giành vàng?', [DH], 'Vĩnh Long', 'doi-khang-dong-doi-hon-hop'],
  ['Hạng 73kg nữ ai vô địch?', [DH], 'Nguyễn Thị Mỹ Dung', 'doi-khang-nu-73kg'],
  ['Hạng trên 87kg nam ai vô địch?', [DH], 'Lê Phi Hùng', 'doi-khang-nam-tren-87kg'],
  ['Ai vô địch quyền cá nhân nam?', [DH], 'Nguyễn Xuân Thành', 'quyen-ca-nhan-nam'],
  ['Quyền đôi nam nữ ai giành HCV?', [DH], 'Châu Tuyết Vân', 'quyen-doi-nam-nu'],
  ['quyen dong doi nu don vi nao vo dich?', [DH], 'Lâm Đồng', 'quyen-dong-doi-nu'],
  // Khoa dao tao, boi duong HLV toan quoc 2026 (Thong bao 189/TB-VTF)
  ['Khóa đào tạo bồi dưỡng HLV toàn quốc 2026 diễn ra khi nào, ở đâu?', [KH], 'Tân Sơn Nhất'],
  ['Hạn đăng ký khóa HLV 2026 là khi nào?', [KH], '23:00 ngày 17 tháng 12 năm 2026'],
  ['Học phí lớp huấn luyện viên cao cấp khóa HLV 2026 bao nhiêu?', [KH], '3.300.000 đồng'],
  ['Điều kiện tham dự lớp huấn luyện viên nâng cao là gì?', [KH], 'Từ 25 tuổi trở lên'],
  ['Đăng ký khóa học HLV ở đâu, đăng ký chung hay riêng?', [KH], 'đăng ký riêng cho 2 sự kiện'],
  ['Kiểm tra danh sách tuyển chọn HĐKT giám sát giám khảo ở đâu?', [KH], 'Kiểm tra danh sách và kết quả tham dự tuyển chọn HĐKT-GSGK'],
  ['Lệ phí thi thăng 5 đẳng tháng 12 năm 2026 bao nhiêu?', [KH], '1.200.000 đồng'],
  ['Ngày 22/12 khóa HLV học gì?', [KH], 'Dinh dưỡng & Bệnh béo phì'],
  ['Hồ sơ tham dự khóa HLV gồm những gì?', [KH], '04 ảnh thẻ'],
  ['Giảng viên khóa HLV 2026 là ai?', [KH], 'Lê Thanh Liêm'],
  ['Thi cuối khóa HLV trực tuyến vào đâu?', [KH], 'Học & Thi'],
  // quy trinh 6 buoc dang ky khoa HLV (ban huong dan 11/12/2026)
  ['Đăng ký khóa HLV gồm mấy bước?', [KH], 'Quy trình 6 bước'],
  ['Kiểm tra, cập nhật thông tin hội viên và Gmail để thi ở đâu?', [KH], 'Cổng thông tin hội viên'],
  ['Nộp lệ phí khóa HLV cho ai, trước ngày nào?', [KH], 'chủ quản'],
  ['Cần nộp mấy ảnh thẻ cho khóa HLV?', [KH], '04 ảnh thẻ'],
  ['Phía sau ảnh thẻ phải ghi gì?', [KH], 'Mã HV'],
  ['HLV học lại lớp cũ cần nộp hồ sơ gì?', [KH], 'photo Thẻ HLV'],
  ['Chủ quản đơn vị chốt danh sách khóa HLV khi nào?', [KH], '14 – 17/12/2026'],
  // phong dang cap VDV 2026 (Quyet dinh 193/QD-VTF ngay 31/12/2026)
  ['Quyết định phong đẳng cấp vận động viên Taekwondo năm 2026', ['/van-ban', '/tin-tuc/phong-dang-cap-van-dong-vien-taekwondo-nam-2026'], '193/QĐ-VTF'],
  ['Năm 2026 có bao nhiêu vận động viên được phong Kiện tướng?', ['/van-ban', '/tin-tuc/phong-dang-cap-van-dong-vien-taekwondo-nam-2026'], '201'],
  ['Danh sách vận động viên được phong Cấp 1, Cấp 2 năm 2026 xem ở đâu?', ['/van-ban', '/tin-tuc/phong-dang-cap-van-dong-vien-taekwondo-nam-2026'], 'Cấp 2'],
  ['Vận động viên Lò Tiến Đại có được phong đẳng cấp năm 2026 không?', ['/tin-tuc/phong-dang-cap-van-dong-vien-taekwondo-nam-2026'], 'Lò Tiến Đại'],
  ['Đặng Quách Kiến Phúc được phong cấp mấy?', ['/tin-tuc/phong-dang-cap-van-dong-vien-taekwondo-nam-2026'], 'Đặng Quách Kiến Phúc'],
];

export function runEval(dist, { k = 5, verbose = false } = {}) {
  const kb = JSON.parse(fs.readFileSync(path.join(dist, 'chat-kb.json'), 'utf8'));
  const index = buildIndex(kb);
  const fails = [];
  let hit = 0;
  for (const [q, pages, must, first] of CASES) {
    const top = search(index, q, { k });
    const ok = (!first || top[0]?.c.a === first) && top.some(r => pages.includes(r.c.p) && (!must || r.c.t.toLowerCase().includes(must.toLowerCase())));
    if (ok) hit++; else fails.push(`${q} -> ${top.map(r => r.c.p + '#' + r.c.a).join(' | ')}`);
    if (verbose) console.log(ok ? 'OK  ' : 'FAIL', q, '=>', top.map(r => `${r.c.p}#${r.c.a}(${r.score.toFixed(1)})`).join(' '));
  }
  return { total: CASES.length, hit, fails };
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const r = runEval(path.resolve(process.argv[2] || 'dist'), { verbose: true });
  console.log(`\n${r.hit}/${r.total}`);
  process.exit(r.fails.length > r.total * 0.1 ? 1 : 0);
}
