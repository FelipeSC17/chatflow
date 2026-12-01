/**
 * DADOS DE EXEMPLO do painel inicial (Etapa 1).
 * Servem só para mostrar o visual. A partir da Etapa 2 os pedidos vêm do banco,
 * e na Etapa 7 este arquivo deixa de existir.
 */

export type RequestStatus = 'aberto' | 'andamento' | 'concluido' | 'urgente';

export const STATUS_LABEL: Record<RequestStatus, string> = {
  aberto: 'Aberto',
  andamento: 'Em andamento',
  concluido: 'Concluído',
  urgente: 'Urgente',
};

export const sampleTotals = { abertos: 18, andamento: 9, concluidos: 46 };

/** Pedidos recebidos por dia nos últimos 14 dias, e quantos foram concluídos. */
export const sampleDaily = {
  recebidos: [4, 6, 5, 8, 7, 3, 2, 6, 9, 7, 10, 8, 4, 5],
  concluidos: [3, 4, 5, 5, 6, 4, 2, 4, 6, 7, 7, 8, 5, 4],
};

export const sampleByType = [
  { tipo: 'Civil', total: 27 },
  { tipo: 'Elétrica', total: 21 },
  { tipo: 'Hidráulica', total: 16 },
  { tipo: 'Pintura', total: 6 },
  { tipo: 'Outros', total: 3 },
];

export const sampleRecent: { protocolo: string; cliente: string; tipo: string; local: string; data: string; status: RequestStatus }[] = [
  { protocolo: 'PD-0073', cliente: 'Marina Duarte', tipo: 'Hidráulica', local: 'Bloco B, banheiro do 2º andar', data: 'Hoje, 09:42', status: 'urgente' },
  { protocolo: 'PD-0072', cliente: 'Carlos Menezes', tipo: 'Elétrica', local: 'Recepção, tomada da bancada', data: 'Hoje, 08:15', status: 'aberto' },
  { protocolo: 'PD-0071', cliente: 'Patrícia Lopes', tipo: 'Civil', local: 'Estacionamento, piso da vaga 14', data: 'Ontem, 17:30', status: 'andamento' },
  { protocolo: 'PD-0070', cliente: 'Rafael Antunes', tipo: 'Civil', local: 'Sala 305, porta empenada', data: 'Ontem, 14:02', status: 'andamento' },
  { protocolo: 'PD-0069', cliente: 'Juliana Prado', tipo: 'Elétrica', local: 'Corredor do 1º andar, lâmpadas', data: 'Ontem, 10:48', status: 'concluido' },
];

export const sampleChannel = { whatsapp: 64, manual: 9 };

export const sampleSla = { noPrazo: 82, tempoMedio: '1 d 6 h', primeiraResposta: '4 min' };
