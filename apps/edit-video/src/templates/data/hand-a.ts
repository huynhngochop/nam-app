// Mẫu nổi bật thiết kế tay (phần 1). Cú pháp: xem ../dsl.ts. Mã mẫu không được đổi sau khi phát hành.
export default `
@h-001 | Hè rực rỡ | du-lich | 9:16 | vui-tuoi | nang-he | 124 | biển, hè, bạn bè
s 4 p ken-in nang-vang > whip-left
s 2 * pan-left = > whip-left
s 2 * pan-right = > zoom-in
s 4 v punch = > whip-left
s 2 p ken-in = > flash
s 4 * ken-out =
t title 0-1 pacifico pop-in title-center Hè này đi đâu?
t end 5 = bounce title-center Hẹn mùa hè sau

@h-002 | Phượt núi | du-lich | 9:16 | dien-anh | dien-anh | 96 | núi, phượt, săn mây
s 6 v pan-right xanh-cam > dip-black
s 4 v pan-left = > fade
s 4 * ken-in = > fade
s 6 v drift = > dip-black
s 6 p ken-out =
t title 0-0 oswald spotlight lower-third Lên đường
t cap 2-2 lexend fade-in caption-bottom Mây ở dưới chân
t end 4 oswald fade-letters title-center Còn đi tiếp

@h-003 | Biển gọi | du-lich | 4:5 | binh-yen | bien | 80 | biển, nghỉ dưỡng
s 6 v ken-in bien-xanh > dissolve
s 6 p pan-left = > ripple
s 6 p ken-out = > dissolve
s 6 v drift =
t title 0-1 dancing-script blur-in title-center Biển gọi
t end 3 = fade-in title-bottom Muốn ở lại thêm

@h-004 | Nhật ký chuyến đi | du-lich | 16:9 | hoai-niem | nau-co | 96 | vlog, nhật ký
s 4 v ken-in phim-90 > film-burn
s 4 * pan-right = > light-leak
s 4 * ken-out = > dissolve
s 4 * pan-left = > film-burn
s 4 v ken-in = > light-leak
s 4 p drift =
t title 0-1 patrick-hand typewriter lower-third Nhật ký chuyến đi
t cap 3-3 lexend fade-in caption-bottom Ngày thứ hai
t end 5 patrick-hand typewriter title-center Hẹn gặp lại

@h-005 | Cơm nhà | gia-dinh | 9:16 | am-ap | kem | 96 | gia đình, bữa cơm
s 4 p ken-in am-ap > dissolve
s 4 * pan-left = > circle-open
s 4 * ken-out = > dissolve
s 4 v drift = > light-leak
s 4 p ken-in =
t title 0-1 nunito rise-letters title-center Bữa cơm gia đình
t end 4 = fade-in title-bottom Thương cả nhà

@h-006 | Con lớn từng ngày | gia-dinh | 1:1 | am-ap | hong-dao | 110 | em bé, con
s 4 p ken-in diu-dang > circle-open
s 2 p ~ = > slide-right
s 2 p ~ = > slide-right
s 2 p ~ = > slide-right
s 4 * ken-in = > dissolve
s 4 p ken-out =
t title 0-0 lobster bounce title-center Con lớn rồi
t cap 3-3 lexend slide-up caption-bottom Mỗi ngày một khác
t end 5 lobster fade-in title-center Yêu con nhiều

@h-007 | Cả nhà cười | gia-dinh | 9:16 | hai-huoc | nang-he | 124 | vui nhộn, gia đình
s 2 p punch keo-ngot > spin-cw
s 2 p shake = > zoom-in
s 2 * punch = > whip-up
s 2 * tilt-left = > spin-cw
s 4 v punch = > zoom-in
s 2 p tilt-right =
t title 0-1 bungee bounce big-stroke Cả nhà mình
t end 5 = shake title-center Lại nữa nè!

@h-008 | Chuyện chúng mình | tinh-yeu | 9:16 | lang-man | hong-dao | 80 | tình yêu, cặp đôi
s 6 p ken-in hong-phan > heart
s 4 p ~ = > dissolve
s 4 p ~ = > light-leak
s 6 v drift = > dip-white
s 6 p ken-in =
t title 0-1 dancing-script fade-letters title-center Chuyện của chúng mình
t cap 2-2 lexend fade-in caption-bottom Từng khoảnh khắc
t end 4 dancing-script blur-in title-center Mãi yêu

@h-009 | Hẹn hò cuối tuần | tinh-yeu | 4:5 | lang-man | dao-xuan | 96 | hẹn hò
s 4 p ken-in mong-mo > dissolve
s 4 * pan-right = > circle-open
s 4 * ken-out = > dissolve
s 4 p ken-in =
t title 0-1 playfair rise-letters title-bottom Cuối tuần bên nhau
t end 3 = fade-in title-center Hẹn lần sau

@h-010 | Thư tình | tinh-yeu | 16:9 | hoai-niem | kem | 80 | kỷ niệm yêu
s 6 v ken-in anh-lien > light-leak
s 6 p drift = > film-burn
s 6 p ken-out = > dissolve
s 6 v ken-in =
t title 0-1 patrick-hand typewriter lower-third Gửi em
t end 3 = typewriter title-center Cảm ơn vì đã đến

@h-011 | Thổi nến | sinh-nhat | 9:16 | vui-tuoi | ruc-ro | 124 | sinh nhật, tiệc
s 2 p punch ruc-ro > flash
s 2 p ~ = > zoom-in
s 2 p punch = > whip-left
s 2 p ~ = > zoom-in
s 4 v ken-in = > flash
s 4 p punch =
t title 0-1 bungee pop-in big-stroke Chúc mừng sinh nhật!
t cap 4-4 lexend spring caption-bottom Ước gì đi nào
t end 5 bungee bounce title-center Tuổi mới thật vui

@h-012 | Tuổi mới dịu dàng | sinh-nhat | 1:1 | lang-man | tim-mong | 96 | sinh nhật
s 4 p ken-in mong-mo > dissolve
s 4 p ~ = > heart
s 4 * drift = > dissolve
s 4 p ken-in =
t title 0-1 dancing-script fade-letters title-center Thêm một tuổi mới
t end 3 = blur-in title-center Luôn hạnh phúc nhé

@h-013 | Tiệc bất ngờ | sinh-nhat | 9:16 | ruc-ro | neon-hong | 140 | tiệc, party
s 1 p punch neon > flash
s 1 p shake = > glitch
s 1 p punch = > flash
s 1 p shake = > zoom-blur
s 2 * punch = > spin-ccw
s 2 * tilt-right = > flash
s 4 v punch = > diamond
s 4 p ken-in =
t title 0-3 anton neon big-stroke Bất ngờ chưa!
t end 7 anton stamp title-center Quẩy tiếp

@h-014 | Xuân sum vầy | tet | 9:16 | am-ap | do-tet | 96 | Tết, sum vầy
s 4 p ken-in am-ap > dissolve
s 4 * pan-left = > circle-open
s 4 * ken-out = > light-leak
s 4 v drift = > dissolve
s 4 p ken-in =
t title 0-1 lobster rise-letters title-center Tết sum vầy
t cap 2-2 lexend fade-in caption-bottom Cả nhà đông đủ
t end 4 lobster fade-in title-center Năm mới bình an

@h-015 | Chúc Tết rực rỡ | tet | 1:1 | ruc-ro | do-tet | 124 | chúc Tết, lì xì
s 2 p punch ruc-ro > flash
s 2 p ~ = > zoom-blur
s 2 p punch = > diamond
s 4 v ken-in = > flash
s 4 p punch =
t title 0-1 bungee neon big-stroke Chúc mừng năm mới
t end 4 = stamp title-center Vạn sự như ý

@h-016 | Xuân sang trọng | tet | 4:5 | sang-trong | vang-kim | 80 | Tết, thiệp
s 6 p ken-in mat-ong > fade
s 6 p ken-out = > split-h
s 6 v drift = > dip-black
s 6 p ken-in =
t title 0-1 playfair spotlight title-center An khang thịnh vượng
t end 3 = fade-letters lower-third Xuân an lành

@h-017 | Ngày chung đôi | dam-cuoi | 9:16 | lang-man | kem | 80 | cưới, cô dâu
s 6 v ken-in sua > dip-white
s 6 p pan-right = > dissolve
s 6 p ken-out = > heart
s 6 v drift = > light-leak
s 6 p ken-in =
t title 0-1 dancing-script fade-letters title-center Ngày chung đôi
t cap 2-2 lexend fade-in caption-bottom Lời hứa bên nhau
t end 4 dancing-script blur-in title-center Hạnh phúc trọn đời

@h-018 | Lễ thành hôn | dam-cuoi | 16:9 | dien-anh | vang-kim | 96 | phóng sự cưới
s 6 v pan-right dien-anh > dip-black
s 4 v pan-left = > fade
s 4 * ken-in = > fade
s 4 * ken-out = > split-v
s 6 v drift = > dip-black
s 6 p ken-in =
t title 0-1 playfair spotlight lower-third Lễ thành hôn
t end 5 = fade-letters title-center Cảm ơn mọi người

@h-019 | Thiệp cưới | dam-cuoi | 4:5 | sang-trong | toi-gian | 96 | thiệp mời
s 4 p ken-in sua > fade
s 4 p ken-out = > slide-left
s 4 p drift = > fade
s 4 p ken-in =
t title 0-1 playfair slide-up title-center Trân trọng kính mời
t end 3 montserrat fade-letters lower-third Về chung một nhà

@h-020 | Món ngon nhà làm | am-thuc | 9:16 | vui-tuoi | nang-he | 110 | nấu ăn, công thức
s 2 v ken-in mon-ngon > zoom-in
s 2 v punch = > whip-left
s 2 * pan-left = > zoom-in
s 2 * punch = > whip-left
s 4 v ken-in = > flash
s 4 p punch =
t title 0-1 nunito bounce big-stroke Vào bếp thôi
t cap 2-3 lexend slide-up caption-bottom Nêm nếm vừa ăn
t end 5 nunito pop-in title-center Chúc ngon miệng
`;
