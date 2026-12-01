import { EventEmitter } from 'node:events';

/**
 * Avisa outros módulos (ex.: a Planilha Google) que um pedido foi criado ou mudou,
 * sem que o módulo de pedidos precise conhecer quem está ouvindo.
 */
export const pedidosEvents = new EventEmitter<{ changed: [] }>();
