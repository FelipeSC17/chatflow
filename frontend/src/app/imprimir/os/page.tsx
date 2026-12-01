import { Suspense } from 'react';
import { ServiceOrdersView } from '@/components/os/ServiceOrdersView';

export default function ServiceOrdersPage() {
  return (
    <Suspense>
      <ServiceOrdersView />
    </Suspense>
  );
}
