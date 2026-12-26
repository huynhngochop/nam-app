/**
 * Mô tả tiếng Anh của từng kiểu cho chế độ Ảnh như thật (AI hiểu tên kiểu tiếng Anh tốt hơn tên tiếng Việt).
 * Một dòng một kiểu: id|mô tả. Máy chủ chỉ giữ chữ, số và dấu câu thường, tối đa 240 ký tự.
 * Kiểm thử ở tests/hair-style.test.ts: mọi kiểu trong styles.ts phải có mô tả.
 */
const RAW = `
m31|short natural men's cut, tidy sides, slightly longer on top, no styling product
m32|short messy textured men's cut, light tousled texture on top, short sides
m33|short men's cut combed straight back, neat, forehead fully visible
m34|short men's cut with the top brushed up into height, short tidy sides
m35|very short close-cropped natural curly men's hair, even length all over
m36|medium length wavy men's hair swept back from the forehead, natural volume
m37|buzz cut, very short clipper cut of even length all over the head
m38|crew cut, short tapered sides, slightly longer top brushed forward
m39|Ivy League cut, short tapered sides, top long enough for a side part
m40|classic side part with a 70/30 parting, neat short sides, smooth top
m41|undercut, sides and back clipped very short, longer top slicked back
m42|slick back, short sides, top combed straight back with a glossy finish
m43|quiff, short sides, voluminous front swept up and back
m44|pompadour, short sides, tall glossy volume swept up and back from the forehead
m45|Korean two block cut, short undercut sides, longer soft top with a fringe covering the forehead
m46|French crop, short sides, short blunt straight fringe across the forehead
m47|textured crop, short faded sides, choppy messy texture on top, short fringe
m48|short spiky men's hair, top styled into even spikes, short sides
m49|faux hawk, short sides, center strip of the top styled up into a ridge
m50|short ruffled curly men's hair, loose curls on top, shorter sides
m51|medium length men's hair parted in the middle, curtain bangs falling to the cheekbones
m52|shoulder length men's hair, loose and natural, tucked behind the ears
m53|cornrows, tight straight-back braids close to the scalp
m54|low taper fade, sides fading to skin low around the ears and neckline, short textured top
m55|short dreadlocks on top with faded sides
m56|short layered men's cut with a light textured fringe
f31|short asymmetric bob with a long side-swept fringe partly covering one eye
f32|chin length bob with a light side-swept fringe
f33|long hair in one loose braid draped over one shoulder
f34|long straight hair with a center part, falling past the shoulders
f35|high ponytail, hair pulled back smoothly from the face
f36|pixie cut, very short, with a side-swept fringe
f37|blunt chin length bob with a straight even hemline, no fringe
f38|blunt chin length bob with full straight bangs
f39|chin length bob with ends curled under toward the jaw, no fringe
f40|chin length bob with ends curled under and full straight bangs
f41|inverted A-line bob, shorter at the back, longer at the front angled toward the chin
f42|inverted A-line bob with full straight bangs
f43|elegant low bun at the back of the head with braids
f44|classic 1950s updo with volume on top
f45|long wavy hair swept over to one side
f46|shoulder length hair with ends curled under
f47|high bun with braids
f48|long straight hair with wispy see-through bangs
f49|long soft waves with a center part
f50|short curly bob, tousled curls
f51|shoulder length straight hair with blunt bangs at eyebrow level
f52|long hair in a half-up half-down style, top section tied back
f53|long hair with a side-swept fringe
f54|single braid hanging down the back, hair pulled back from the face
f55|lob, long bob just above the shoulders, center part, straight
f56|long voluminous big curls
f57|vintage finger-wave bob at chin length
f58|short layered bob with wispy bangs
f59|long thick curls swept to one side
f60|long layered hair with a side-swept fringe
f61|medium length bob with a deep side part, hair falling over one side of the face
f62|braids close to the scalp with loose curls hanging at the ends
f63|long sleek straight hair, half-up half-down
f64|shoulder length hair with wispy bangs
f65|two round afro puffs on the sides of the head
f66|braided curly hair decorated with beads
f67|cornrow braids gathered into a high bun
f68|afro hair pulled back into a voluminous ponytail
f69|afro hair slicked down smooth and pulled back into a ponytail
f70|two long cornrow braids
f71|two low pigtails
f72|long big waves with two small braids at the sides
`;

const BY_ID = new Map(
  RAW.trim()
    .split('\n')
    .map((l) => {
      const i = l.indexOf('|');
      return [l.slice(0, i), l.slice(i + 1).trim()] as const;
    }),
);

export const stylePrompt = (id: string | null | undefined): string | undefined => (id ? BY_ID.get(id) : undefined);
export const stylePromptIds = () => [...BY_ID.keys()];
