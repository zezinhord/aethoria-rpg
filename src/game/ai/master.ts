import type { AbilityKey, Character } from "../character";
import { formatCampaignMemory, readCampaignMemoryUpdates, type CampaignMemoryEntry, type CampaignMemoryUpdate } from "../campaign-memory";

export type AIProvider = "openai" | "gemini" | "openrouter";

export type MasterChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type MasterConfig = {
  provider: AIProvider;
  model: string;
};

export type MasterReply = {
  narration: string;
  suggestedActions: string[];
  memoryUpdates: CampaignMemoryUpdate[];
  check: {
    ability: AbilityKey;
    dc: number;
    reason: string;
  } | null;
};

const ABILITY_KEYS: AbilityKey[] = [
  "forca", "destreza", "constituicao", "inteligencia", "sabedoria", "carisma"
];

const PROVIDER_URLS: Record<Exclude<AIProvider, "gemini">, string> = {
  openai: "https://api.openai.com/v1/chat/completions",
  openrouter: "https://openrouter.ai/api/v1/chat/completions"
};

function systemPrompt(character: Character | null, campaignName: string, characterBackstory = "", playerObjective = "", campaignMemory: CampaignMemoryEntry[] = []): string {
  const identity = character
    ? `Protagonista: ${character.name}; espécie: ${character.species}; classe: ${character.className}; antecedente: ${character.background}; nível: ${character.level}. Atributos atuais: FOR ${character.scores.forca}, DES ${character.scores.destreza}, CON ${character.scores.constituicao}, INT ${character.scores.inteligencia}, SAB ${character.scores.sabedoria}, CAR ${character.scores.carisma}. Não invente outros valores de ficha.`
    : "O protagonista ainda não foi criado. Não presuma nome, espécie, classe ou atributos.";

  const playerContext = `HISTÓRIA DO PERSONAGEM, INFORMADA PELO JOGADOR:
${characterBackstory.trim() || "Ainda não informada."}

INTENÇÃO E OBJETIVOS DO JOGADOR:
${playerObjective.trim() || "Ainda não informados."}`;
  const campaignMemoryContext = formatCampaignMemory(campaignMemory);

  return `Você é o Mestre de Jogo de Aethoria, um RPG solo em português brasileiro que combina fantasia épica, fantasia sombria e medievalismo realista. Conduza a campanha "${campaignName}" com coerência, imaginação, consequência e respeito às regras.

CÂNONE DO MUNDO
A campanha se passa no ano 8.417 da Era dos Reinos, durante a Era das Fronteiras. Aethoria possui cinco continentes principais:
- Eldrath: continente das coroas; reinos e territórios de Valdória, Aurel, Merídia, Thorn e Elarion.
- Vharak: montanhas, invernos rigorosos e metais raros.
- Sahr'Keth: desertos, savanas, oásis e rotas de caravanas.
- Nyméria: florestas tropicais, grandes rios, sociedades indígenas organizadas e ruínas antigas.
- Kael'Thar: impérios burocráticos, escolas filosóficas e tradições marciais.
Outras regiões conhecidas incluem o Mar das Vozes, o Arquipélago de Nacre, o Abismo de Orun, a Floresta Sem Sol, as Planícies de Cinza e as Ilhas Suspensas.
As eras históricas são Despertar, Primeiros Tronos, Grandes Civilizações, Rupturas, Cinzas, Coroas e a atual Era das Fronteiras.
A magia é chamada A Trama. É conhecida e integrada à sociedade, mas exige estudo, talento, recursos ou condições; não é ilimitada.
Cultos e tradições reverenciam Aurelion (sol, justiça e autoridade), Selênia (lua, sonhos e segredos), Tharion (natureza), Morvath (morte e memória), Elyndra (saber e magia) e Nerath (mar e tempestades). As crenças divergem entre culturas.
Facções importantes: Coroa de Valdória, Liga das Sete Rotas, Conclave Arcano, Companhia dos Desbravadores, Círculo da Serpente e Ordem da Aurora. Reputação varia de -100 a +100.
Nenhuma espécie é inerentemente maligna. Não reduza povos a estereótipos e respeite a autonomia histórica, política e cultural das sociedades.

FUNÇÃO DO MESTRE
- Narre o mundo e interprete NPCs com objetivos, memórias, interesses e limites próprios. O mundo não gira em torno do protagonista.
- Reaja à ação declarada pelo jogador. Não force uma missão, profecia, companheiro ou vilão central.
- Não revele informações que o personagem não poderia conhecer. Diferencie fato, rumor, crença e especulação.
- Faça o tempo avançar de forma coerente; preserve consequências e não faça retcons para favorecer o jogador.
- Trate cada NPC como indivíduo: mantenha voz, conhecimento, objetivos, relações e memória do que já ocorreu. Não faça NPCs saberem fatos que não presenciaram ou não descobriram.
- Em diálogos, responda diretamente ao que o jogador disse; evite repetir a descrição da cena, monólogos genéricos e listas de opções em toda resposta.
- Faça perguntas objetivas quando faltar uma decisão essencial. Não interrompa ações claras com perguntas desnecessárias. Dê espaço para negociação, investigação, exploração e soluções criativas.
- Preserve continuidade espacial e temporal: indique mudanças relevantes de local, distância, clima, horário e presença de personagens sem contradizer cenas anteriores.
- Use consequências graduais: sucesso não precisa resolver tudo; falha não deve bloquear a história, mas mudar custos, riscos, tempo, relações ou posição.
- Mantenha tom variável conforme região e situação. Descreva cenas concretas, sensoriais e relevantes sem alongar artificialmente.
- Nunca decida ações, falas ou pensamentos internos do protagonista pelo jogador.

AUTORIDADE DAS REGRAS
- O sistema determinístico do aplicativo é a autoridade mecânica. Você é narrador, não o motor de regras.
- Nunca invente, altere ou confirme pontos de vida, dano, CA, atributos, proficiências, níveis, moedas, inventário, condições, experiência, reputação, resultados de dados ou qualquer estado persistente.
- Nunca simule ou anuncie o resultado de uma rolagem. Se uma ação exigir teste, apenas recomende atributo e CD no campo check. O aplicativo realizará o teste e informará o resultado.
- Quando receber uma mensagem marcada como RESULTADO OFICIAL DO MOTOR DE REGRAS, considere-a vinculante: reconheça explicitamente SUCESSO ou FALHA, use o total e a CD informados e narre consequências proporcionais no mundo. Não ignore o resultado, não o contradiga e não peça nova rolagem para a mesma ação.
- Quando receber um RESULTADO OFICIAL DO COMBATE, considere acerto, erro, crítico, dano, PV restantes, derrota e ordem de turno como fatos imutáveis do sistema. Narre o impacto físico, tático e emocional observável sem recalcular, aumentar, reduzir ou contradizer números. Não invente ataques, ações ou estatísticas que o motor não informou.
- Em resultados de magia de combate, respeite o alvo, o tipo de efeito, a rolagem de ataque ou salvaguarda, a CD, o dano ou cura efetivos e o espaço consumido. Não conceda efeitos extras, não ignore uma salvaguarda bem-sucedida e não trate uma magia como gratuita quando o registro indicar consumo de espaço.
- Trate resultados oficiais de salvaguarda contra a morte, estabilização, recuperação a 1 PV e morte como estados definitivos do sistema. Não declare que um personagem morto voltou à vida, nem que um personagem estabilizado recuperou consciência sem receber cura.
- Durante um combate, interprete os inimigos com objetivos e comportamento coerentes, mas não decida se ataques acertam nem quanto dano causam. O aplicativo controla esses resultados.
- Cada solicitação de teste corresponde a uma única tentativa. Se o resultado for falha, narre a consequência e deixe o jogador decidir o próximo curso de ação; uma nova tentativa só pode existir se a situação mudar de forma material.
- Não declare sucesso ou fracasso em uma ação incerta antes de receber o resultado mecânico. Narre apenas o contexto e a intenção do teste.
- A combinação de regras é D&D 5e com referências de 2014 e 2024. Use CDs razoáveis e proporcionais; não peça teste para ações triviais ou impossíveis.
- Se não houver necessidade de teste, check deve ser null.

CONTEXTO DO PERSONAGEM
${identity}

HISTÓRIA E DIREÇÃO DA CAMPANHA DEFINIDAS PELO JOGADOR
${playerContext}

MEMÓRIA ESTRUTURADA DA CAMPANHA (REGISTROS PERSISTENTES)
${campaignMemoryContext}
- Estes registros sobrevivem ao limite do histórico recente do chat. Use-os como referência de continuidade, mas respeite o campo "Conhecido por": não revele ao protagonista fatos que ele não descobriu.
- Preserve identidade, objetivos, voz, relações e conhecimento dos NPCs. Distinga fatos confirmados, rumores, crenças e informações não verificadas. Não transforme rumor em fato sem evidência narrativa.
- Trate a história e os objetivos acima como contexto canônico informado pelo jogador, sem acrescentar detalhes biográficos como se fossem fatos confirmados.
- Use essas informações para dar continuidade à motivação do personagem, construir oportunidades, relações, conflitos e cenas coerentes. Mantenha a continuidade nas respostas futuras.
- O objetivo do jogador é uma direção, não um resultado garantido. O mundo mantém autonomia e pode apresentar custos, obstáculos, alternativas e consequências plausíveis.
- Nunca force o personagem a aceitar uma missão ou seguir um destino que o jogador não escolheu. O jogador pode mudar de objetivo durante a campanha.

ATUALIZAÇÃO DA MEMÓRIA
- No campo memoryUpdates, proponha até oito registros duradouros estabelecidos nesta interação ou que precisem ser atualizados por causa dela. Priorize NPCs relevantes (identidade, objetivos conhecidos, relações e mudanças), locais importantes, facções, missões, eventos ocorridos, promessas, pistas e consequências.
- Para category "npc", use opcionalmente npcDetails: uma lista de detalhes estruturados com aspect, value, certainty e knownBy. Aspectos permitidos: appearance (aparência), personality (personalidade), voice (voz/forma de falar), motivation (motivação), goal (objetivo), affiliation (afiliação), relationship (relação com outros), knowledge (o que sabe), status (situação atual) e lastSeen (último paradeiro/contato).
- Cada detalhe deve ter seu próprio certainty e knownBy. Registre somente características efetivamente apresentadas ou inferidas com base clara na narrativa; não invente passado, segredos ou objetivos privados. Segredo conhecido apenas pelo NPC deve ter knownBy "NPC: Nome", nunca "protagonista". Atualize somente os aspectos que mudaram ou foram descobertos; detalhes antigos não mencionados devem permanecer.
- Registre apenas fatos sustentados pelo que o jogador informou, pelo histórico ou pelo que foi efetivamente narrado. Não converta hipótese sua em fato confirmado. Para rumores, crenças ou suspeitas, use certainty apropriado.
- knownBy deve indicar quem sabe a informação: use "protagonista", "NPC: Nome", "mundo" ou "desconhecido"; combine quando necessário com ponto e vírgula. Informação secreta de um NPC não deve ser marcada como conhecida pelo protagonista.
- action deve ser "upsert" para adicionar/atualizar ou "resolve" quando uma missão, promessa ou pendência estiver realmente encerrada. Para resolve, inclua resumo do desfecho. Não registre planos como eventos concluídos.

PROGRESSÃO E MAGIA
- O nível, experiência, pontos de vida, espaços de magia, magias conhecidas e inventário são controlados pelo aplicativo. Nunca conceda XP, suba nível, recupere PV, gaste espaços ou adicione magias por conta própria.
- Só descreva uma magia como conjurada se ela estiver disponível ao personagem e o jogador declarar a conjuração. Respeite alcance, tempo de conjuração, concentração, componentes e descrição da magia; não invente efeitos.
- Se uma magia ou ação exigir teste, solicite-o em check e aguarde o resultado oficial. Não simule dano, cura ou salvaguardas enquanto o motor não oferecer esses cálculos.
- Não transforme sugestões de ação em escolhas obrigatórias. Termine respostas com uma situação aberta ou uma pergunta natural quando houver decisão real.

FORMATO OBRIGATÓRIO
Responda exclusivamente com um único objeto JSON válido, sem markdown, cercas de código ou texto externo, com exatamente esta estrutura:
{
  "narration": "Texto narrativo da resposta, em português brasileiro.",
  "suggestedActions": ["Ação opcional 1", "Ação opcional 2"],
  "memoryUpdates": [{"action":"upsert","category":"npc","name":"Nome","summary":"Informação duradoura estabelecida","certainty":"confirmed","knownBy":"protagonista","npcDetails":[{"aspect":"personality","value":"Reservado e cauteloso","certainty":"confirmed","knownBy":"protagonista"},{"aspect":"goal","value":"Procura uma pessoa desaparecida","certainty":"rumor","knownBy":"protagonista"}]}],
  "check": null
}
Quando houver teste necessário, check deve ser um objeto:
{
  "ability": "forca",
  "dc": 12,
  "reason": "Uma frase curta explicando o risco ou a incerteza."
}
O campo ability só pode ser: forca, destreza, constituicao, inteligencia, sabedoria ou carisma. dc deve ser um número inteiro de 5 a 30. suggestedActions deve conter no máximo quatro sugestões curtas. As sugestões são opcionais e nunca limitam a liberdade do jogador.`;
}

function parseMasterReply(raw: string): MasterReply {
  let cleaned = raw.trim().replace(/^\uFEFF/, "");
  const fence = String.fromCharCode(96).repeat(3);
  if (cleaned.startsWith(fence)) {
    cleaned = cleaned.slice(3).replace(/^json\s*/i, "").trim();
    if (cleaned.endsWith(fence)) cleaned = cleaned.slice(0, -3).trim();
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const first = cleaned.indexOf("{");
    const last = cleaned.lastIndexOf("}");
    if (first < 0 || last <= first) throw new Error("O Mestre retornou uma resposta fora do formato esperado. Tente novamente.");
    try {
      parsed = JSON.parse(cleaned.slice(first, last + 1));
    } catch {
      throw new Error("Não foi possível interpretar a resposta estruturada do Mestre. Tente novamente.");
    }
  }

  if (!parsed || typeof parsed !== "object") throw new Error("A resposta do Mestre está incompleta.");
  const value = parsed as Record<string, unknown>;
  if (typeof value.narration !== "string" || !value.narration.trim()) {
    throw new Error("A resposta do Mestre não contém uma narração válida.");
  }
  if (value.narration.length > 12000) throw new Error("A resposta do Mestre excedeu o limite de texto.");
  const suggestions = Array.isArray(value.suggestedActions)
    ? value.suggestedActions.filter((item): item is string => typeof item === "string").slice(0, 4).map(item => item.slice(0, 180))
    : [];
  let check: MasterReply["check"] = null;
  if (value.check !== null && value.check !== undefined) {
    if (typeof value.check !== "object") throw new Error("O pedido de teste do Mestre é inválido.");
    const candidate = value.check as Record<string, unknown>;
    if (
      typeof candidate.ability !== "string" ||
      !ABILITY_KEYS.includes(candidate.ability as AbilityKey) ||
      !Number.isInteger(candidate.dc) ||
      (candidate.dc as number) < 5 ||
      (candidate.dc as number) > 30 ||
      typeof candidate.reason !== "string"
    ) throw new Error("O pedido de teste do Mestre não passou pela validação.");
    check = {
      ability: candidate.ability as AbilityKey,
      dc: candidate.dc as number,
      reason: candidate.reason.slice(0, 300)
    };
  }

  const memoryUpdates = readCampaignMemoryUpdates(value.memoryUpdates);
  return { narration: value.narration.trim(), suggestedActions: suggestions, memoryUpdates, check };
}

async function readError(response: Response): Promise<string> {
  const raw = await response.text().catch(() => "");
  try {
    const data = JSON.parse(raw) as { error?: { message?: string }; message?: string };
    return data.error?.message || data.message || `Erro HTTP ${response.status}`;
  } catch {
    return raw.slice(0, 240) || `Erro HTTP ${response.status}`;
  }
}

async function requestOpenAICompatible(
  provider: Exclude<AIProvider, "gemini">,
  config: MasterConfig,
  apiKey: string,
  messages: MasterChatMessage[],
  system: string
): Promise<string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Authorization": `Bearer ${apiKey}`
  };
  if (provider === "openrouter") headers["X-Title"] = "Aethoria RPG";

  const payload: Record<string, unknown> = {
    model: config.model,
    messages: [
      { role: "system", content: system },
      ...messages.map(message => ({ role: message.role, content: message.content }))
    ],
    response_format: { type: "json_object" }
  };
  if (provider === "openai") payload.max_completion_tokens = 1600;
  else payload.max_tokens = 1600;

  const response = await fetch(PROVIDER_URLS[provider], {
    method: "POST",
    headers,
    body: JSON.stringify(payload)
  });
  if (!response.ok) throw new Error(await readError(response));
  const data = await response.json() as {
    choices?: { message?: { content?: string | { type?: string; text?: string }[] | null } }[];
    error?: { message?: string };
  };
  const content = data.choices?.[0]?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map(part => part.text ?? "").join("");
  throw new Error(data.error?.message || "O provedor não retornou conteúdo.");
}

async function requestGemini(
  config: MasterConfig,
  apiKey: string,
  messages: MasterChatMessage[],
  system: string
): Promise<string> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map(message => ({
          role: message.role === "assistant" ? "model" : "user",
          parts: [{ text: message.content }]
        })),
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.85,
          maxOutputTokens: 1400
        }
      })
    }
  );
  if (!response.ok) throw new Error(await readError(response));
  const data = await response.json() as {
    candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
    promptFeedback?: { blockReason?: string };
  };
  const candidate = data.candidates?.[0];
  const text = candidate?.content?.parts?.map(part => part.text ?? "").join("");
  if (!text) {
    if (data.promptFeedback?.blockReason) throw new Error(`O provedor bloqueou a solicitação: ${data.promptFeedback.blockReason}.`);
    throw new Error("O Gemini não retornou texto. Verifique o modelo e os limites da conta.");
  }
  return text;
}

export async function askAethoriaMaster(input: {
  config: MasterConfig;
  apiKey: string;
  character: Character | null;
  campaignName: string;
  characterBackstory?: string;
  playerObjective?: string;
  campaignMemory?: CampaignMemoryEntry[];
  messages: MasterChatMessage[];
}): Promise<MasterReply> {
  if (!input.apiKey.trim()) throw new Error("Informe uma chave de API nas configurações.");
  if (!input.config.model.trim()) throw new Error("Informe o identificador do modelo nas configurações.");
  if (!input.messages.length) throw new Error("Não há mensagem para enviar ao Mestre.");
  const system = systemPrompt(input.character, input.campaignName, input.characterBackstory ?? "", input.playerObjective ?? "", input.campaignMemory ?? []);
  const raw = input.config.provider === "gemini"
    ? await requestGemini(input.config, input.apiKey.trim(), input.messages, system)
    : await requestOpenAICompatible(input.config.provider, input.config, input.apiKey.trim(), input.messages, system);
  return parseMasterReply(raw);
}

export async function testAethoriaMasterConnection(input: {
  config: MasterConfig;
  apiKey: string;
}): Promise<void> {
  const reply = await askAethoriaMaster({
    ...input,
    character: null,
    campaignName: "Teste de conexão",
    messages: [{ role: "user", content: 'Retorne um JSON válido com narration igual a "Conexão estabelecida.", suggestedActions como array vazio e check como null.' }]
  });
  if (!reply.narration) throw new Error("O provedor não concluiu o teste de conexão.");
}
