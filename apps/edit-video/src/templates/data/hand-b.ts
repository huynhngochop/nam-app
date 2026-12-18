// Mẫu nổi bật thiết kế tay (phần 2). Cú pháp: xem ../dsl.ts. Mã mẫu không được đổi sau khi phát hành.
export default `
@h-021 | Quán quen | am-thuc | 4:5 | am-ap | cam-dat | 96 | quán ăn, cà phê
s 4 p ken-in ca-phe > dissolve
s 4 * pan-right = > slide-right
s 4 v drift = > dissolve
s 4 p ken-out =
t title 0-1 patrick-hand rise-letters title-bottom Quán quen
t end 3 = fade-in title-center Hẹn bữa sau

@h-022 | Một món một phút | am-thuc | 9:16 | toi-gian | toi-gian | 110 | công thức, mẹo bếp
s 4 v none trong-treo > slide-left
s 4 v drift = > slide-left
s 4 v none = > slide-left
s 4 v drift = > fade
s 4 p ken-in =
t title 0-0 montserrat slide-up corner-tl Món ngon 1 phút
t cap 1-1 lexend fade-in caption-bottom Bước 1
t cap 2-2 = fade-in caption-bottom Bước 2
t cap 3-3 = fade-in caption-bottom Bước 3
t end 4 montserrat underline title-center Thử ngay nhé

@h-023 | Không bỏ cuộc | the-thao | 9:16 | manh-me | den-vang | 140 | gym, tập luyện
s 2 v punch tuong-phan > whip-left
s 2 v shake = > zoom-blur
s 2 v punch = > glitch
s 2 v shake = > flash
s 2 v punch = > zoom-blur
s 2 v shake = > split-h
s 4 v pan-up =
t title 0-1 anton stamp big-stroke Không bỏ cuộc
t end 6 = stretch title-center Hẹn buổi sau

@h-024 | Về đích | the-thao | 16:9 | dien-anh | xanh-dem | 110 | chạy bộ, marathon
s 4 v pan-right xanh-cam > dip-black
s 4 v pan-left = > wipe-left
s 4 v ken-in = > slide-right
s 4 v drift = > dip-black
s 4 p ken-out =
t title 0-1 oswald spotlight lower-third Về đích!
t end 4 = stretch title-center Kỷ lục mới

@h-025 | Trận cầu | the-thao | 9:16 | nang-dong | ruc-ro | 124 | bóng đá, đội
s 2 v punch ruc-ro > whip-right
s 2 v tilt-left = > zoom-blur
s 2 v punch = > push-up
s 2 v tilt-left = > glitch
s 4 v punch = > flash
s 4 p pan-up =
t title 0-1 bungee stamp band Vào trận!
t end 5 = zoom-in title-center Chiến thắng

@h-026 | Boss nhà mình | thu-cung | 9:16 | hai-huoc | pastel | 124 | chó, mèo, pet
s 2 p punch keo-ngot > spin-cw
s 2 p tilt-left = > zoom-in
s 2 p tilt-right = > swirl
s 2 v punch = > whip-up
s 4 v shake = > zoom-in
s 2 p punch =
t title 0-1 bungee elastic big-stroke Boss nhà mình
t cap 3-3 lexend bounce caption-bottom Nghịch ngợm
t end 5 bungee bounce title-center Hết phim rồi

@h-027 | Bé ngủ ngon | thu-cung | 1:1 | binh-yen | bac-ha | 80 | mèo, ngủ
s 6 v ken-in diu-mat > dissolve
s 6 p drift = > fade
s 6 p ken-out =
t title 0-1 nunito fade-in title-center Bé ngủ ngon
t end 2 = blur-in title-bottom Suỵt, nhỏ tiếng thôi

@h-028 | Hàng mới về | ban-hang | 9:16 | nang-dong | den-vang | 124 | sản phẩm, giới thiệu
s 2 v punch tuong-phan > flash
s 2 p tilt-left = > whip-right
s 2 p punch = > push-up
s 2 p tilt-left = > whip-right
s 4 v punch = > zoom-blur
s 4 p ken-in =
t title 0-1 anton stamp big-stroke Hàng mới về
t cap 2-3 lexend slide-left caption-bottom Nhiều màu để chọn
t end 5 anton zoom-in band Đặt hàng ngay

@h-029 | Sản phẩm tối giản | ban-hang | 1:1 | toi-gian | trang-den | 96 | sản phẩm, shop
s 4 p none sang-mai > slide-left
s 4 p drift = > push-left
s 4 p none = > slide-left
s 4 p ken-in =
t title 0-1 montserrat slide-up corner-tl Sản phẩm nổi bật
t cap 1-2 lexend highlight caption-bottom Chất lượng thật
t end 3 montserrat underline title-center Nhắn shop nhé

@h-030 | Giảm giá sốc | ban-hang | 4:5 | ruc-ro | ruc-ro | 140 | khuyến mãi, sale
s 2 p punch pop > flash
s 2 p shake = > zoom-blur
s 2 p punch = > flash
s 2 p shake = > diamond
s 4 p punch =
t title 0-2 anton stamp big-stroke Giảm giá sốc
t end 4 = neon title-center Số lượng có hạn

@h-031 | Mẹo 3 bước | meo-hay | 9:16 | toi-gian | pastel | 110 | mẹo vặt, hướng dẫn
s 4 p ken-in trong-treo > slide-up
s 4 v none = > slide-up
s 4 v none = > slide-up
s 4 v none = > fade
s 4 p drift =
t title 0-0 lexend typewriter title-center 3 bước đơn giản
t cap 1-1 = highlight caption-bottom Bước 1
t cap 2-2 = highlight caption-bottom Bước 2
t cap 3-3 = highlight caption-bottom Bước 3
t end 4 lexend fade-in title-center Lưu lại dùng dần

@h-032 | Bạn đã biết chưa? | meo-hay | 9:16 | hai-huoc | den-vang | 124 | mẹo, sự thật thú vị
s 2 p punch pop > zoom-in
s 4 v tilt-left = > whip-up
s 4 v tilt-right = > zoom-in
s 4 p punch =
t title 0-1 bungee shake big-stroke Bạn đã biết chưa?
t end 3 = bounce title-center Theo dõi để xem thêm

@h-033 | Nhìn lại một năm | ky-niem | 16:9 | hoai-niem | nau-co | 110 | tổng kết năm
s 4 p ken-in hoai-niem > film-burn
s 2 p ~ = > dissolve
s 2 p ~ = > dissolve
s 2 p ~ = > light-leak
s 2 p ~ = > dissolve
s 4 v drift = > film-burn
s 4 p ken-in =
t title 0-1 playfair fade-letters lower-third Nhìn lại một năm
t cap 3-3 lexend fade-in caption-bottom Những người bạn
t end 6 playfair blur-in title-center Cảm ơn những ngày qua

@h-034 | Ngày ấy | ky-niem | 1:1 | binh-yen | lua-chin | 80 | hồi ức
s 6 p ken-in dong-lua > dissolve
s 6 p ken-out = > light-leak
s 6 p drift =
t title 0-1 dancing-script rise-letters title-center Ngày ấy
t end 2 = fade-in title-bottom Mãi nhớ

@h-035 | Ngày tốt nghiệp | hoc-tap | 9:16 | vui-tuoi | bien | 110 | tốt nghiệp, lớp
s 4 p ken-in tuoi-tan > zoom-in
s 2 p ~ = > whip-left
s 2 p ~ = > whip-left
s 2 p ~ = > slide-up
s 4 v punch = > flash
s 4 p ken-in =
t title 0-1 nunito pop-in title-center Ngày tốt nghiệp
t cap 3-3 lexend spring caption-bottom Bạn cùng bàn
t end 5 nunito bounce title-center Đi tiếp thôi

@h-036 | Mùa thi | hoc-tap | 4:5 | toi-gian | bang | 96 | ôn thi, học bài
s 4 p none sang-mai > slide-left
s 4 p drift = > push-left
s 4 p none = > fade
s 4 p ken-in =
t title 0-1 montserrat typewriter corner-tl Mùa thi
t end 3 = slide-up title-center Chúc thi tốt

@h-037 | Phối đồ dễ | thoi-trang | 9:16 | sang-trong | toi-gian | 124 | outfit, lookbook
s 2 p ken-in bac > slide-left
s 2 p ~ = > slide-left
s 2 p ~ = > slide-left
s 2 p ~ = > split-h
s 4 v drift = > fade
s 4 p ken-in =
t title 0-1 playfair stretch title-center Phối đồ dễ
t cap 1-3 montserrat slide-up lower-third Áo · Quần · Phụ kiện
t end 5 playfair fade-letters title-center Bạn thích bộ nào?

@h-038 | Đường phố | thoi-trang | 4:5 | manh-me | dien-anh | 124 | street style
s 2 p punch than-chi > whip-left
s 2 p shake = > split-h
s 2 p punch = > zoom-blur
s 4 v pan-up = > flash
s 4 p punch =
t title 0-1 anton stretch big-stroke Phong cách riêng
t end 4 = stamp corner-br Lưu lại nhé

@h-039 | Chậm lại một chút | thien-nhien | 16:9 | binh-yen | xanh-la | 80 | thiên nhiên, rừng
s 6 v pan-right nui-rung > dissolve
s 6 v pan-left = > ripple
s 6 v ken-in = > light-leak
s 6 v drift =
t title 0-1 lexend blur-in title-center Chậm lại một chút
t end 3 = fade-letters title-bottom Hít thở sâu

@h-040 | Đêm hội | le-hoi | 9:16 | ruc-ro | neon-xanh | 140 | lễ hội, âm nhạc
s 2 v punch neon > flash
s 2 v shake = > glitch
s 2 v punch = > zoom-blur
s 2 v tilt-right = > whip-down
s 4 v punch = > spin-ccw
s 4 p ken-in =
t title 0-1 bungee neon big-stroke Đêm hội
t cap 2-3 lexend pop-in caption-bottom Âm nhạc
t end 5 bungee glitch title-center Vui hết mình

@h-041 | Trung thu | le-hoi | 1:1 | am-ap | lua-chin | 96 | trung thu, đèn lồng
s 4 p ken-in nang-som > circle-open
s 4 * drift = > dissolve
s 4 p ken-out = > light-leak
s 4 v ken-in =
t title 0-1 lobster wave title-center Trung thu vui
t end 3 = fade-in title-bottom Trăng tròn đoàn viên

@h-042 | Giáng sinh | le-hoi | 9:16 | vui-tuoi | xanh-la | 110 | Noel, giáng sinh
s 4 p ken-in trong-treo > zoom-in
s 2 p ~ = > slide-up
s 2 p ~ = > whip-left
s 4 v drift = > zoom-in
s 4 p punch =
t title 0-1 lobster drop title-center Giáng sinh an lành
t end 4 = bounce title-center Hẹn mùa lễ sau
`;
