/**
 * Phong cách (tâm trạng) và chủ đề. Mỗi tâm trạng là một "luật thẩm mỹ": chỉ những bảng màu, font, bộ lọc,
 * chuyển cảnh, hiệu ứng chữ, chuyển động và nhịp hợp nhau mới được ghép. Bộ sinh tổ hợp chỉ chọn trong các
 * danh sách này, nên mẫu nào sinh ra cũng hợp lệ mà không cần lưu danh sách mẫu đã duyệt.
 *
 * Đổi danh sách của một tâm trạng làm đổi các mẫu sinh ra: phải tăng GEN_VERSION trong generator.ts.
 */
import { RHYTHMS, type Pace, type Rhythm } from './library';

export type MoodStyle = {
  id: string;
  name: string;
  pace: Pace[];
  palettes: string[];
  fonts: string[];
  filters: string[];
  transitions: string[];
  anims: string[];
  motions: string[];
  layouts: string[];
};

export type Theme = {
  id: string;
  name: string;
  /** Từ khóa tìm kiếm thêm, viết bỏ dấu. */
  keywords: string[];
  moods: string[];
  titles: string[];
  captions: string[];
  endings: string[];
};

const L = (s: string) => s.trim().split(/\s+/);

function mood(
  id: string,
  name: string,
  pace: string,
  palettes: string,
  fonts: string,
  filters: string,
  transitions: string,
  anims: string,
  motions: string,
  layouts: string,
): MoodStyle {
  return {
    id,
    name,
    pace: L(pace) as Pace[],
    palettes: L(palettes),
    fonts: L(fonts),
    filters: L(filters),
    transitions: L(transitions),
    anims: L(anims),
    motions: L(motions),
    layouts: L(layouts),
  };
}

// prettier-ignore
export const MOODS: MoodStyle[] = [
  mood('vui-tuoi', 'Vui tươi', 'fast medium',
    'nang-he ruc-ro pastel bac-ha hong-dao bien', 'pacifico nunito bungee lobster',
    'tuoi-tan nang-vang keo-ngot nhiet-doi trong-treo ruc-ro', 'whip-left zoom-in slide-up push-left spin-cw flash',
    'pop-in bounce spring wave drop', 'punch ken-in pan-left drift', 'title-center big-stroke band title-top'),
  mood('lang-man', 'Lãng mạn', 'slow medium',
    'hong-dao dao-xuan tim-mong hoang-hon kem vang-kim', 'dancing-script playfair lobster pacifico',
    'hong-phan mong-mo diu-dang hoang-hon hoa-dao sua', 'dissolve heart light-leak fade circle-open dip-white',
    'fade-in fade-letters blur-in rise-letters zoom-out', 'ken-in ken-out drift pan-right',
    'title-center title-bottom lower-third split'),
  mood('sang-trong', 'Sang trọng', 'slow medium',
    'vang-kim den-vang kem toi-gian dien-anh xanh-dem', 'playfair montserrat oswald be-vietnam-pro',
    'tram bac dien-anh sua den-trang mat-ong', 'fade dip-black slide-left wipe-right split-h zoom-out',
    'fade-letters slide-up spotlight stretch blur-in', 'ken-in ken-out pan-left drift',
    'title-center lower-third corner-br split'),
  mood('nang-dong', 'Năng động', 'fast',
    'ruc-ro den-vang neon-xanh bien nang-he xanh-dem', 'bungee anton oswald montserrat',
    'ruc-ro tuong-phan pop pho-dem nhiet-doi neon', 'whip-right zoom-blur glitch push-up spin-ccw flash',
    'stamp shake slide-left zoom-in glitch', 'punch shake pan-up tilt-left', 'big-stroke band title-top corner-tl'),
  mood('hoai-niem', 'Hoài niệm', 'slow medium',
    'nau-co kem cam-dat lua-chin hoang-hon trang-den', 'patrick-hand playfair dancing-script lexend',
    'phim-cu phim-70 phim-90 anh-lien hoai-niem nau-co', 'film-burn light-leak dissolve dip-black fade blinds-h',
    'typewriter fade-in blur-in fade-letters roll', 'ken-in ken-out drift pan-right',
    'lower-third title-bottom corner-tl caption-bottom'),
  mood('binh-yen', 'Bình yên', 'slow',
    'bac-ha bang pastel xanh-la lua-chin toi-gian', 'lexend nunito playfair dancing-script',
    'suong-mai troi-xanh nui-rung dong-lua sen diu-mat', 'dissolve fade ripple wipe-up dip-white light-leak',
    'fade-in blur-in rise-letters fade-letters slide-up', 'ken-in ken-out pan-left drift',
    'title-center lower-third title-bottom caption-bottom'),
  mood('hai-huoc', 'Hài hước', 'fast medium',
    'nang-he ruc-ro neon-hong pastel bac-ha den-vang', 'bungee patrick-hand pacifico nunito',
    'pop keo-ngot tuoi-tan ruc-ro nhiet-doi trong-treo', 'spin-cw zoom-in swirl pixelate whip-up glitch',
    'bounce shake elastic spring flip-y', 'punch shake tilt-right tilt-left', 'big-stroke band corner-tl title-top'),
  mood('dien-anh', 'Điện ảnh', 'slow medium',
    'dien-anh xanh-dem den-vang trang-den vang-kim cam-dat', 'oswald playfair anton montserrat',
    'dien-anh xanh-cam tram bi-an hung pho-dem', 'dip-black fade wipe-left slide-right zoom-out split-v',
    'spotlight fade-letters stretch blur-in slide-up', 'ken-in pan-right pan-left drift',
    'lower-third title-center split corner-br'),
  mood('toi-gian', 'Tối giản', 'medium slow',
    'toi-gian trang-den kem pastel bang xanh-dem', 'montserrat lexend be-vietnam-pro oswald',
    'goc trong-treo sang-mai mem-mai bac den-trang', 'fade slide-left push-left wipe-right slide-up dip-white',
    'slide-up fade-in typewriter underline highlight', 'none drift ken-in pan-up',
    'caption-bottom corner-tl lower-third title-top'),
  mood('ruc-ro', 'Rực rỡ', 'fast medium',
    'neon-hong neon-xanh ruc-ro do-tet den-vang nang-he', 'bungee anton lobster pacifico',
    'neon ruc-ro pop keo-ngot nhiet-doi pho-dem', 'flash zoom-blur spin-ccw glitch diamond whip-down',
    'neon pop-in zoom-in glitch stamp', 'punch shake ken-in tilt-right', 'big-stroke title-center band split'),
  mood('am-ap', 'Ấm áp', 'medium slow',
    'kem cam-dat hoang-hon lua-chin do-tet hong-dao', 'nunito patrick-hand lobster be-vietnam-pro',
    'am-ap mat-ong nang-som cam-dao ca-phe mua-thu', 'dissolve fade circle-open slide-right light-leak push-right',
    'fade-in rise-letters bounce slide-up wave', 'ken-in ken-out drift pan-left',
    'title-center lower-third title-bottom band'),
  mood('manh-me', 'Mạnh mẽ', 'fast medium',
    'den-vang dien-anh ruc-ro xanh-dem do-tet neon-xanh', 'anton oswald bungee montserrat',
    'tuong-phan than-chi xanh-cam tram den-trang lanh', 'whip-left zoom-blur push-down glitch split-h flash',
    'stamp slide-right stretch shake zoom-in', 'punch shake pan-up tilt-left', 'big-stroke title-top band corner-br'),
];

function theme(id: string, name: string, keywords: string, moods: string, texts: string): Theme {
  const [titles, captions, endings] = texts.split('|').map((part) =>
    part
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean),
  );
  return { id, name, keywords: keywords.split(',').map((s) => s.trim()), moods: L(moods), titles, captions, endings };
}

// prettier-ignore
export const THEMES: Theme[] = [
  theme('du-lich', 'Du lịch', 'di choi, chuyen di, phuot, bien, nui, travel', 'vui-tuoi nang-dong binh-yen dien-anh hoai-niem ruc-ro',
    'Lên đường thôi!; Chuyến đi đáng nhớ; Đi để trở về; Xách ba lô lên; Một ngày rong chơi; Hè này đi đâu? | Nơi này đẹp quá; Ăn gì ở đây?; Ngắm bình minh; Đường xa vui vẻ | Hẹn gặp lại; Còn đi tiếp; Lưu lại kỷ niệm'),
  theme('gia-dinh', 'Gia đình', 'nha, bo me, con, ong ba, family', 'am-ap vui-tuoi hoai-niem binh-yen hai-huoc',
    'Nhà là nơi để về; Cả nhà mình; Bữa cơm gia đình; Cuối tuần bên nhau; Con lớn rồi | Những ngày bình yên; Tiếng cười cả nhà; Thương lắm | Yêu cả nhà; Mãi bên nhau; Gia đình là tất cả'),
  theme('tinh-yeu', 'Tình yêu', 'nguoi yeu, valentine, hen ho, cap doi, love', 'lang-man hoai-niem sang-trong dien-anh am-ap',
    'Chuyện của chúng mình; Gặp em là may mắn; Mình yêu nhau đi; Ngày đầu tiên; Bên nhau | Từng khoảnh khắc; Cùng nhau đi khắp nơi; Nắm tay thật chặt | Mãi yêu; Cảm ơn vì đã đến; Còn nhiều năm nữa'),
  theme('sinh-nhat', 'Sinh nhật', 'happy birthday, tiec, thoi nen, banh kem', 'vui-tuoi ruc-ro hai-huoc am-ap lang-man',
    'Chúc mừng sinh nhật!; Thêm một tuổi mới; Thổi nến nào!; Tuổi mới rực rỡ; Ngày của bạn | Ước điều gì đi; Bánh kem và bạn bè; Cười thật tươi | Tuổi mới thật vui; Luôn hạnh phúc nhé; Hẹn sinh nhật sau'),
  theme('tet', 'Tết', 'nam moi, xuan, tet nguyen dan, li xi, chuc tet', 'ruc-ro am-ap vui-tuoi sang-trong hoai-niem',
    'Chúc mừng năm mới; Tết sum vầy; Xuân về rồi; An khang thịnh vượng; Vạn sự như ý | Gói bánh chưng; Đi chợ hoa; Lì xì đỏ thắm | Năm mới bình an; Tết đủ đầy; Xuân an lành'),
  theme('dam-cuoi', 'Đám cưới', 'cuoi, wedding, co dau, chu re, ngay cuoi', 'lang-man sang-trong dien-anh am-ap',
    'Ngày chung đôi; Về chung một nhà; Trăm năm hạnh phúc; Lễ thành hôn; Chuyện tình mình | Lời hứa bên nhau; Khoảnh khắc trao nhẫn; Cùng nhau từ hôm nay | Hạnh phúc trọn đời; Cảm ơn mọi người; Mãi bên nhau'),
  theme('am-thuc', 'Ẩm thực', 'do an, mon an, nau an, quan an, food, an uong', 'vui-tuoi am-ap toi-gian nang-dong ruc-ro',
    'Ăn gì hôm nay?; Món ngon mỗi ngày; Vào bếp thôi; Quán quen; Ngon khó cưỡng | Nguyên liệu tươi; Nêm nếm vừa ăn; Thơm lừng | Chúc ngon miệng; Thử ngay nhé; Hẹn bữa sau'),
  theme('the-thao', 'Thể thao', 'tap gym, bong da, chay bo, yoga, the duc', 'nang-dong manh-me dien-anh ruc-ro',
    'Không bỏ cuộc; Tập luyện mỗi ngày; Về đích!; Mạnh mẽ hơn; Bứt phá | Thêm một hiệp; Đổ mồ hôi; Kỷ lục mới | Hẹn buổi sau; Cố lên!; Chiến thắng'),
  theme('thu-cung', 'Thú cưng', 'cho, meo, pet, cun, boss', 'hai-huoc vui-tuoi am-ap binh-yen',
    'Boss nhà mình; Một ngày của bé; Ai cưng nhất?; Đáng yêu quá trời; Hoàng thượng đây | Ăn ngủ chơi; Nghịch ngợm; Nhìn là thương | Yêu bé nhiều; Hết phim rồi; Bé ngủ ngon'),
  theme('ban-hang', 'Bán hàng', 'san pham, khuyen mai, sale, shop, quang cao, gioi thieu', 'nang-dong toi-gian sang-trong ruc-ro manh-me',
    'Hàng mới về; Ưu đãi hôm nay; Sản phẩm nổi bật; Giảm giá sốc; Đừng bỏ lỡ | Chất lượng thật; Giao nhanh; Nhiều màu để chọn | Đặt hàng ngay; Nhắn shop nhé; Số lượng có hạn'),
  theme('meo-hay', 'Mẹo hay', 'huong dan, meo vat, cach lam, review, tips', 'toi-gian vui-tuoi nang-dong hai-huoc',
    'Mẹo hay mỗi ngày; Bạn đã biết chưa?; 3 bước đơn giản; Làm thử nhé; Cách làm nhanh | Bước 1; Bước 2; Lưu ý nhỏ | Lưu lại dùng dần; Theo dõi để xem thêm; Thử ngay'),
  theme('ky-niem', 'Kỷ niệm', 'nho, ky yeu, hoi uc, nhin lai, nam cu', 'hoai-niem binh-yen am-ap dien-anh lang-man',
    'Nhìn lại một năm; Ngày ấy; Những điều đã qua; Ký ức đẹp; Một thời để nhớ | Còn nhớ không?; Những người bạn; Khoảnh khắc ấy | Cảm ơn những ngày qua; Mãi nhớ; Hẹn năm sau'),
  theme('hoc-tap', 'Học tập', 'truong, lop, tot nghiep, hoc, sinh vien, thi', 'vui-tuoi toi-gian hoai-niem nang-dong',
    'Ngày tốt nghiệp; Mùa thi; Lớp mình; Học vui mỗi ngày; Năm học mới | Giờ ra chơi; Thầy cô; Bạn cùng bàn | Hẹn gặp lại; Chúc thi tốt; Đi tiếp thôi'),
  theme('thoi-trang', 'Thời trang', 'outfit, phoi do, lookbook, ootd, mac dep', 'sang-trong toi-gian nang-dong ruc-ro manh-me',
    'Hôm nay mặc gì?; Phối đồ dễ; Phong cách riêng; Bộ sưu tập mới; Mặc đẹp mỗi ngày | Áo; Quần; Phụ kiện | Bạn thích bộ nào?; Thử ngay; Lưu lại nhé'),
  theme('thien-nhien', 'Thiên nhiên', 'canh dep, hoa, rung, nui, may, bau troi', 'binh-yen dien-anh hoai-niem toi-gian',
    'Chậm lại một chút; Thiên nhiên gọi; Trời xanh mây trắng; Hít thở sâu; Bình yên | Tiếng gió; Mùa hoa; Nắng nhẹ | Yêu đất trời; Giữ màu xanh; Hẹn mùa sau'),
  theme('le-hoi', 'Lễ hội', 'giang sinh, noel, trung thu, party, su kien, tiec tung', 'ruc-ro vui-tuoi nang-dong am-ap hai-huoc',
    'Quẩy thôi!; Đêm hội; Giáng sinh an lành; Trung thu vui; Cùng nhau mở tiệc | Đèn rực rỡ; Âm nhạc; Bạn bè đông đủ | Hẹn mùa lễ sau; Vui hết mình; Cảm ơn đã đến'),
];

export const MOOD_BY_ID = new Map(MOODS.map((m) => [m.id, m]));
export const THEME_BY_ID = new Map(THEMES.map((t) => [t.id, t]));

/** Chủ đề hợp với từng tâm trạng (suy từ THEMES), theo thứ tự THEMES. */
export const MOOD_THEMES: Map<string, Theme[]> = new Map(
  MOODS.map((m) => [m.id, THEMES.filter((t) => t.moods.includes(m.id))]),
);

/** Nhịp hợp với tốc độ của tâm trạng. */
export const MOOD_RHYTHMS: Map<string, Rhythm[]> = new Map(
  MOODS.map((m) => [m.id, RHYTHMS.filter((r) => m.pace.includes(r.pace))]),
);
