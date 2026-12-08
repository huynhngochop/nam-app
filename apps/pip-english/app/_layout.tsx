import React from 'react';
import { KidsRoot } from '@nam/kids';
import { config } from '../src/config';

export default function RootLayout() {
  return <KidsRoot config={config} />;
}

export { ErrorBoundary } from '@nam/ui/src/exit';
