/**
 * Thư viện thành phần đóng sẵn trong app: chuyển cảnh, bộ lọc, hiệu ứng chữ, font, bảng màu, chuyển động máy,
 * bố cục chữ và nhịp điệu. Template (tay hay sinh tổ hợp) chỉ trỏ tới các mã ở đây, nên 100.000+ mẫu chỉ tốn
 * vài chục KB. Bộ máy video (phần B) vẽ từng mã; danh sách mã là hợp đồng giữa hai bên (CONTRACT-templates.md).
 *
 * Viết dạng văn bản gọn `mã:Tên:...`, đọc một lần khi dùng tới (docs/lean-app.md mục 8). Thêm phần tử: thêm
 * một dòng, rồi chạy test để kiểm tra mã không trùng và bảng màu đủ tương phản.
 */

export type Aspect = '9:16' | '16:9' | '1:1' | '4:5';
export const ASPECTS: readonly Aspect[] = ['9:16', '16:9', '1:1', '4:5'];
export const ASPECT_NAMES: Record<Aspect, string> = {
  '9:16': 'Dọc',
  '16:9': 'Ngang',
  '1:1': 'Vuông',
  '4:5': 'Dọc 4:5',
};
export const ASPECT_SIZE: Record<Aspect, { width: number; height: number }> = {
  '9:16': { width: 1080, height: 1920 },
  '16:9': { width: 1920, height: 1080 },
  '1:1': { width: 1080, height: 1080 },
  '4:5': { width: 1080, height: 1350 },
};

export type Pace = 'slow' | 'medium' | 'fast';
export type Named = { id: string; name: string };
/** `engine`: mã chuyển cảnh/hiệu ứng chữ bộ máy video (src/engine/catalog.ts) đang vẽ thay. Bộ máy có thêm mã riêng
 * thì đổi cột này, dữ liệu template giữ nguyên. */
export type Transition = Named & { speed: 'f' | 'm' | 's'; defaultMs: number; engine: string };
export type TextAnim = Named & { engine: string };
export type ColorAdjust = Partial<
  Record<'brightness' | 'contrast' | 'saturation' | 'temperature' | 'tint' | 'hue' | 'vignette', number>
>;
/** `preset` là bộ lọc gốc của bộ máy video (FILTER_PRESETS), `adjust` chỉnh thêm cho ra màu riêng. */
export type Filter = Named & { group: string; preset: string; adjust: ColorAdjust };
export type Font = Named & { family: string; file: string; style: string };
export type Palette = Named & { bg: string; fg: string; accent: string; stroke: string };
export type Motion = Named & { pair: string };
export type Rhythm = { id: string; bpm: number; beats: number[]; pace: Pace; slotMs: number[]; durationMs: number };

function rows(src: string): string[][] {
  return src
    .trim()
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => l.split(':'));
}

const SPEED_MS = { f: 300, m: 500, s: 800 } as const;

export const TRANSITIONS: Transition[] = rows(`
fade:Mờ dần:m:fade
dissolve:Hòa tan:s:dissolve
dip-black:Qua đen:m:fade-black
dip-white:Qua trắng:m:fade-white
flash:Lóe sáng:f:flash
wipe-left:Gạt trái:m:wipe-left
wipe-right:Gạt phải:m:wipe-right
wipe-up:Gạt lên:m:wipe-up
wipe-down:Gạt xuống:m:wipe-down
slide-left:Trượt trái:m:slide-left
slide-right:Trượt phải:m:slide-right
slide-up:Trượt lên:m:slide-up
slide-down:Trượt xuống:m:slide-down
push-left:Đẩy trái:m:slide-left
push-right:Đẩy phải:m:slide-right
push-up:Đẩy lên:m:slide-up
push-down:Đẩy xuống:m:slide-down
zoom-in:Phóng to:f:zoom-in
zoom-out:Thu nhỏ:f:zoom-out
zoom-blur:Phóng nhòe:f:blur
spin-cw:Xoay phải:f:spin
spin-ccw:Xoay trái:f:spin
whip-left:Lia trái:f:whip
whip-right:Lia phải:f:whip
whip-up:Lia lên:f:whip
whip-down:Lia xuống:f:whip
circle-open:Mở tròn:m:circle-open
circle-close:Khép tròn:m:zoom-out
diamond:Hình thoi:m:circle-open
heart:Trái tim:s:zoom-fade
blinds-h:Rèm ngang:m:wipe-down
blinds-v:Rèm dọc:m:wipe-right
split-h:Tách ngang:m:wipe-up
split-v:Tách dọc:m:wipe-left
pixelate:Điểm ảnh:f:pixelate
glitch:Nhiễu số:f:glitch
light-leak:Vệt sáng:s:fade-white
film-burn:Cháy phim:s:flash
ripple:Gợn sóng:s:blur
swirl:Xoáy:m:spin
`).map(([id, name, speed, engine]) => {
  const s = speed as 'f' | 'm' | 's';
  return { id, name, speed: s, defaultMs: SPEED_MS[s], engine };
});

const ADJUST_KEYS: Record<string, keyof ColorAdjust> = {
  b: 'brightness',
  c: 'contrast',
  s: 'saturation',
  t: 'temperature',
  n: 'tint',
  h: 'hue',
  v: 'vignette',
};

/** Cột cuối: `<bộ lọc gốc của bộ máy> [b|c|s|t|n|h|v=giá trị…]` (sáng, tương phản, bão hoà, nhiệt màu, tint, hue, vignette). */
export const FILTERS: Filter[] = rows(`
# tự nhiên
goc:Gốc:tu-nhien:original
trong-treo:Trong trẻo:tu-nhien:bright
sang-mai:Sáng mai:tu-nhien:bright b=.05 t=-.05
mem-mai:Mềm mại:tu-nhien:matte s=.05
tuoi-tan:Tươi tắn:tu-nhien:fresh
diu-mat:Dịu mắt:tu-nhien:pastel s=-.05
# ấm
nang-som:Nắng sớm:am:golden b=.03
hoang-hon:Hoàng hôn:am:sunset
mat-ong:Mật ong:am:golden c=.08
cam-dao:Cam đào:am:warm n=.1
ca-phe:Cà phê:am:retro b=-.05
mua-thu:Mùa thu:am:warm s=-.1 v=.2
nang-vang:Nắng vàng:am:golden
am-ap:Ấm áp:am:warm
# lạnh
bien-xanh:Biển xanh:lanh:cool s=.15
suong-mai:Sương mai:lanh:cool c=-.15 b=.05
bang-gia:Băng giá:lanh:cool t=-.2 s=-.15
dem-xanh:Đêm xanh:lanh:night
bac-ha:Bạc hà:lanh:fresh t=-.15
pho-dem:Phố đêm:lanh:night s=.15 c=.1
mua-dong:Mùa đông:lanh:cool s=-.25
lanh:Lạnh:lanh:cool
# phim
phim-cu:Phim cũ:phim:film
phim-70:Phim 70:phim:retro
phim-90:Phim 90:phim:film s=.1 v=.2
anh-lien:Ảnh liền:phim:fade t=.15
hat-phim:Hạt phim:phim:film c=.1
phai-mau:Phai màu:phim:fade
hoai-niem:Hoài niệm:phim:retro s=-.1
nau-co:Nâu cổ:phim:sepia
# đen trắng
den-trang:Đen trắng:den-trang:mono
than-chi:Than chì:den-trang:noir
tuong-phan:Tương phản:den-trang:dramatic
bac:Bạc:den-trang:mono c=-.1 b=.05
# rực rỡ
ruc-ro:Rực rỡ:ruc-ro:vivid
keo-ngot:Kẹo ngọt:ruc-ro:pastel s=.2
nhiet-doi:Nhiệt đới:ruc-ro:vivid t=.15
neon:Neon:ruc-ro:cyber
pop:Pop:ruc-ro:vivid c=.15
# món ăn
mon-ngon:Món ngon:mon-an:food
banh-ngot:Bánh ngọt:mon-an:food n=.1 b=.05
tra-xanh:Trà xanh:mon-an:nature t=-.1
trai-cay:Trái cây:mon-an:vivid t=.1
# chân dung
da-sang:Da sáng:chan-dung:portrait b=.05
hong-phan:Hồng phấn:chan-dung:portrait n=.12
mong-mo:Mộng mơ:chan-dung:pastel b=.05
diu-dang:Dịu dàng:chan-dung:portrait
sua:Sữa:chan-dung:bright c=-.15
# điện ảnh
dien-anh:Điện ảnh:dien-anh:teal-orange c=.1
xanh-cam:Xanh cam:dien-anh:teal-orange
tram:Trầm:dien-anh:moody
bi-an:Bí ẩn:dien-anh:moody v=.3
hung:Hừng đông:dien-anh:sunset b=.05 s=-.05
# phong cảnh
nui-rung:Núi rừng:phong-canh:nature
dong-lua:Đồng lúa:phong-canh:golden n=-.1
hoa-xuan:Hoa xuân:phong-canh:pastel n=.1
la-vang:Lá vàng:phong-canh:warm s=.15
troi-xanh:Trời xanh:phong-canh:cool s=.2 b=.05
hoa-dao:Hoa đào:phong-canh:portrait n=.18
sen:Sen:phong-canh:pastel n=.06 t=-.05
`).map(([id, name, group, spec]) => {
  const [preset, ...tweaks] = spec.split(' ');
  const adjust: ColorAdjust = {};
  for (const t of tweaks) {
    const [k, v] = t.split('=');
    adjust[ADJUST_KEYS[k]] = Number(v);
  }
  return { id, name, group, preset, adjust };
});

export const TEXT_ANIMS: TextAnim[] = rows(`
pop-in:Bật lên:pop
fade-in:Hiện dần:fade
slide-up:Trượt lên:slide-up
slide-down:Trượt xuống:slide-down
slide-left:Trượt trái:slide-left
slide-right:Trượt phải:slide-right
typewriter:Máy đánh chữ:typewriter
bounce:Nảy:bounce
zoom-in:Phóng to:zoom
zoom-out:Thu nhỏ:fade
blur-in:Nhòe rõ:fade
wave:Gợn sóng:bounce
flip-x:Lật ngang:spin
flip-y:Lật dọc:spin
rotate-in:Xoay vào:spin
drop:Rơi xuống:slide-down
rise-letters:Chữ trồi lên:slide-up
split:Tách đôi:zoom
glitch:Nhiễu:blink
neon:Đèn neon:blink
stamp:Đóng dấu:pop
stretch:Kéo giãn:zoom
highlight:Tô nền:fade
underline:Gạch chân:slide-right
shake:Rung:bounce
spring:Lò xo:pop
elastic:Đàn hồi:bounce
roll:Cuộn:slide-up
spotlight:Đèn rọi:fade
fade-letters:Hiện từng chữ:typewriter
`).map(([id, name, engine]) => ({ id, name, engine }));

/**
 * 12 font có đủ dấu tiếng Việt, giấy phép SIL OFL 1.1 (assets/templates/licenses.json). Mỗi họ chỉ một kiểu chữ,
 * nhập từng file `.ttf` (docs/lean-app.md mục 5): `require('<family>/<file>')`. Template vượt giới hạn 4 kiểu chữ
 * của giao diện vì đây là nội dung video, không phải chữ của màn hình.
 */
export const FONTS: Font[] = rows(`
be-vietnam-pro:Be Vietnam Pro:be-vietnam-pro:800ExtraBold/BeVietnamPro_800ExtraBold.ttf:sans
montserrat:Montserrat:montserrat:700Bold/Montserrat_700Bold.ttf:sans
lexend:Lexend:lexend:500Medium/Lexend_500Medium.ttf:sans
nunito:Nunito:nunito:800ExtraBold/Nunito_800ExtraBold.ttf:rounded
oswald:Oswald:oswald:600SemiBold/Oswald_600SemiBold.ttf:condensed
anton:Anton:anton:400Regular/Anton_400Regular.ttf:display
playfair:Playfair Display:playfair-display:700Bold/PlayfairDisplay_700Bold.ttf:serif
lobster:Lobster:lobster:400Regular/Lobster_400Regular.ttf:script
dancing-script:Dancing Script:dancing-script:700Bold/DancingScript_700Bold.ttf:script
pacifico:Pacifico:pacifico:400Regular/Pacifico_400Regular.ttf:script
patrick-hand:Patrick Hand:patrick-hand:400Regular/PatrickHand_400Regular.ttf:hand
bungee:Bungee:bungee:400Regular/Bungee_400Regular.ttf:display
`).map(([id, name, pkg, file, style]) => ({ id, name, family: `@expo-google-fonts/${pkg}`, file, style }));

/** Font cho phụ đề, chữ giữa video: dễ đọc ở cỡ nhỏ. */
export const CAPTION_FONT = 'lexend';

/** bg: nền thẻ/đoạn kết; fg: màu chữ; stroke: viền/bóng chữ (fg và stroke phải tương phản ≥ 4,5:1); accent: điểm nhấn. */
export const PALETTES: Palette[] = rows(`
nang-he:Nắng hè:#FFB703:#FFFFFF:#FB8500:#3D1C00
hoang-hon:Hoàng hôn:#F28482:#FFF4E6:#F6BD60:#3A1F2B
bien:Biển:#0077B6:#FFFFFF:#90E0EF:#03045E
bac-ha:Bạc hà:#B7E4C7:#1B4332:#52B788:#FFFFFF
hong-dao:Hồng đào:#FFC8DD:#FFFFFF:#FF8FAB:#590D22
tim-mong:Tím mộng:#CDB4DB:#FFFFFF:#A2D2FF:#2D0A4E
kem:Kem sữa:#FAEDCD:#3E2C1C:#D4A373:#FFFFFF
den-vang:Đen vàng:#111111:#FFD60A:#FFC300:#000000
trang-den:Trắng đen:#FFFFFF:#111111:#555555:#FFFFFF
do-tet:Đỏ Tết:#C1121F:#FFD166:#FFF3B0:#5C0011
xanh-la:Xanh lá:#2D6A4F:#FFFFFF:#95D5B2:#081C15
cam-dat:Cam đất:#BC6C25:#FEFAE0:#DDA15E:#2B1608
neon-hong:Neon hồng:#10002B:#FF4DD2:#00F5FF:#10002B
neon-xanh:Neon xanh:#03071E:#00F5D4:#F15BB5:#03071E
pastel:Pastel:#F1FAEE:#1D3557:#A8DADC:#FFFFFF
vang-kim:Vàng kim:#1B1B1B:#E9C46A:#F4A261:#000000
nau-co:Nâu cổ:#7F5539:#FFF8E7:#DDB892:#2E1A0F
xanh-dem:Xanh đêm:#14213D:#FFFFFF:#FCA311:#000000
dao-xuan:Đào xuân:#FFE5EC:#C9184A:#FF8FA3:#FFFFFF
lua-chin:Lúa chín:#E9D8A6:#3D2B00:#EE9B00:#FFFFFF
bang:Băng:#CAF0F8:#023E8A:#48CAE4:#FFFFFF
ruc-ro:Rực rỡ:#FF006E:#FFFFFF:#FFBE0B:#3A0CA3
toi-gian:Tối giản:#F8F9FA:#212529:#ADB5BD:#FFFFFF
dien-anh:Điện ảnh:#0B0B0B:#F1F1F1:#E63946:#000000
`).map(([id, name, bg, fg, accent, stroke]) => ({ id, name, bg, fg, accent, stroke }));

/** Chuyển động máy trên từng ô; `pair` là chuyển động ngược để xen kẽ giữa các ô. */
export const MOTIONS: Motion[] = rows(`
none:Đứng yên:none
ken-in:Phóng chậm:ken-out
ken-out:Lùi chậm:ken-in
pan-left:Lướt trái:pan-right
pan-right:Lướt phải:pan-left
pan-up:Lướt lên:pan-down
pan-down:Lướt xuống:pan-up
tilt-left:Nghiêng trái:tilt-right
tilt-right:Nghiêng phải:tilt-left
punch:Giật nhịp:punch
shake:Rung nhẹ:shake
drift:Trôi nhẹ:drift
`).map(([id, name, pair]) => ({ id, name, pair }));

export const LAYOUTS: Named[] = rows(`
title-center:Giữa
title-top:Trên
title-bottom:Dưới
lower-third:Một phần ba dưới
caption-bottom:Phụ đề dưới
corner-tl:Góc trên trái
corner-br:Góc dưới phải
big-stroke:Chữ to viền
band:Dải nền
split:Trên dưới
`).map(([id, name]) => ({ id, name }));

/** Nhịp điệu: số phách của từng ô × nhịp nhạc (bpm). 10 mẫu × 5 tốc độ = 50 nhịp. */
const BEAT_PATTERNS = [
  '4 4 4 4',
  '4 4 4 4 4 4',
  '2 2 2 2 2 2 2 2',
  '8 4 4 8',
  '2 2 4 2 2 4 8',
  '1 1 2 1 1 2 4 4',
  '1 1 1 1 1 1 1 1 2 2 4',
  '6 6 6 6 6',
  '4 2 2 4 2 2 4',
  '3 3 3 3 3 3',
].map((p) => p.split(' ').map(Number));
export const BPMS = [80, 96, 110, 124, 140];

export function beatMs(bpm: number, beats: number): number {
  return Math.round((beats * 60000) / bpm);
}

export function paceOf(slotMs: number[]): Pace {
  const avg = slotMs.reduce((a, b) => a + b, 0) / slotMs.length;
  return avg < 1100 ? 'fast' : avg < 2300 ? 'medium' : 'slow';
}

export const RHYTHMS: Rhythm[] = BEAT_PATTERNS.flatMap((beats, p) =>
  BPMS.map((bpm) => {
    const slotMs = beats.map((b) => beatMs(bpm, b));
    return {
      id: `r${p}-${bpm}`,
      bpm,
      beats,
      pace: paceOf(slotMs),
      slotMs,
      durationMs: slotMs.reduce((a, b) => a + b, 0),
    };
  }),
);

/** Bài nhạc đóng sẵn. Chưa có bài nào có giấy phép đóng gói: template chỉ ghi tâm trạng và bpm, nhạc chọn lúc áp. */
export type MusicTrack = Named & { mood: string; bpm: number; durationMs: number; asset: string; license: string };
export const MUSIC: MusicTrack[] = [];

function byId<T extends { id: string }>(list: T[]): Map<string, T> {
  return new Map(list.map((x) => [x.id, x]));
}
export const TRANSITION_BY_ID = byId(TRANSITIONS);
export const FILTER_BY_ID = byId(FILTERS);
export const TEXT_ANIM_BY_ID = byId(TEXT_ANIMS);
export const FONT_BY_ID = byId(FONTS);
export const PALETTE_BY_ID = byId(PALETTES);
export const MOTION_BY_ID = byId(MOTIONS);
export const LAYOUT_BY_ID = byId(LAYOUTS);
export const RHYTHM_BY_ID = byId(RHYTHMS);
