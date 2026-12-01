import { Suspense } from 'react';
import { PedidosView } from '@/components/pedidos/PedidosView';

export default function PedidosPage() {
  return (
    <Suspense>
      <PedidosView />
    </Suspense>
  );
}
