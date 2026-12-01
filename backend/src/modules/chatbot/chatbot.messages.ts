/**
 * Todas as mensagens que o robô envia, com o texto padrão e as variáveis que cada uma aceita.
 * O dono da empresa troca qualquer texto pelo painel (Chatbot → Mensagens); o que ele não mudou
 * continua com o padrão daqui. Este arquivo é a única lista: painel, API e robô leem dele.
 */

export const VARIABLES = {
  nome: 'Primeiro nome do cliente (se o WhatsApp informar)',
  empresa: 'Nome da empresa (Configurações)',
  tipo: 'Tipo de serviço escolhido',
  defeito: 'Defeito descrito pelo cliente',
  local: 'Local informado pelo cliente',
  foto: '"enviada" ou "sem foto"',
  protocolo: 'Número do pedido, ex.: PD-0012',
} as const;

export type Variable = keyof typeof VARIABLES;

export interface MessageDef {
  key: string;
  group: 'inicio' | 'coleta' | 'foto' | 'resumo' | 'avisos';
  label: string;
  /** Quando o robô envia esta mensagem. */
  when: string;
  text: string;
  vars: Variable[];
  /** Variáveis que não podem faltar (ex.: o protocolo na confirmação). */
  required?: Variable[];
}

export const MESSAGE_DEFS = [
  {
    key: 'saudacao',
    group: 'inicio',
    label: 'Saudação',
    when: 'Primeira resposta da conversa. A lista dos tipos de serviço vem logo abaixo, sozinha.',
    text: 'Olá, {nome}! Aqui é o atendimento da *{empresa}*.\nVou registrar o seu pedido de manutenção. Qual é o tipo de serviço?',
    vars: ['nome', 'empresa'],
  },
  {
    key: 'menu_rodape',
    group: 'inicio',
    label: 'Instrução abaixo da lista de tipos',
    when: 'Sempre que a lista de tipos aparece.',
    text: 'Responda com o *número* da opção.',
    vars: [],
  },
  {
    key: 'opcao_invalida',
    group: 'inicio',
    label: 'Opção que não existe',
    when: 'O cliente respondeu algo que não é um dos tipos. A lista aparece de novo.',
    text: 'Não entendi a opção. Qual é o tipo de serviço?',
    vars: ['nome'],
  },
  {
    key: 'pedir_defeito',
    group: 'coleta',
    label: 'Pedir o defeito',
    when: 'Logo depois que o cliente escolhe o tipo.',
    text: 'Certo, *{tipo}*.\nDescreva o defeito: o que está acontecendo?',
    vars: ['nome', 'tipo'],
  },
  {
    key: 'defeito_curto',
    group: 'coleta',
    label: 'Defeito curto demais',
    when: 'A descrição tem menos de 5 letras.',
    text: 'Preciso de um pouco mais de detalhe. Descreva o defeito em poucas palavras.',
    vars: ['nome', 'tipo'],
  },
  {
    key: 'pedir_local',
    group: 'coleta',
    label: 'Pedir o local',
    when: 'Depois que o cliente descreve o defeito.',
    text: 'Anotado. Em qual *local* fica o problema? (bloco, andar, sala...)',
    vars: ['nome', 'tipo', 'defeito'],
  },
  {
    key: 'local_curto',
    group: 'coleta',
    label: 'Local vazio',
    when: 'O cliente não informou o local.',
    text: 'Informe o local do problema (bloco, andar, sala...).',
    vars: ['nome'],
  },
  {
    key: 'pedir_foto',
    group: 'foto',
    label: 'Pedir a foto',
    when: 'Depois do local, se "Pedir foto" estiver ligado e o cliente ainda não mandou nenhuma.',
    text: 'Se puder, envie uma *foto* do problema. Se não tiver, responda *pular*.',
    vars: ['nome', 'tipo', 'local'],
  },
  {
    key: 'foto_invalida',
    group: 'foto',
    label: 'Resposta sem foto',
    when: 'Na hora da foto, o cliente escreveu outra coisa.',
    text: 'Envie uma foto do problema ou responda *pular* para continuar sem foto.',
    vars: ['nome'],
  },
  {
    key: 'foto_antes',
    group: 'foto',
    label: 'Foto antes da hora',
    when: 'O cliente mandou a foto quando o robô pedia o defeito. A foto fica guardada.',
    text: 'Recebi a foto. Agora descreva o defeito em poucas palavras.',
    vars: ['nome', 'tipo'],
  },
  {
    key: 'resumo',
    group: 'resumo',
    label: 'Resumo para conferir',
    when: 'Antes de registrar. O cliente responde 1, 2 ou 3.',
    text: 'Confira o seu pedido:\n\n*Tipo:* {tipo}\n*Defeito:* {defeito}\n*Local:* {local}\n*Foto:* {foto}\n\n*1* - Confirmar\n*2* - Corrigir\n*3* - Cancelar',
    vars: ['nome', 'tipo', 'defeito', 'local', 'foto'],
  },
  {
    key: 'resumo_invalido',
    group: 'resumo',
    label: 'Resposta inválida no resumo',
    when: 'O cliente respondeu algo diferente de 1, 2 ou 3.',
    text: 'Responda *1* para confirmar, *2* para corrigir ou *3* para cancelar.',
    vars: ['nome'],
  },
  {
    key: 'corrigir',
    group: 'resumo',
    label: 'Corrigir o pedido',
    when: 'O cliente escolheu "2 - Corrigir". A lista de tipos aparece de novo.',
    text: 'Sem problema, vamos de novo. Qual é o tipo de serviço?',
    vars: ['nome'],
  },
  {
    key: 'confirmacao',
    group: 'resumo',
    label: 'Pedido registrado',
    when: 'Depois que o pedido é gravado. Precisa ter o {protocolo}.',
    text: 'Pronto! Seu pedido foi registrado com o protocolo *{protocolo}*.\nA equipe já foi avisada. Guarde esse número para acompanhar.',
    vars: ['nome', 'tipo', 'local', 'protocolo'],
    required: ['protocolo'],
  },
  {
    key: 'pedido_cancelado',
    group: 'resumo',
    label: 'Cancelou no resumo',
    when: 'O cliente escolheu "3 - Cancelar".',
    text: 'Pedido cancelado. Quando quiser abrir outro, é só mandar uma mensagem.',
    vars: ['nome'],
  },
  {
    key: 'desistiu',
    group: 'avisos',
    label: 'Cliente escreveu "cancelar"',
    when: 'No meio do pedido, o cliente escreveu cancelar, sair ou parar.',
    text: 'Tudo bem, cancelei. Quando quiser abrir um pedido, é só mandar uma mensagem.',
    vars: ['nome'],
  },
  {
    key: 'chamar_atendente',
    group: 'avisos',
    label: 'Cliente pediu um atendente',
    when: 'O cliente escreveu atendente, humano ou pessoa. Depois disso o robô para de responder na conversa.',
    text: 'Certo! Vou chamar um atendente para continuar com você. Aguarde um instante.',
    vars: ['nome', 'empresa'],
  },
  {
    key: 'midia_nao_suportada',
    group: 'avisos',
    label: 'Áudio, vídeo ou documento',
    when: 'O cliente mandou algo que o robô não lê.',
    text: 'Por aqui eu só consigo ler *texto* e *fotos*. Pode escrever, por favor?',
    vars: ['nome'],
  },
  {
    key: 'foto_falhou',
    group: 'avisos',
    label: 'Foto que não abriu',
    when: 'A foto chegou corrompida ou não pôde ser baixada.',
    text: 'Não consegui abrir essa foto. Pode enviar de novo, por favor?',
    vars: ['nome'],
  },
  {
    key: 'sem_tipos',
    group: 'avisos',
    label: 'Nenhum tipo de serviço ativo',
    when: 'Todos os tipos estão desativados em Configurações. A conversa vai para um atendente.',
    text: 'No momento não consigo registrar pedidos por aqui. Vou chamar um atendente para falar com você.',
    vars: ['nome', 'empresa'],
  },
  {
    key: 'despedida',
    group: 'avisos',
    label: 'Despedida do atendente',
    when: 'Sugerida quando o atendente encerra a conversa. Ele pode mudar ou apagar na hora.',
    text: 'Obrigado pelo contato, {nome}! Se precisar de algo mais, é só mandar uma mensagem por aqui.',
    vars: ['nome', 'empresa'],
  },
  {
    key: 'erro_registro',
    group: 'avisos',
    label: 'Erro ao registrar',
    when: 'O pedido não pôde ser gravado (ex.: o tipo foi desativado no meio da conversa). A conversa vai para um atendente.',
    text: 'Não consegui registrar o pedido agora. Vou chamar um atendente para ajudar você.',
    vars: ['nome'],
  },
] as const satisfies readonly MessageDef[];

export type MessageKey = (typeof MESSAGE_DEFS)[number]['key'];
export type BotTexts = Record<MessageKey, string>;

export const MAX_MESSAGE_LENGTH = 1000;

const DEFS_BY_KEY = new Map<string, MessageDef>(MESSAGE_DEFS.map((d) => [d.key, d]));

export const isMessageKey = (key: string): key is MessageKey => DEFS_BY_KEY.has(key);

export function defaultTexts(): BotTexts {
  return Object.fromEntries(MESSAGE_DEFS.map((d) => [d.key, d.text])) as BotTexts;
}

/** Junta os textos salvos com os padrões (chaves desconhecidas ou vazias são ignoradas). */
export function mergeTexts(saved: unknown): BotTexts {
  const texts = defaultTexts();
  if (saved && typeof saved === 'object') {
    for (const [key, value] of Object.entries(saved)) {
      if (isMessageKey(key) && typeof value === 'string' && value.trim()) texts[key] = value;
    }
  }
  return texts;
}

/** Problema no texto de uma mensagem, ou `null` se está tudo certo. */
export function validateText(key: MessageKey, text: string): string | null {
  const def = DEFS_BY_KEY.get(key)!;
  if (!text.trim()) return `"${def.label}" não pode ficar vazia`;
  if (text.length > MAX_MESSAGE_LENGTH) return `"${def.label}" passou de ${MAX_MESSAGE_LENGTH} letras`;
  const used = [...text.matchAll(/\{([^{}\s]+)\}/g)].map((m) => m[1]!);
  const unknown = used.find((v) => !(def.vars as readonly string[]).includes(v));
  if (unknown) {
    const allowed = def.vars.length ? def.vars.map((v) => `{${v}}`).join(', ') : 'nenhuma variável';
    return `"${def.label}" usa {${unknown}}, que não existe nesse momento da conversa. Pode usar: ${allowed}`;
  }
  const missing = def.required?.find((v) => !used.includes(v));
  if (missing) return `"${def.label}" precisa ter {${missing}}`;
  return null;
}

/**
 * Troca as {variáveis} pelos valores. Sem o nome do cliente, "Olá, {nome}!" vira "Olá!"
 * (some também a vírgula ou o espaço antes), para nunca sair "Olá, !".
 */
export function renderText(template: string, values: Partial<Record<Variable, string | null | undefined>>): string {
  return template
    .replace(/(,\s*|\s+)?\{(\w+)\}/g, (match, before: string | undefined, name: string) => {
      if (!(name in VARIABLES)) return match;
      const value = values[name as Variable];
      if (value) return `${before ?? ''}${value}`;
      return '';
    })
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}
