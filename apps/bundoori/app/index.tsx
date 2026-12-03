import { Redirect } from 'expo-router';
import { useBun } from '../src/store';

/** Lần đầu → chọn ngôn ngữ và trình độ; sau đó → Hôm nay. */
export default function Index() {
  const onboarded = useBun((s) => s.onboarded);
  return <Redirect href={onboarded ? '/(tabs)/today' : '/onboarding'} />;
}
