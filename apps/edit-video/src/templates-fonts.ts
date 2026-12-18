/**
 * Phông chữ của template (phần A giữ file này vì nó kéo phông vào APK).
 *
 * Mỗi gói chỉ `require` đúng một file `.ttf` (docs/lean-app.md mục 5). 12 phông đợt 1 (khoảng 2,2 MB) cùng 28 phông
 * đợt 3 (khoảng 3,6 MB, `assets/fonts`), tổng 40 phông tiếng Việt. Phông chỉ được copy ra máy khi áp template hoặc khi
 * người dùng chọn, không nạp lúc mở app. Mã phông khớp cột `id` của `FONTS` trong `src/templates/library.ts` (12 phông
 * đầu) và `FONT_CATALOG` (cả 40).
 */
import { Asset } from 'expo-asset';
import * as Font from 'expo-font';
import { useEffect, useState } from 'react';
import { FONT_CATALOG } from './resources/fonts';

const FILES: Record<string, number> = {
  'be-vietnam-pro': require('@expo-google-fonts/be-vietnam-pro/800ExtraBold/BeVietnamPro_800ExtraBold.ttf'),
  montserrat: require('@expo-google-fonts/montserrat/700Bold/Montserrat_700Bold.ttf'),
  lexend: require('@expo-google-fonts/lexend/500Medium/Lexend_500Medium.ttf'),
  nunito: require('@expo-google-fonts/nunito/800ExtraBold/Nunito_800ExtraBold.ttf'),
  oswald: require('@expo-google-fonts/oswald/600SemiBold/Oswald_600SemiBold.ttf'),
  anton: require('@expo-google-fonts/anton/400Regular/Anton_400Regular.ttf'),
  playfair: require('@expo-google-fonts/playfair-display/700Bold/PlayfairDisplay_700Bold.ttf'),
  lobster: require('@expo-google-fonts/lobster/400Regular/Lobster_400Regular.ttf'),
  'dancing-script': require('@expo-google-fonts/dancing-script/700Bold/DancingScript_700Bold.ttf'),
  pacifico: require('@expo-google-fonts/pacifico/400Regular/Pacifico_400Regular.ttf'),
  'patrick-hand': require('@expo-google-fonts/patrick-hand/400Regular/PatrickHand_400Regular.ttf'),
  bungee: require('@expo-google-fonts/bungee/400Regular/Bungee_400Regular.ttf'),
  // Đợt 3: 28 phông tiếng Việt (OFL) trong assets/fonts, danh mục ở src/resources/fonts.ts.
  'barlow': require('../assets/fonts/barlow.ttf'),
  'bai-jamjuree': require('../assets/fonts/bai-jamjuree.ttf'),
  'chakra-petch': require('../assets/fonts/chakra-petch.ttf'),
  'montserrat-alternates': require('../assets/fonts/montserrat-alternates.ttf'),
  'philosopher': require('../assets/fonts/philosopher.ttf'),
  'kanit': require('../assets/fonts/kanit.ttf'),
  'lora': require('../assets/fonts/lora.ttf'),
  'spectral': require('../assets/fonts/spectral.ttf'),
  'prata': require('../assets/fonts/prata.ttf'),
  'yeseva-one': require('../assets/fonts/yeseva-one.ttf'),
  'bangers': require('../assets/fonts/bangers.ttf'),
  'bungee-shade': require('../assets/fonts/bungee-shade.ttf'),
  'saira-stencil': require('../assets/fonts/saira-stencil.ttf'),
  'srisakdi': require('../assets/fonts/srisakdi.ttf'),
  'sedgwick-ave': require('../assets/fonts/sedgwick-ave.ttf'),
  'alex-brush': require('../assets/fonts/alex-brush.ttf'),
  'updock': require('../assets/fonts/updock.ttf'),
  'charm': require('../assets/fonts/charm.ttf'),
  'charmonman': require('../assets/fonts/charmonman.ttf'),
  'mali': require('../assets/fonts/mali.ttf'),
  'fuzzy-bubbles': require('../assets/fonts/fuzzy-bubbles.ttf'),
  'kodchasan': require('../assets/fonts/kodchasan.ttf'),
  'livvic': require('../assets/fonts/livvic.ttf'),
  'paytone-one': require('../assets/fonts/paytone-one.ttf'),
  'coiny': require('../assets/fonts/coiny.ttf'),
  'barlow-condensed': require('../assets/fonts/barlow-condensed.ttf'),
  'asap-condensed': require('../assets/fonts/asap-condensed.ttf'),
  'fjalla-one': require('../assets/fonts/fjalla-one.ttf'),
};

/** Mã phông có file trong app. */
export const TEMPLATE_FONT_IDS = FONT_CATALOG.map((f) => f.id).filter((id) => FILES[id] !== undefined);

/** Tên hiện cho người dùng (chip chọn phông trong bảng Kiểu chữ), theo thứ tự của FONT_CATALOG. */
export const FONT_NAMES: Record<string, string> = Object.fromEntries(FONT_CATALOG.map((f) => [f.id, f.name]));

const ready = new Map<string, string>();

/** Copy các phông cần dùng ra máy (lần sau lấy lại ngay). Phông lỗi thì bỏ qua: bộ máy dùng phông hệ thống. */
export async function prepareFonts(ids: Iterable<string>): Promise<(id: string) => string | undefined> {
  const want = [...new Set(ids)].filter((id) => FILES[id] !== undefined && !ready.has(id));
  await Promise.all(
    want.map(async (id) => {
      try {
        const a = Asset.fromModule(FILES[id]);
        await a.downloadAsync();
        if (a.localUri) ready.set(id, a.localUri);
      } catch {
        // Không chặn việc áp mẫu vì một phông.
      }
    }),
  );
  return (id: string) => ready.get(id);
}

/** Mã phông của một fontUri đã chuẩn bị trong phiên này (không biết thì undefined). */
export function fontIdOf(uri: string | undefined): string | undefined {
  if (!uri) return undefined;
  for (const [id, u] of ready) if (u === uri) return id;
  // Dự án mở lại ở phiên sau: nhận phông theo mã hash trong tên file của expo-asset.
  for (const [id, h] of Object.entries(fontAssetHashes())) if (uri.includes(h)) return id;
  return undefined;
}

/**
 * Nạp phông để xem trước trong bộ chọn (chữ React Native), chỉ khi ô của phông đó hiện ra. Trả về tên họ phông đã nạp,
 * hoặc undefined khi chưa xong / lỗi (ô vẽ bằng phông hệ thống).
 */
export function useFontFamily(id: string | undefined): string | undefined {
  const family = id && FILES[id] !== undefined ? `ev-${id}` : undefined;
  const [ok, setOk] = useState(() => !!family && Font.isLoaded(family));
  useEffect(() => {
    if (!family || ok) return;
    let alive = true;
    Font.loadAsync({ [family]: FILES[id!] })
      .then(() => alive && setOk(true))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [family, id, ok]);
  return ok ? family : undefined;
}

/** Mã hash của file phông trong gói (để nhận lại phông từ URI đã lưu sau khi máy dọn bộ nhớ đệm). */
let hashes: Record<string, string> | null = null;
export function fontAssetHashes(): Record<string, string> {
  if (hashes) return hashes;
  const out: Record<string, string> = {};
  for (const [id, mod] of Object.entries(FILES)) {
    try {
      const h = Asset.fromModule(mod).hash;
      if (h) out[id] = h;
    } catch {
      // bỏ qua
    }
  }
  hashes = out;
  return out;
}
