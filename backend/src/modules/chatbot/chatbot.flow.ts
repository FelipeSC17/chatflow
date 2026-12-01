/**
 * Roteiro do chatbot de pedidos de manutenção.
 *
 * Função pura: recebe em que ponto a conversa está e o que o cliente mandou,
 * e devolve o que responder e o próximo ponto. Não toca em banco nem em WhatsApp,
 * então o mesmo roteiro serve para o simulador e para o WhatsApp de verdade.
 * Os textos vêm de fora (o dono edita no painel); o padrão está em chatbot.messages.ts.
 */
import { defaultTexts, renderText, type BotTexts, type MessageKey, type Variable } from './chatbot.messages.js';

export type BotStep = 'inicio' | 'tipo' | 'defeito' | 'local' | 'foto' | 'confirmar';

export interface BotData {
  typeId?: string;
  typeName?: string;
  description?: string;
  location?: string;
  photoFile?: string;
}

export interface BotState {
  step: BotStep;
  data: BotData;
}

export interface BotInput {
  text: string;
  /** Nome do arquivo já salvo, quando o cliente mandou uma foto. */
  photoFile?: string;
}

export interface BotContext {
  companyName: string;
  contactName: string | null;
  /** Tipos de serviço ativos, na ordem do menu. */
  types: { id: string; name: string }[];
  /** Textos das mensagens (padrão + o que o dono mudou). */
  texts?: BotTexts;
  /** Desligado, o robô não pede foto (mas aceita se o cliente mandar). */
  askPhoto?: boolean;
}

export type BotAction =
  | { kind: 'criar-pedido'; data: Required<Pick<BotData, 'typeId' | 'description' | 'location'>> & Pick<BotData, 'photoFile'> }
  | { kind: 'chamar-atendente' };

export interface BotResult {
  state: BotState;
  replies: string[];
  action?: BotAction;
}

export const INITIAL_STATE: BotState = { step: 'inicio', data: {} };

/** Minúsculas, sem acento e sem pontuação nas pontas: "Elétrica!" → "eletrica". */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const isOneOf = (text: string, words: string[]) => words.includes(normalize(text));

const WANTS_HUMAN = /\b(atendente|humano|pessoa|alguem)\b/;
/** Enquanto o cliente descreve o problema, "pessoa" e "alguém" são comuns ("uma pessoa caiu"): só valem os pedidos claros. */
const WANTS_HUMAN_STRICT = /\b(atendente|humano)\b/;
const CANCEL_WORDS = ['cancelar', 'cancela', 'sair', 'parar'];
const SKIP_WORDS = ['pular', 'pula', 'nao', 'n', 'sem foto', 'nao tenho', 'nao tenho foto', '0'];
const YES_WORDS = ['1', 'sim', 's', 'confirmar', 'confirmo', 'confirma', 'ok', 'isso', 'certo', 'correto'];
const FIX_WORDS = ['2', 'corrigir', 'corrige', 'errado', 'mudar', 'alterar'];
const NO_WORDS = ['3', 'cancelar', 'nao', 'n'];

function pickType(text: string, ctx: BotContext) {
  const clean = normalize(text);
  const n = /^\d{1,2}$/.test(clean) ? Number(clean) : NaN;
  if (n >= 1 && n <= ctx.types.length) return ctx.types[n - 1];
  if (clean.length < 3) return undefined;
  // Aceita o nome escrito: "hidraulica", "é elétrica", "problema civil".
  return ctx.types.find((t) => clean.includes(normalize(t.name)) || normalize(t.name).startsWith(clean));
}

export function runBot(state: BotState, input: BotInput, ctx: BotContext): BotResult {
  const text = input.text.trim();
  const clean = normalize(text);
  const texts = ctx.texts ?? defaultTexts();
  const askPhoto = ctx.askPhoto ?? true;

  /** Texto da mensagem, já com as variáveis do momento preenchidas. */
  const say = (key: MessageKey, data: BotData = state.data) => {
    const values: Partial<Record<Variable, string | null | undefined>> = {
      nome: ctx.contactName?.trim().split(/\s+/)[0],
      empresa: ctx.companyName,
      tipo: data.typeName,
      defeito: data.description,
      local: data.location,
      foto: data.photoFile ? 'enviada' : 'sem foto',
    };
    return renderText(texts[key], values);
  };

  const menu = () => ctx.types.map((t, i) => `*${i + 1}* - ${t.name}`).join('\n');
  const askType = (key: MessageKey) => [say(key), menu(), say('menu_rodape')].filter(Boolean).join('\n\n');

  if (ctx.types.length === 0) {
    return { state: INITIAL_STATE, replies: [say('sem_tipos')], action: { kind: 'chamar-atendente' } };
  }

  // Pedidos que valem em qualquer ponto da conversa.
  const describing = state.step === 'defeito' || state.step === 'local';
  if ((describing ? WANTS_HUMAN_STRICT : WANTS_HUMAN).test(clean)) {
    // Guarda o que já foi coletado (ex.: o tipo): o atendente vê em que fila a conversa está.
    return { state: { step: 'inicio', data: state.data }, replies: [say('chamar_atendente')], action: { kind: 'chamar-atendente' } };
  }
  if (state.step !== 'inicio' && state.step !== 'confirmar' && isOneOf(text, CANCEL_WORDS)) {
    return { state: INITIAL_STATE, replies: [say('desistiu')] };
  }

  switch (state.step) {
    case 'inicio':
      return { state: { step: 'tipo', data: {} }, replies: [askType('saudacao')] };

    case 'tipo': {
      const type = input.photoFile ? undefined : pickType(text, ctx);
      if (!type) return { state, replies: [askType('opcao_invalida')] };
      const data = { typeId: type.id, typeName: type.name };
      return { state: { step: 'defeito', data }, replies: [say('pedir_defeito', data)] };
    }

    case 'defeito': {
      // Foto mandada antes da hora: guarda e continua pedindo a descrição.
      if (input.photoFile && text.length < 5) {
        return { state: { ...state, data: { ...state.data, photoFile: input.photoFile } }, replies: [say('foto_antes')] };
      }
      if (text.length < 5) return { state, replies: [say('defeito_curto')] };
      const data = { ...state.data, description: text.slice(0, 2000), photoFile: input.photoFile ?? state.data.photoFile };
      return { state: { step: 'local', data }, replies: [say('pedir_local', data)] };
    }

    case 'local': {
      if (text.length < 2) return { state, replies: [say('local_curto')] };
      const data = { ...state.data, location: text.slice(0, 300), photoFile: input.photoFile ?? state.data.photoFile };
      // Foto já recebida ou desligada no painel: vai direto para o resumo.
      if (data.photoFile || !askPhoto) return { state: { step: 'confirmar', data }, replies: [say('resumo', data)] };
      return { state: { step: 'foto', data }, replies: [say('pedir_foto', data)] };
    }

    case 'foto': {
      if (input.photoFile) {
        const data = { ...state.data, photoFile: input.photoFile };
        return { state: { step: 'confirmar', data }, replies: [say('resumo', data)] };
      }
      if (isOneOf(text, SKIP_WORDS)) return { state: { step: 'confirmar', data: state.data }, replies: [say('resumo')] };
      return { state, replies: [say('foto_invalida')] };
    }

    case 'confirmar': {
      const { typeId, description, location, photoFile } = state.data;
      if (isOneOf(text, YES_WORDS) && typeId && description && location) {
        return { state: INITIAL_STATE, replies: [], action: { kind: 'criar-pedido', data: { typeId, description, location, photoFile } } };
      }
      if (isOneOf(text, FIX_WORDS)) return { state: { step: 'tipo', data: {} }, replies: [askType('corrigir')] };
      if (isOneOf(text, NO_WORDS)) return { state: INITIAL_STATE, replies: [say('pedido_cancelado')] };
      return { state, replies: [say('resumo_invalido')] };
    }
  }
}

/** Mensagem final, depois que o pedido foi gravado. */
export function confirmationMessage(
  protocol: string,
  ctx: { texts?: BotTexts; contactName?: string | null; typeName?: string; location?: string } = {},
): string {
  const texts = ctx.texts ?? defaultTexts();
  return renderText(texts.confirmacao, {
    protocolo: protocol,
    nome: ctx.contactName?.trim().split(/\s+/)[0],
    tipo: ctx.typeName,
    local: ctx.location,
  });
}
