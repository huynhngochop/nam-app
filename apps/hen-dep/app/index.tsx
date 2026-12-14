import { Redirect } from 'expo-router';
import { useHen } from '../src/store';
import { useMode } from '../src/khach/store';
import { KHACH_HOME } from '../src/access';

export default function Index() {
  const auth = useHen((s) => s.auth);
  const setupDone = useHen((s) => s.setupDone);
  const { mode, ready } = useMode();
  if (!ready) return null;
  if (!mode) return <Redirect href="/welcome" />;
  if (mode === 'khach') return <Redirect href={KHACH_HOME as never} />;
  if (!auth) return <Redirect href="/auth" />;
  if (!setupDone && auth.role === 'owner') return <Redirect href="/setup" />;
  return <Redirect href="/(tabs)/calendar" />;
}
