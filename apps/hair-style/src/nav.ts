import { router, type Href } from 'expo-router';

/** Quay lại an toàn: không có màn trước (mở từ đường dẫn) thì về tab Thử tóc. */
export function goBack(fallback?: unknown) {
  if (router.canGoBack()) router.back();
  else router.replace((typeof fallback === 'string' ? fallback : '/(tabs)/try') as Href);
}
