/**
 * Phông chữ của template (phần A giữ file này vì nó kéo phông vào APK).
 *
 * Mỗi gói chỉ `require` đúng một file `.ttf` (docs/lean-app.md mục 5), tổng khoảng 2,2 MB TTF. Phông chỉ được copy ra
 * máy khi áp template, không nạp lúc mở app. Mã phông khớp cột `id` của `FONTS` trong `src/templates/library.ts`.
 */
import { Asset } from 'expo-asset';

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
};

/** Mã phông có file trong app. */
export const TEMPLATE_FONT_IDS = Object.keys(FILES);

/** Tên hiện cho người dùng (chip chọn phông trong bảng Kiểu chữ), cùng thứ tự với FONTS của library.ts. */
export const FONT_NAMES: Record<string, string> = {
  'be-vietnam-pro': 'Be Vietnam Pro',
  montserrat: 'Montserrat',
  lexend: 'Lexend',
  nunito: 'Nunito',
  oswald: 'Oswald',
  anton: 'Anton',
  playfair: 'Playfair Display',
  lobster: 'Lobster',
  'dancing-script': 'Dancing Script',
  pacifico: 'Pacifico',
  'patrick-hand': 'Patrick Hand',
  bungee: 'Bungee',
};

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
  return undefined;
}
