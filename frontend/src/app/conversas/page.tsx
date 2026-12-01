import { Suspense } from 'react';
import { ConversasView } from '@/components/conversas/ConversasView';

export default function ConversasPage() {
  return (
    <Suspense>
      <ConversasView />
    </Suspense>
  );
}
