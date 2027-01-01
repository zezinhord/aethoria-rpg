import { useEffect, useMemo, useState } from "react";
import { BookOpen, Backpack, Map, MessageCircle, Plus, Send, Settings, Shield, Sparkles, UserRound, X, Minus, Heart, Save, RotateCcw, Pencil, Dices } from "lucide-react";
import {
  ABILITIES, BACKGROUNDS, CLASSES, DEFAULT_SCORES, SPECIES,
  abilityModifier, abilityCost, pointsSpent, applyOriginBonuses,
  speciesDetails, classDetails, backgroundDetails,
  type AbilityKey, type AbilityScores, type Character
} from "./game/character";
import { resolveCheck } from "./game/dice";
import { askAethoriaMaster, testAethoriaMasterConnection, type AIProvider } from "./game/ai/master";
import { WORLD_ENTRIES, type WorldCategory } from "./game/world";
import { grantExperience, initialHitPoints, proficiencyBonus, xpProgress } from "./game/progression";
import { SPELLS, canLearnSpell, spellSlots, spellcastingAbility } from "./game/spells";
import { createSceneIllustration, loadSceneIllustration } from "./game/illustration";
import { applyShortRest, applyLongRest, hitDieSize } from "./game/rest";

type InventoryItem = { id: string; name: string; category: string; quantity: number; weight: number; description: string; equipped: boolean; armorBase?: number; dexCap?: number; acBonus?: number; damage?: string; weaponAbility?: string; properties?: string };
type Currency = { pc: number; pp: number; po: number };
type Campaign = { id: string; name: string; updatedAt: string; messages: { role: "master" | "player" | "roll"; text: string; imageId?: string }[]; character?: Character | null; inventory?: InventoryItem[]; currency?: Currency; spellbook?: string[]; spellSlotsUsed?: Record<string, number>; portraitId?: string; setupComplete?: boolean; pendingCheck?: { ability: AbilityKey; dc: number; reason: string } | null };
type Panel = "journey" | "character" | "inventory" | "spells" | "world" | "settings";

const ITEM_CATALOG: Omit<InventoryItem, "id">[] = [
  {name:"Espada longa",category:"Arma",quantity:1,weight:1.5,description:"Arma marcial corpo a corpo.",equipped:false,damage:"1d8 cortante (1d10 versátil)",weaponAbility:"Força",properties:"Versátil"},
  {name:"Espada curta",category:"Arma",quantity:1,weight:1,description:"Arma simples e ágil.",equipped:false,damage:"1d6 perfurante",weaponAbility:"Destreza ou Força",properties:"Acuidade, leve"},
  {name:"Adaga",category:"Arma",quantity:1,weight:0.25,description:"Pode ser usada em combate corpo a corpo ou arremessada.",equipped:false,damage:"1d4 perfurante",weaponAbility:"Destreza ou Força",properties:"Acuidade, leve, arremesso"},
  {name:"Arco longo",category:"Arma",quantity:1,weight:1,description:"Arma de ataque à distância.",equipped:false,damage:"1d8 perfurante",weaponAbility:"Destreza",properties:"Munição, pesada, duas mãos"},
  {name:"Machado de batalha",category:"Arma",quantity:1,weight:2,description:"Machado marcial.",equipped:false,damage:"1d8 cortante (1d10 versátil)",weaponAbility:"Força",properties:"Versátil"},
  {name:"Maça",category:"Arma",quantity:1,weight:2,description:"Arma simples contundente.",equipped:false,damage:"1d6 contundente",weaponAbility:"Força",properties:"—"},
  {name:"Armadura acolchoada",category:"Armadura",quantity:1,weight:4,description:"Armadura leve.",equipped:false,armorBase:11,dexCap:99,properties:"Leve"},
  {name:"Armadura de couro",category:"Armadura",quantity:1,weight:5,description:"Armadura leve.",equipped:false,armorBase:11,dexCap:99,properties:"Leve"},
  {name:"Cota de escamas",category:"Armadura",quantity:1,weight:22.5,description:"Armadura média.",equipped:false,armorBase:14,dexCap:2,properties:"Média; desvantagem em Furtividade"},
  {name:"Cota de malha",category:"Armadura",quantity:1,weight:27.5,description:"Armadura pesada.",equipped:false,armorBase:16,dexCap:0,properties:"Pesada; Força 13; desvantagem em Furtividade"},
  {name:"Escudo",category:"Equipamento",quantity:1,weight:3,description:"Enquanto equipado, concede +2 à CA.",equipped:false,acBonus:2,properties:"Requer uma mão"},
  {name:"Mochila de aventureiro",category:"Equipamento",quantity:1,weight:2.5,description:"Mochila para transportar suprimentos.",equipped:false,properties:"Equipamento de exploração"},
  {name:"Kit de explorador",category:"Equipamento",quantity:1,weight:29,description:"Suprimentos básicos para viagem.",equipped:false,properties:"Kit de exploração"},
  {name:"Poção de cura",category:"Consumível",quantity:1,weight:0.25,description:"Recupera 2d4 + 2 pontos de vida quando consumida.",equipped:false,properties:"Consumível; cura 2d4 + 2 PV"},
  {name:"Tocha",category:"Equipamento",quantity:1,weight:0.5,description:"Fonte portátil de iluminação.",equipped:false,properties:"Iluminação"},
  {name:"Corda de cânhamo (15 m)",category:"Ferramenta",quantity:1,weight:5,description:"Corda resistente para escalada e amarração.",equipped:false,properties:"Utilidade"}
];
const abilityLabel = (key: AbilityKey) => ABILITIES.find(item => item.key === key)?.label ?? key;
const signed = (value: number) => value >= 0 ? `+${value}` : String(value);
const DEFAULT_MODELS: Record<AIProvider, string> = {
  openai: "gpt-6.2-sol",
  gemini: "gemini-3.8-flash",
  openrouter: "openrouter/free"
};
function loadAIConfig(): { provider: AIProvider; model: string } {
  try {
    const saved = JSON.parse(localStorage.getItem("aethoria-ai-config") || "{}") as { provider?: string; model?: string };
    const provider: AIProvider = saved.provider === "openai" || saved.provider === "gemini" || saved.provider === "openrouter" ? saved.provider : "openrouter";
    return { provider, model: typeof saved.model === "string" && saved.model ? saved.model : DEFAULT_MODELS[provider] };
  } catch {
    return { provider: "openrouter", model: DEFAULT_MODELS.openrouter };
  }
}

function StoredSceneImage({ imageId }: { imageId: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => { let live = true; loadSceneIllustration(imageId).then(value => { if (live) setSrc(value); }); return () => { live = false; }; }, [imageId]);
  if (!src) return <p className="illustration-loading">Carregando ilustração…</p>;
  return <img className="scene-illustration" src={src} alt="Ilustração da cena da campanha" loading="lazy" />;
}

function App() {
  const [campaigns, setCampaigns] = useState<Campaign[]>(() => {
    try { return JSON.parse(localStorage.getItem("aethoria-campaigns") || "[]"); } catch { return []; }
  });
  const [activeId, setActiveId] = useState<string | null>(localStorage.getItem("aethoria-active"));
  const [panel, setPanel] = useState<Panel>("journey");
  const [draft, setDraft] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [newName, setNewName] = useState("Minha primeira campanha");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [editingCharacter, setEditingCharacter] = useState(false);
  const [characterName, setCharacterName] = useState("");
  const [species, setSpecies] = useState("Humano");
  const [className, setClassName] = useState("Guerreiro");
  const [background, setBackground] = useState("Artesão");
  const [alignment, setAlignment] = useState("Neutro");
  const [baseScores, setBaseScores] = useState<AbilityScores>({ ...DEFAULT_SCORES });
  const [bonusPrimary, setBonusPrimary] = useState<AbilityKey>("forca");
  const [bonusSecondary, setBonusSecondary] = useState<AbilityKey>("constituicao");
  const [showRoll, setShowRoll] = useState(false);
  const [rollAbility, setRollAbility] = useState<AbilityKey>("forca");
  const [rollDC, setRollDC] = useState("12");
  const [rollProficient, setRollProficient] = useState(false);
  const [rollMode, setRollMode] = useState<"automatic" | "manual">("automatic");
  const [manualRoll, setManualRoll] = useState("10");
  const [rollAdvantage, setRollAdvantage] = useState<"normal" | "advantage" | "disadvantage">("normal");
  const [aiConfig, setAiConfig] = useState(loadAIConfig);
  const [aiApiKey, setAiApiKey] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiTesting, setAiTesting] = useState(false);
  const [aiVerified, setAiVerified] = useState(false);
  const [aiNotice, setAiNotice] = useState("");
  const [aiError, setAiError] = useState("");
  const [itemName, setItemName] = useState("");
  const [itemCategory, setItemCategory] = useState("Equipamento");
  const [itemQuantity, setItemQuantity] = useState("1");
  const [itemWeight, setItemWeight] = useState("0");
  const [itemDescription, setItemDescription] = useState("");
  const [itemArmorBase, setItemArmorBase] = useState("");
  const [itemDexCap, setItemDexCap] = useState("99");
  const [itemAcBonus, setItemAcBonus] = useState("0");
  const [worldSearch, setWorldSearch] = useState("");
  const [worldCategory, setWorldCategory] = useState<WorldCategory | "Todos">("Todos");
  const [xpReward, setXpReward] = useState("100");
  const [asiFirst, setAsiFirst] = useState<AbilityKey>("forca");
  const [asiSecond, setAsiSecond] = useState<AbilityKey>("destreza");
  const [spellTarget, setSpellTarget] = useState("");
  const [imageBusyIndex, setImageBusyIndex] = useState<number | null>(null);

  useEffect(() => { localStorage.setItem("aethoria-campaigns", JSON.stringify(campaigns)); }, [campaigns]);
  useEffect(() => { if (activeId) localStorage.setItem("aethoria-active", activeId); else localStorage.removeItem("aethoria-active"); }, [activeId]);
  useEffect(() => { localStorage.setItem("aethoria-ai-config", JSON.stringify(aiConfig)); }, [aiConfig]);
  useEffect(() => { setEditingCharacter(false); }, [activeId]);

  const active = useMemo(() => campaigns.find(c => c.id === activeId) ?? null, [campaigns, activeId]);
  const spent = pointsSpent(baseScores);
  const remaining = 27 - spent;
  const finalScores: AbilityScores = { ...applyOriginBonuses(baseScores, bonusPrimary, bonusSecondary) };
  ABILITIES.forEach(ability => { finalScores[ability.key] += active?.character?.asiBonuses?.[ability.key] ?? 0; });
  const selectedClass = classDetails(className);
  const selectedSpecies = speciesDetails(species);
  const selectedBackground = backgroundDetails(background);
  const inventoryItems = active?.inventory ?? [];
  const currency = active?.currency ?? { pc: 0, pp: 0, po: 0 };
  const totalWeight = inventoryItems.reduce((sum, item) => sum + item.quantity * item.weight, 0);
  const carryingCapacity = active?.character ? active.character.scores.forca * 15 * 0.45359237 : 0;
  const remainingCapacity = Math.max(0, carryingCapacity - totalWeight);
  const equippedArmor = inventoryItems.find(item => item.equipped && item.category === "Armadura" && typeof item.armorBase === "number");
  const equippedAcBonus = inventoryItems.filter(item => item.equipped).reduce((sum, item) => sum + (item.acBonus ?? 0), 0);
  const dexterityModifier = active?.character ? abilityModifier(active.character.scores.destreza) : 0;
  const armorDexterity = equippedArmor ? (equippedArmor.dexCap === 0 ? 0 : Math.min(dexterityModifier, equippedArmor.dexCap ?? 99)) : dexterityModifier;
  const effectiveArmorClass = active?.character ? (equippedArmor ? equippedArmor.armorBase! + armorDexterity : 10 + dexterityModifier) + equippedAcBonus : 0;

  function createCampaign() {
    const id = crypto.randomUUID();
    if (!aiVerified || !aiApiKey.trim()) { setAiError("Configure e teste a API antes de criar uma campanha."); return; }
    const campaign: Campaign = { id, name: newName.trim() || "Nova campanha", updatedAt: new Date().toISOString(), messages: [], character: null, inventory: [], currency: { pc: 0, pp: 0, po: 0 }, setupComplete: false };
    setCampaigns(current => [campaign, ...current]);
    setActiveId(id);
    setPanel("character");
    setShowNew(false);
  }

  async function sendMessage(overrideText?: string): Promise<boolean> {
    const outgoingText = (overrideText ?? draft).trim();
    if (!active || !outgoingText || aiBusy) return false;
    if (active.pendingCheck) { setAiError("Resolva o teste solicitado pelo Mestre antes de declarar outra ação."); return false; }
    if (!aiVerified || !aiApiKey.trim()) { setAiError("A API precisa estar conectada para iniciar ou continuar a jornada."); setPanel("settings"); return false; }
    if (!active.setupComplete) { setAiError("Conclua a criação do personagem e a preparação do inventário antes de conversar com o Mestre."); setPanel(active.character ? "inventory" : "character"); return false; }
    if (!active.character) {
      setAiError("Crie um personagem antes de iniciar a conversa com o Mestre.");
      setPanel("character");
      return false;
    }
    if (!aiApiKey.trim() || !aiConfig.model.trim()) {
      setAiError("Configure o provedor, o modelo e a chave de API em Ajustes.");
      setPanel("settings");
      return false;
    }

    const text = outgoingText;
    setAiBusy(true);
    setAiError("");
    setAiNotice("");
    try {
      const history = active.messages
        .filter(message => message.role === "master" || message.role === "player" || message.role === "roll")
        .slice(-40)
        .map(message => ({
          role: message.role === "master" ? "assistant" as const : "user" as const,
          content: message.role === "roll"
            ? "[RESULTADO OFICIAL DO MOTOR DE REGRAS — não altere este resultado; narre apenas suas consequências]: " + message.text
            : message.text
        }));
      const reply = await askAethoriaMaster({
        config: aiConfig,
        apiKey: aiApiKey,
        character: active.character,
        campaignName: active.name,
        messages: [...history, { role: "user", content: text }]
      });

      const responseParts = [reply.narration];
      if (reply.suggestedActions.length) {
        responseParts.push("Possibilidades (você pode agir de qualquer outra forma):\n" + reply.suggestedActions.map(action => "• " + action).join("\n"));
      }
      if (reply.check) {
        responseParts.push(`Teste sugerido pelo Mestre: ${abilityLabel(reply.check.ability)} (CD ${reply.check.dc}). ${reply.check.reason} Use o botão Teste para resolver a rolagem; o resultado será calculado pelo sistema.`);
      }
      const answer = responseParts.join("\n\n");
      if (reply.check) {
        setRollAbility(reply.check.ability);
        setRollDC(String(reply.check.dc));
        setRollProficient(false);
        setRollAdvantage("normal");
      }
      setCampaigns(current => current.map(c => c.id === active.id ? {
        ...c,
        updatedAt: new Date().toISOString(),
        pendingCheck: reply.check,
        messages: [...c.messages, { role: "player", text }, { role: "master", text: answer }]
      } : c));
      setDraft("");
      setAiVerified(true);
      return true;
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "Não foi possível contatar o Mestre. Verifique a conexão e as configurações.");
      return false;
    } finally {
      setAiBusy(false);
    }
  }

  async function illustrateScene(messageIndex: number, narration: string) {
    if (!active || !aiApiKey.trim() || imageBusyIndex !== null) return;
    if (aiConfig.provider !== "openai") { setAiError("A geração de imagens nesta versão usa a API de imagens da OpenAI. Selecione OpenAI em Ajustes para ilustrar cenas."); return; }
    setImageBusyIndex(messageIndex);
    setAiError("");
    try {
      const imageId = await createSceneIllustration(aiApiKey, narration);
      setCampaigns(current => current.map(c => c.id === active.id ? { ...c, messages: c.messages.map((message, index) => index === messageIndex ? { ...message, imageId } : message), updatedAt: new Date().toISOString() } : c));
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "Não foi possível gerar a ilustração.");
    } finally { setImageBusyIndex(null); }
  }

  async function illustrateCharacter() {
    if (!active?.character || !aiApiKey.trim() || imageBusyIndex !== null) return;
    if (aiConfig.provider !== "openai") { setAiError("A geração de retratos nesta versão usa a API de imagens da OpenAI. Selecione OpenAI em Ajustes."); return; }
    setImageBusyIndex(-1);
    setAiError("");
    try {
      const c = active.character;
      const imageId = await createSceneIllustration(aiApiKey, `Retrato de personagem para um RPG de fantasia sombria medieval: ${c.name}, ${c.species}, classe ${c.className}, antecedente ${c.background}. Figurino, armas e acessórios coerentes com a identidade e a classe; expressão natural; composição de retrato de corpo inteiro, arte conceitual cinematográfica original, sem texto ou moldura.`);
      setCampaigns(current => current.map(campaign => campaign.id === active.id ? { ...campaign, portraitId: imageId, updatedAt: new Date().toISOString() } : campaign));
    } catch (error) { setAiError(error instanceof Error ? error.message : "Não foi possível gerar o retrato."); }
    finally { setImageBusyIndex(null); }
  }

  async function testAIConnection() {
    setAiNotice("");
    setAiError("");
    if (!aiApiKey.trim() || !aiConfig.model.trim()) {
      setAiError("Informe o modelo e a chave de API antes de testar.");
      return;
    }
    setAiTesting(true);
    setAiVerified(false);
    try {
      await testAethoriaMasterConnection({ config: aiConfig, apiKey: aiApiKey });
      setAiVerified(true);
      setAiNotice("Conexão confirmada. O Mestre está pronto para narrar.");
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "O teste de conexão falhou.");
    } finally {
      setAiTesting(false);
    }
  }

  function changeAIProvider(provider: AIProvider) {
    setAiConfig({ provider, model: DEFAULT_MODELS[provider] });
    setAiVerified(false);
    setAiNotice("");
    setAiError("");
  }

  function deleteCampaign(id: string) {
    setCampaigns(current => current.filter(c => c.id !== id));
    if (activeId === id) setActiveId(null);
  }

  function changeScore(key: AbilityKey, amount: number) {
    setBaseScores(current => {
      const next = current[key] + amount;
      if (next < 8 || next > 15) return current;
      const candidate = { ...current, [key]: next };
      return pointsSpent(candidate) <= 27 ? candidate : current;
    });
  }

  function beginCharacterEdit() {
    if (active?.character) {
      const c = active.character;
      setCharacterName(c.name);
      setSpecies(c.species);
      setClassName(c.className);
      setBackground(c.background);
      setAlignment(c.alignment);
      setBaseScores({ ...c.baseScores });
      setBonusPrimary(c.bonusPrimary);
      setBonusSecondary(c.bonusSecondary);
    } else {
      setCharacterName("");
      setSpecies("Humano");
      setClassName("Guerreiro");
      setBackground("Artesão");
      setAlignment("Neutro");
      setBaseScores({ ...DEFAULT_SCORES });
      setBonusPrimary("forca");
      setBonusSecondary("constituicao");
    }
    setEditingCharacter(true);
  }

  function saveCharacter() {
    if (!active || !characterName.trim() || spent !== 27 || bonusPrimary === bonusSecondary) return;
    const character: Character = {
      id: active.character?.id ?? crypto.randomUUID(),
      name: characterName.trim(),
      species, className, background, alignment, level: active.character?.level ?? 1,
      xp: active.character?.xp ?? 0,
      maxHp: active.character?.maxHp ?? initialHitPoints({ className, scores: finalScores }),
      currentHp: active.character?.currentHp ?? initialHitPoints({ className, scores: finalScores }),
      hitDiceUsed: active.character?.hitDiceUsed ?? 0,
      asiBonuses: active.character?.asiBonuses,
      asiChoicesDue: active.character?.asiChoicesDue ?? 0,
      baseScores: { ...baseScores }, bonusPrimary, bonusSecondary,
      scores: finalScores,
      createdAt: active.character?.createdAt ?? new Date().toISOString()
    };
    setCampaigns(current => current.map(c => c.id === active.id ? { ...c, character, updatedAt: new Date().toISOString() } : c));
    setEditingCharacter(false);
    setPanel("inventory");
  }

  function awardExperience() {
    if (!active?.character) return;
    const amount = Number(xpReward);
    if (!Number.isInteger(amount) || amount < 1 || amount > 100000) { setAiError("Informe uma quantidade de XP entre 1 e 100.000."); return; }
    const updated = grantExperience(active.character, amount);
    setCampaigns(current => current.map(c => c.id === active.id ? { ...c, character: updated, updatedAt: new Date().toISOString() } : c));
    setAiError("");
  }

  function applyAbilityImprovement(mode: "one" | "two") {
    if (!active?.character || (active.character.asiChoicesDue ?? 0) < 1) return;
    const first = asiFirst;
    const second = asiSecond;
    const scores = { ...active.character.scores };
    const bonuses: AbilityScores = { forca:0,destreza:0,constituicao:0,inteligencia:0,sabedoria:0,carisma:0, ...(active.character.asiBonuses ?? {}) };
    if (mode === "one") {
      if (scores[first] > 18) { setAiError("O atributo escolhido precisa estar em 18 ou menos para receber +2."); return; }
      scores[first] += 2; bonuses[first] += 2;
    } else {
      if (first === second) { setAiError("Escolha dois atributos diferentes para receber +1 em cada."); return; }
      if (scores[first] >= 20 || scores[second] >= 20) { setAiError("Nenhum dos dois atributos pode ultrapassar 20."); return; }
      scores[first] += 1; scores[second] += 1; bonuses[first] += 1; bonuses[second] += 1;
    }
    const character = { ...active.character, scores, asiBonuses: bonuses, asiChoicesDue: Math.max(0,(active.character.asiChoicesDue ?? 0)-1) };
    setCampaigns(current => current.map(c => c.id === active.id ? { ...c, character, updatedAt: new Date().toISOString() } : c));
    setAiError("");
    setAiNotice("Melhoria de atributo aplicada. A ficha foi atualizada.");
  }

  function takeShortRest() {
    if (!active?.character || active.pendingCheck || aiBusy) return;
    const character = active.character;
    const result = applyShortRest(character);
    const warlock = character.className === "Bruxo";
    if (!result.usedDie && !warlock) { setAiError("Você não possui Dados de Vida disponíveis para gastar."); return; }
    setCampaigns(current => current.map(c => c.id === active.id ? { ...c, character: result.character, spellSlotsUsed: warlock ? {} : (c.spellSlotsUsed ?? {}), updatedAt: new Date().toISOString(), messages: [...c.messages, { role: "roll", text: result.usedDie ? `DESCANSO CURTO: gastou 1 Dado de Vida (d${hitDieSize(character.className)}), resultado ${result.dieRoll} + Constituição (${result.conModifier}) = ${result.healed} PV recuperados. PV: ${result.character.currentHp}/${result.character.maxHp}.` : "DESCANSO CURTO: espaços de magia de pacto do Bruxo recuperados." }] } : c));
    setAiError("");
    setAiNotice(result.usedDie ? `Descanso curto: recuperou ${result.healed} PV.` : "Espaços de magia de pacto recuperados.");
  }

  function takeLongRest() {
    if (!active?.character || active.pendingCheck || aiBusy) return;
    const result = applyLongRest(active.character);
    setCampaigns(current => current.map(c => c.id === active.id ? { ...c, character: result.character, spellSlotsUsed: {}, updatedAt: new Date().toISOString(), messages: [...c.messages, { role: "roll", text: `DESCANSO LONGO: PV restaurados para ${result.character.maxHp}. ${result.recoveredHitDice} Dado(s) de Vida recuperado(s). Espaços de magia restaurados.` }] } : c));
    setAiError("");
    setAiNotice(`Descanso longo concluído. ${result.recoveredHitDice} Dado(s) de Vida recuperado(s); PV e espaços de magia restaurados.`);
  }

  function useHealingPotion(itemId: string) {
    if (!active?.character || aiBusy || active.pendingCheck) return;
    const potion = (active.inventory ?? []).find(item => item.id === itemId && item.name.toLocaleLowerCase().includes("poção de cura") && item.quantity > 0);
    if (!potion) return;
    const roll = () => Math.floor(Math.random() * 4) + 1;
    const dice = [roll(), roll()];
    const healed = dice[0] + dice[1] + 2;
    const oldHp = active.character.currentHp ?? active.character.maxHp ?? initialHitPoints(active.character);
    const maxHp = active.character.maxHp ?? initialHitPoints(active.character);
    const newHp = Math.min(maxHp, oldHp + healed);
    const actual = newHp - oldHp;
    setCampaigns(current => current.map(c => c.id === active.id ? { ...c, character: { ...c.character!, currentHp: newHp }, inventory: (c.inventory ?? []).map(item => item.id === itemId ? { ...item, quantity: item.quantity - 1 } : item).filter(item => item.quantity > 0), updatedAt: new Date().toISOString(), messages: [...c.messages, { role: "roll", text: `POÇÃO DE CURA: 2d4 + 2 = ${dice[0]} + ${dice[1]} + 2 = ${healed}. Recuperação efetiva: ${actual} PV. PV atuais: ${newHp}/${maxHp}. Uma poção foi consumida.` }] } : c));
    setAiError("");
    setAiNotice(`Poção consumida: recuperou ${actual} PV (${dice[0]} + ${dice[1]} + 2).`);
  }

  function learnSpell(spellId: string) {
    if (!active?.character) return;
    const spell = SPELLS.find(entry => entry.id === spellId);
    if (!spell || !canLearnSpell(active.character.className, active.character.level, spell)) return;
    const known = active.spellbook ?? [];
    if (known.includes(spellId)) return;
    const casting = spellcastingAbility(active.character.className);
    const mod = casting ? Math.floor((active.character.scores[casting] - 10) / 2) : 0;
    const cantripLimits: Record<string, number> = { Bardo:2, Clérigo:3, Druida:2, Feiticeiro:4, Bruxo:2, Mago:3 };
    const spellLimits: Record<string, number> = { Bardo:4 + Math.max(0, active.character.level - 1), Feiticeiro:2 + Math.max(0, active.character.level - 1), Bruxo:2 + Math.max(0, active.character.level - 1), Mago:6 + Math.max(0, active.character.level - 1) * 2 };
    const sameType = known.map(id => SPELLS.find(entry => entry.id === id)).filter(entry => entry && entry.level === spell.level).length;
    const limit = spell.level === 0 ? (cantripLimits[active.character.className] ?? 0) : (spellLimits[active.character.className] ?? active.character.level + Math.max(0, mod));
    if (sameType >= limit) { setAiError(`Limite atual de ${spell.level === 0 ? "truques" : "magias"}: ${limit}.`); return; }
    setCampaigns(current => current.map(c => c.id === active.id ? { ...c, spellbook: [...(c.spellbook ?? []), spellId], updatedAt: new Date().toISOString() } : c));
    setAiError("");
  }

  async function castSpell(spellId: string) {
    if (!active?.character || aiBusy) return;
    const spell = SPELLS.find(entry => entry.id === spellId);
    if (!spell || !(active.spellbook ?? []).includes(spellId)) return;
    if (!spellcastingAbility(active.character.className)) return;
    const used = active.spellSlotsUsed ?? {};
    const slots = spellSlots(active.character.className, active.character.level, spell.level);
    if (spell.level > 0 && (used[String(spell.level)] ?? 0) >= slots) { setAiError("Não há espaços de magia disponíveis desse círculo. Descanse conforme as regras da campanha."); return; }
    const action = `Declaro a conjuração de ${spell.name}${spellTarget.trim() ? ` sobre ${spellTarget.trim()}` : ""}. Efeito descrito na ficha: ${spell.description}. Tempo: ${spell.castingTime}; alcance: ${spell.range}${spell.concentration ? "; exige concentração" : ""}. Narre a manifestação e solicite testes necessários, sem inventar resultados mecânicos.`;
    setSpellTarget("");
    setPanel("journey");
    const sent = await sendMessage(action);
    if (sent && spell.level > 0) setCampaigns(current => current.map(c => c.id === active.id ? { ...c, spellSlotsUsed: { ...(c.spellSlotsUsed ?? {}), [String(spell.level)]: (c.spellSlotsUsed?.[String(spell.level)] ?? 0) + 1 }, updatedAt: new Date().toISOString() } : c));
  }

  function addCatalogItem(template: Omit<InventoryItem, "id">) {
    if (!active?.character) return;
    const currentItems = active.inventory ?? [];
    const existing = currentItems.find(item => item.name === template.name && item.category === template.category && item.weight === template.weight && item.description === template.description);
    const addedWeight = template.quantity * template.weight;
    if (totalWeight + addedWeight > carryingCapacity) {
      setAiError(`Carga excedida. Capacidade: ${carryingCapacity.toFixed(2)} kg; disponível: ${remainingCapacity.toFixed(2)} kg.`);
      return;
    }
    const nextInventory = existing
      ? currentItems.map(item => item.id === existing.id ? { ...item, quantity: item.quantity + template.quantity } : item)
      : [...currentItems, { ...template, id: crypto.randomUUID(), equipped: false }];
    setCampaigns(current => current.map(c => c.id === active.id ? { ...c, inventory: nextInventory, updatedAt: new Date().toISOString() } : c));
    setAiError("");
  }

  function addInventoryItem() {
    if (!active || !itemName.trim()) return;
    const quantity = Number(itemQuantity);
    const weight = Number(itemWeight);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999 || !Number.isFinite(weight) || weight < 0 || weight > 999) return;
    if (!active.character) { setAiError("Crie o personagem antes de calcular a capacidade de carga."); return; }
    if (totalWeight + quantity * weight > carryingCapacity) {
      setAiError(`Carga excedida. Capacidade: ${carryingCapacity.toFixed(2)} kg; disponível: ${remainingCapacity.toFixed(2)} kg.`);
      return;
    }
    const existing = (active.inventory ?? []).find(item => item.name.toLocaleLowerCase() === itemName.trim().toLocaleLowerCase() && item.category === itemCategory && item.weight === weight);
    if (existing && existing.quantity + quantity > 999) { setAiError("O limite por pilha é 999 unidades."); return; }
    if (!existing && (active.inventory ?? []).length >= 40) { setAiError("O inventário atingiu o limite de 40 tipos de item. Remova ou agrupe algum item antes de adicionar outro."); return; }
    const item: InventoryItem = {
      id: crypto.randomUUID(),
      name: itemName.trim(),
      category: itemCategory,
      quantity,
      weight,
      description: itemDescription.trim(),
      equipped: false,
      ...(itemArmorBase.trim() && Number.isFinite(Number(itemArmorBase)) ? { armorBase: Number(itemArmorBase), dexCap: Number(itemDexCap) } : {}),
      ...(Number(itemAcBonus) !== 0 ? { acBonus: Number(itemAcBonus) } : {})
    };
    setCampaigns(current => current.map(c => c.id === active.id ? {
      ...c,
      inventory: existing ? (c.inventory ?? []).map(current => current.id === existing.id ? { ...current, quantity: current.quantity + quantity } : current) : [...(c.inventory ?? []), item],
      updatedAt: new Date().toISOString()
    } : c));
    setItemName("");
    setItemQuantity("1");
    setItemWeight("0");
    setItemDescription("");
    setItemArmorBase("");
    setItemDexCap("99");
    setItemAcBonus("0");
  }

  function updateItem(id: string, patch: Partial<InventoryItem>) {
    if (!active) return;
    const target = (active.inventory ?? []).find(item => item.id === id);
    if (!target) return;
    const nextQuantity = patch.quantity ?? target.quantity;
    if (!Number.isInteger(nextQuantity) || nextQuantity < 1 || nextQuantity > 999) return;
    const nextWeight = totalWeight + (nextQuantity - target.quantity) * target.weight;
    if (nextWeight > carryingCapacity) { setAiError(`Carga excedida. Capacidade: ${carryingCapacity.toFixed(2)} kg; disponível: ${remainingCapacity.toFixed(2)} kg.`); return; }
    setAiError("");
    setCampaigns(current => current.map(c => c.id === active.id ? {
      ...c,
      inventory: (c.inventory ?? []).map(item => item.id === id ? { ...item, ...patch } : item),
      updatedAt: new Date().toISOString()
    } : c));
  }

  function removeItem(id: string) {
    if (!active) return;
    setCampaigns(current => current.map(c => c.id === active.id ? {
      ...c,
      inventory: (c.inventory ?? []).filter(item => item.id !== id),
      updatedAt: new Date().toISOString()
    } : c));
  }

  function finishPreparation() {
    if (!active?.character) { setPanel("character"); return; }
    if (!(active.inventory ?? []).length) { setPanel("inventory"); setAiError("Adicione ao menos um item ao inventário antes de iniciar a jornada."); return; }
    if (!aiVerified || !aiApiKey.trim()) { setPanel("settings"); setAiError("Reconecte e teste a API antes de iniciar a jornada."); return; }
    setCampaigns(current => current.map(c => c.id === active.id ? { ...c, setupComplete: true, updatedAt: new Date().toISOString(), messages: c.messages.length ? c.messages : [{ role: "master", text: `A chuva cai sobre as estradas de Eldrath. Ao longe, as luzes de uma pequena hospedaria anunciam abrigo para a noite. ${c.character?.name ? `${c.character.name}, sua história em Aethoria começa agora.` : "A jornada começa com uma escolha."}` }] } : c));
    setPanel("journey");
    setAiError("");
  }

  function updateCurrency(coin: keyof Currency, value: string) {
    if (!active) return;
    const amount = Number(value);
    if (!Number.isInteger(amount) || amount < 0 || amount > 999999) return;
    setCampaigns(current => current.map(c => c.id === active.id ? {
      ...c,
      currency: { ...(c.currency ?? { pc: 0, pp: 0, po: 0 }), [coin]: amount },
      updatedAt: new Date().toISOString()
    } : c));
  }

  async function performRoll() {
    if (!active?.character || !active.pendingCheck || aiBusy) return;
    const requestedCheck = active.pendingCheck;
    const dc = requestedCheck.dc;
    const manualValue = Number(manualRoll);
    if (!Number.isInteger(dc) || dc < 1 || dc > 30) return;
    if (rollMode === "manual" && (!Number.isInteger(manualValue) || manualValue < 1 || manualValue > 20)) return;
    const ability = requestedCheck.ability;
    const modifier = abilityModifier(active.character.scores[ability]);
    const result = resolveCheck({
      mode: rollMode,
      manualValue,
      advantage: rollAdvantage,
      abilityModifier: modifier,
      proficiencyBonus: rollProficient ? 2 : 0,
      dc
    });
    const dice = result.dice.length === 2 ? `[${result.dice.join(", ")}] → ${result.selected}` : `[${result.selected}]`;
    const outcome = result.success ? "SUCESSO" : "FALHA";
    const message = `RESULTADO OFICIAL DO TESTE SOLICITADO PELO MESTRE: ${abilityLabel(ability)} contra CD ${dc}: d20 ${dice} + modificador ${signed(result.abilityModifier)} + proficiência ${signed(result.proficiencyBonus)} = ${result.total}. ${outcome}. O teste foi resolvido uma única vez; não solicite nova rolagem para a mesma ação.`;
    setCampaigns(current => current.map(c => c.id === active.id ? {
      ...c,
      updatedAt: new Date().toISOString(),
      pendingCheck: null,
      messages: [...c.messages, { role: "roll", text: message }]
    } : c));
    setShowRoll(false);
    setAiBusy(true);
    setAiError("");
    try {
      const history = [...active.messages, { role: "roll" as const, text: message }]
        .slice(-20)
        .map(entry => ({
          role: entry.role === "master" ? "assistant" as const : "user" as const,
          content: entry.role === "roll"
            ? "[RESULTADO OFICIAL DO MOTOR DE REGRAS — narre agora o sucesso ou fracasso e suas consequências; não peça outra rolagem para esta mesma ação]: " + entry.text
            : entry.text
        }));
      const reply = await askAethoriaMaster({ config: aiConfig, apiKey: aiApiKey, character: active.character, campaignName: active.name, messages: history });
      const responseParts = [reply.narration];
      if (reply.suggestedActions.length) responseParts.push("Possibilidades (você pode agir de qualquer outra forma):\\n" + reply.suggestedActions.map(action => "• " + action).join("\\n"));
      if (reply.check) responseParts.push(`Novo teste solicitado: ${abilityLabel(reply.check.ability)} (CD ${reply.check.dc}). ${reply.check.reason} Use o botão Teste para resolver.`);
      setCampaigns(current => current.map(c => c.id === active.id ? { ...c, updatedAt: new Date().toISOString(), pendingCheck: reply.check, messages: [...c.messages, { role: "master", text: responseParts.join("\\n\\n") }] } : c));
    } catch (error) {
      setAiError(error instanceof Error ? `O resultado foi salvo, mas o Mestre não conseguiu narrar a consequência: ${error.message}` : "O resultado foi salvo, mas não foi possível obter a reação do Mestre.");
    } finally {
      setAiBusy(false);
    }
  }

  const nav = [
    { id: "journey" as const, label: "Jornada", icon: MessageCircle },
    { id: "character" as const, label: "Personagem", icon: UserRound },
    { id: "inventory" as const, label: "Inventário", icon: Backpack },
    { id: "spells" as const, label: "Magias", icon: Sparkles },
    { id: "world" as const, label: "Mundo", icon: Map },
    { id: "settings" as const, label: "Ajustes", icon: Settings }
  ];

  return <main className="app-shell">
    <aside className={mobileMenu ? "sidebar open" : "sidebar"}>
      <div className="brand"><div className="brand-mark">A</div><div><strong>AETHORIA</strong><small>RPG SOLO</small></div><button className="icon-btn close-menu" onClick={() => setMobileMenu(false)}><X size={18}/></button></div>
      <button className="new-campaign" onClick={() => setShowNew(true)} disabled={!aiVerified}><Plus size={17}/> Nova campanha</button>
      <div className="side-label">CAMPANHAS</div>
      <div className="campaign-list">
        {campaigns.length === 0 && <p className="muted empty-small">Suas jornadas aparecerão aqui.</p>}
        {campaigns.map(c => <div className={c.id === activeId ? "campaign active" : "campaign"} key={c.id}><button onClick={() => { setActiveId(c.id); setPanel("journey"); setMobileMenu(false); }}><BookOpen size={15}/><span>{c.name}</span></button><button className="delete-btn" title="Excluir campanha" onClick={() => deleteCampaign(c.id)}><X size={14}/></button></div>)}
      </div>
      <div className="sidebar-bottom"><Shield size={15}/><span>Era das Fronteiras · 8.417</span></div>
    </aside>

    <section className="main-area">
      <header className="topbar"><button className="icon-btn menu-btn" onClick={() => setMobileMenu(true)}><BookOpen size={19}/></button><div className="top-title">{active ? active.name : "Suas campanhas"}</div><span className={aiVerified ? "online-dot connected" : "online-dot"}/><span className="top-status">{aiBusy ? "Mestre pensando…" : aiVerified ? "Mestre conectado" : "Mestre não conectado"}</span></header>
      {!active ? <div className="welcome">
        <div className="hero-symbol"><Sparkles size={30}/></div>
        <p className="eyebrow">UM MUNDO À SUA ESPERA</p><h1>Suas histórias<br/><em>começam aqui.</em></h1>
        <p className="welcome-copy">Crie uma campanha em Aethoria e descubra um mundo que reage às suas escolhas.</p>
        {!aiVerified ? <section className="preflight-card"><p className="eyebrow">ETAPA 1 · CONEXÃO OBRIGATÓRIA</p><h2>Conecte seu Mestre de IA</h2><p>Antes de criar a campanha, escolha o provedor, informe o modelo e valide a chave. A chave fica somente na memória desta sessão.</p><label className="field">Provedor<select value={aiConfig.provider} onChange={e => changeAIProvider(e.target.value as AIProvider)}><option value="openrouter">OpenRouter</option><option value="openai">OpenAI</option><option value="gemini">Google Gemini</option></select></label><label className="field">Modelo<input value={aiConfig.model} onChange={e => { setAiConfig(current => ({...current,model:e.target.value})); setAiVerified(false); setAiNotice(""); }} autoCapitalize="none" autoCorrect="off"/></label><label className="field">Chave de API<input type="password" value={aiApiKey} onChange={e => {setAiApiKey(e.target.value);setAiVerified(false);setAiNotice("");}} placeholder="Cole sua chave de API" autoComplete="off" autoCapitalize="none" autoCorrect="off"/></label><button className="primary-btn full" onClick={() => void testAIConnection()} disabled={aiTesting || !aiApiKey.trim() || !aiConfig.model.trim()}>{aiTesting ? "Testando conexão…" : "Testar e validar conexão"}</button>{aiNotice && <p className="settings-success">{aiNotice}</p>}{aiError && <p className="settings-error">{aiError}</p>}<small>Sem uma conexão validada, não será possível criar uma campanha nem iniciar o chat.</small></section> : <button className="primary-btn" onClick={() => setShowNew(true)}><Plus size={18}/> Criar campanha</button>}
        <div className="welcome-foot">AETHORIA · ANO 8.417 · ERA DAS FRONTEIRAS</div>
      </div> : <>
        <nav className="tabbar">{nav.map(item => <button key={item.id} className={panel === item.id ? "tab active" : "tab"} onClick={() => setPanel(item.id)}><item.icon size={16}/><span>{item.label}</span></button>)}</nav>
        {panel === "journey" && <div className="journey">{!aiVerified || !active.setupComplete ? <div className="setup-gate"><p className="eyebrow">PREPARAÇÃO DA CAMPANHA</p><h2>Antes da primeira cena</h2><p>O Aethoria libera o Mestre somente depois que a conexão de IA estiver validada, o protagonista criado e os equipamentos revisados.</p><div className="setup-steps"><div className={!aiVerified ? "setup-step pending" : "setup-step done"}><strong>1. Conexão com a IA</strong><span>{aiVerified ? "Conexão validada nesta sessão" : "Configure e teste a chave de API"}</span><button className="secondary-btn" onClick={() => setPanel("settings")}>Configurar API</button></div><div className={active.character ? "setup-step done" : "setup-step pending"}><strong>2. Criar personagem</strong><span>{active.character ? `${active.character.name} · ${active.character.className}` : "Defina espécie, classe e atributos"}</span><button className="secondary-btn" onClick={() => { beginCharacterEdit(); setPanel("character"); }}> {active.character ? "Revisar personagem" : "Criar personagem"}</button></div><div className={(active.inventory ?? []).length ? "setup-step done" : "setup-step pending"}><strong>3. Preparar inventário</strong><span>{(active.inventory ?? []).length ? `${(active.inventory ?? []).length} tipo(s) de item cadastrado(s)` : "Escolha armas, armaduras e suprimentos"}</span><button className="secondary-btn" onClick={() => setPanel("inventory")}>Organizar itens</button></div></div><button className="primary-btn" onClick={finishPreparation} disabled={!aiVerified || !active.character}>Concluir preparação e iniciar jornada <Sparkles size={16}/></button><small className="setup-note">Você pode voltar e alterar ficha e inventário depois. A IA não poderá editar esses dados sem sua confirmação.</small></div> : <><div className="story-heading"><div><p className="eyebrow">CAPÍTULO I · O COMEÇO</p><h2>{active.name}</h2></div><span className="chapter-tag">AETHORIA</span></div>
          <div className="messages">{active.messages.map((m, i) => <article key={i} className={m.role === "master" ? "message master" : m.role === "roll" ? "message roll" : "message player"}><span className="message-label">{m.role === "master" ? "MESTRE" : m.role === "roll" ? "SISTEMA DE REGRAS" : "VOCÊ"}</span><p>{m.text}</p>{m.imageId && <StoredSceneImage imageId={m.imageId} />}{m.role === "master" && <button className="illustrate-btn" onClick={() => void illustrateScene(i,m.text)} disabled={imageBusyIndex !== null || !!m.imageId}>{imageBusyIndex === i ? "Gerando ilustração…" : m.imageId ? "Cena ilustrada" : "Ilustrar cena"}</button>}</article>)}</div>
          <div className="composer"><textarea value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void sendMessage(); } }} placeholder="Descreva o que seu personagem faz..." rows={2} disabled={aiBusy || !!active.pendingCheck}/><div className="composer-actions"><button className="roll-open-btn" onClick={() => { if (active.pendingCheck) { setRollAbility(active.pendingCheck.ability); setRollDC(String(active.pendingCheck.dc)); setShowRoll(true); } }} disabled={!active.character || !active.pendingCheck || aiBusy} title={active.pendingCheck ? "Resolver o teste solicitado pelo Mestre" : "Aguarde o Mestre solicitar um teste"}><Dices size={17}/><span>{active.pendingCheck ? "Resolver teste" : "Sem teste pendente"}</span></button><button className="send-btn" onClick={() => void sendMessage()} disabled={!draft.trim() || aiBusy || !!active.pendingCheck}>{aiBusy ? <span className="send-spinner"/> : <Send size={18}/>}</button></div></div>
          {aiError && <p className="composer-error">{aiError}</p>}
          <p className="composer-hint">{aiBusy ? "O Mestre está consultando a Trama…" : "Enter para enviar · Shift + Enter para nova linha · Narração exige conexão com a internet"}</p>
        </>}</div>}

        {panel === "character" && <div className="character-page">
          {aiError && <p className="composer-error">{aiError}</p>}
          {!editingCharacter && active.character ? <div className="character-sheet">
            <div className="character-title-row"><div><p className="eyebrow">FICHA DE AVENTUREIRO · NÍVEL {active.character.level}</p><h2>{active.character.name}</h2><p className="character-subtitle">{active.character.species} · {active.character.className} · {active.character.background}</p></div><div className="character-actions"><button className="secondary-btn" onClick={() => void illustrateCharacter()} disabled={imageBusyIndex !== null || !aiApiKey.trim()}>{imageBusyIndex === -1 ? "Gerando retrato…" : active.portraitId ? "Refazer retrato" : "Gerar retrato"}</button><button className="secondary-btn" onClick={beginCharacterEdit}><Pencil size={15}/> Editar</button></div></div>
            {active.portraitId && <StoredSceneImage imageId={active.portraitId}/>}
            <div className="identity-grid">
              <div><span>ESPÉCIE</span><strong>{active.character.species}</strong></div>
              <div><span>CLASSE</span><strong>{active.character.className}</strong></div>
              <div><span>ANTECEDENTE</span><strong>{active.character.background}</strong></div>
              <div><span>ALINHAMENTO</span><strong>{active.character.alignment}</strong></div>
            </div>
            <div className="section-heading"><h3>Atributos</h3><span>MODIFICADORES INCLUÍDOS</span></div>
            <div className="ability-sheet">{ABILITIES.map(a => <div className="ability-sheet-card" key={a.key}><span>{a.short}</span><strong>{active.character!.scores[a.key]}</strong><small>{signed(abilityModifier(active.character!.scores[a.key]))}</small></div>)}</div>
            <div className="derived-grid">
              <div><Heart size={17}/><span>Pontos de vida</span><strong>{active.character.currentHp ?? initialHitPoints(active.character)} / {active.character.maxHp ?? initialHitPoints(active.character)}</strong><small>PV atuais / máximos</small></div>
              <div><Shield size={17}/><span>Classe de Armadura</span><strong>{effectiveArmorClass}</strong><small>{equippedArmor ? `Armadura: ${equippedArmor.name}` : "Defesa sem armadura"}{equippedAcBonus ? ` · bônus ${signed(equippedAcBonus)}` : ""}</small></div>
              <div><Sparkles size={17}/><span>Iniciativa</span><strong>{signed(abilityModifier(active.character.scores.destreza))}</strong><small>Modificador de Destreza</small></div>
              <div><Backpack size={17}/><span>Deslocamento</span><strong>{speciesDetails(active.character.species).speed} pés</strong><small>Por rodada de movimento</small></div>
            </div>
            <section className="rest-card"><div className="section-heading"><h3>Descanso e recuperação</h3><span>REGRAS D&D 5e</span></div><p>Dados de Vida disponíveis: {Math.max(0, active.character.level - (active.character.hitDiceUsed ?? 0))} / {active.character.level} · d{hitDieSize(active.character.className)}</p><div className="rest-actions"><button className="secondary-btn" onClick={takeShortRest} disabled={aiBusy || !!active.pendingCheck || (active.character.hitDiceUsed ?? 0) >= active.character.level && active.character.className !== "Bruxo"}>Descanso curto · gastar 1 Dado de Vida</button><button className="secondary-btn" onClick={takeLongRest} disabled={aiBusy || !!active.pendingCheck}>Descanso longo · recuperar recursos</button></div><small>Descanso curto: gasta um Dado de Vida e recupera PV. Descanso longo: restaura PV, espaços de magia e recupera metade dos Dados de Vida gastos (mínimo 1 quando aplicável).</small></section>
            <section className="progress-card"><div className="section-heading"><h3>Progressão</h3><span>XP E NÍVEL</span></div><div className="progress-meta"><strong>Nível {active.character.level}</strong><span>{(active.character.xp ?? 0).toLocaleString("pt-BR")} XP</span></div><div className="xp-track"><span style={{width: `${xpProgress(active.character.xp ?? 0).percent}%`}}/></div><small>{xpProgress(active.character.xp ?? 0).remaining ? `${xpProgress(active.character.xp ?? 0).remaining.toLocaleString("pt-BR")} XP para o próximo nível` : "Nível máximo alcançado"}</small><div className="xp-award"><label className="field">Adicionar XP de recompensa<input type="number" min="1" max="100000" value={xpReward} onChange={e => setXpReward(e.target.value)}/></label><button className="secondary-btn" onClick={awardExperience}>Registrar XP</button></div><small>Registre XP após uma recompensa legítima. Ao subir de nível, os PV máximos aumentam pela média fixa do dado de vida + Constituição. Bônus de proficiência: +{proficiencyBonus(active.character.level)}.</small>{(active.character.asiChoicesDue ?? 0) > 0 && <div className="asi-panel"><strong>Melhoria de atributo disponível</strong><small>Você alcançou um nível que concede uma melhoria. Escolha +2 em um atributo ou +1 em dois atributos diferentes. O limite é 20.</small><div className="asi-selects"><label className="field">Primeiro atributo<select value={asiFirst} onChange={e => setAsiFirst(e.target.value as AbilityKey)}>{ABILITIES.map(item => <option key={item.key} value={item.key}>{item.label} ({active.character!.scores[item.key]})</option>)}</select></label><label className="field">Segundo atributo<select value={asiSecond} onChange={e => setAsiSecond(e.target.value as AbilityKey)}>{ABILITIES.map(item => <option key={item.key} value={item.key}>{item.label} ({active.character!.scores[item.key]})</option>)}</select></label></div><div className="asi-buttons"><button className="secondary-btn" onClick={() => applyAbilityImprovement("one")}>Aplicar +2 no primeiro</button><button className="secondary-btn" onClick={() => applyAbilityImprovement("two")}>Aplicar +1 em cada</button></div><small>Melhorias pendentes: {active.character.asiChoicesDue}</small></div>}</section>
            <section className="rest-card"><div className="section-heading"><h3>Consumíveis rápidos</h3><span>USO MECÂNICO</span></div>{(active.inventory ?? []).filter(item => item.category === "Consumível" && item.quantity > 0).length ? (active.inventory ?? []).filter(item => item.category === "Consumível" && item.quantity > 0).map(item => <div className="consumable-row" key={item.id}><div><strong>{item.name}</strong><small>Quantidade: {item.quantity} · {item.description}</small></div>{item.name.toLocaleLowerCase().includes("poção de cura") && <button className="secondary-btn" onClick={() => useHealingPotion(item.id)} disabled={aiBusy || !!active.pendingCheck || (active.character?.currentHp ?? active.character?.maxHp ?? 1) >= (active.character?.maxHp ?? 1)}>Beber poção</button>}</div>) : <p>Nenhum consumível disponível.</p>}</section>
            <div className="detail-columns">
              <div className="detail-card"><h3>Proficiências de resistência</h3><p>{classDetails(active.character.className).saves.join(" e ")}</p><small>Bônus de proficiência: +2</small></div>
              <div className="detail-card"><h3>Perícias do antecedente</h3><p>{backgroundDetails(active.character.background).skills.join(" e ")}</p><small>Outras escolhas de classe serão adicionadas em uma próxima etapa.</small></div>
            </div>
            <div className="detail-card species-trait"><h3>Traços de espécie</h3><p>{speciesDetails(active.character.species).traits}</p><small>Resumo inicial. Traços completos e escolhas específicas serão expandidos.</small></div>
          </div> : <div className="character-builder">
            <div className="builder-heading"><div><p className="eyebrow">CRIAÇÃO DE PERSONAGEM · D&D 5e</p><h2>{active.character ? "Editar personagem" : "Quem começa esta jornada?"}</h2><p>Monte sua ficha inicial. Os dados ficam vinculados somente a esta campanha.</p></div><span className="level-pill">NÍVEL 1</span></div>
            <div className="builder-section"><h3>Identidade</h3><div className="form-grid">
              <label className="field wide">Nome do personagem<input value={characterName} onChange={e => setCharacterName(e.target.value)} placeholder="Como será chamado?" maxLength={36}/></label>
              <label className="field">Espécie<select value={species} onChange={e => setSpecies(e.target.value)}>{SPECIES.map(s => <option key={s.name} value={s.name}>{s.name}</option>)}</select></label>
              <label className="field">Classe<select value={className} onChange={e => setClassName(e.target.value)}>{CLASSES.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}</select></label>
              <label className="field">Antecedente<select value={background} onChange={e => setBackground(e.target.value)}>{BACKGROUNDS.map(b => <option key={b.name} value={b.name}>{b.name}</option>)}</select></label>
              <label className="field">Alinhamento (opcional)<select value={alignment} onChange={e => setAlignment(e.target.value)}>{["Neutro","Leal e bom","Neutro e bom","Caótico e bom","Leal e neutro","Neutro e verdadeiro","Caótico e neutro","Leal e mau","Neutro e mau","Caótico e mau"].map(a => <option key={a}>{a}</option>)}</select></label>
            </div>
            <div className="choice-note"><strong>{selectedClass.name} · d{selectedClass.hitDie}</strong><span>{selectedClass.role}</span><small>Salvaguardas: {selectedClass.saves.join(" e ")}</small></div>
            <div className="choice-note"><strong>{selectedSpecies.name} · deslocamento {selectedSpecies.speed} m</strong><span>{selectedSpecies.traits}</span></div>
            </div>

            <div className="builder-section">
              <div className="section-heading"><div><h3>Atributos</h3><p>Distribua os 27 pontos do sistema Point Buy.</p></div><button className="text-btn" onClick={() => setBaseScores({ ...DEFAULT_SCORES })}><RotateCcw size={14}/> Reiniciar</button></div>
              <div className="points-meter"><div><strong>{remaining}</strong><span> pontos restantes</span></div><span>{spent}/27 utilizados</span></div>
              <div className="pointbuy-list">{ABILITIES.map(a => <div className="pointbuy-row" key={a.key}><div className="pointbuy-name"><strong>{a.label}</strong><small>{a.short}</small></div><button aria-label={`Diminuir ${a.label}`} className="score-control" onClick={() => changeScore(a.key, -1)} disabled={baseScores[a.key] <= 8}><Minus size={15}/></button><div className="score-value"><strong>{baseScores[a.key]}</strong><small>{abilityCost(baseScores[a.key])} pts</small></div><button aria-label={`Aumentar ${a.label}`} className="score-control" onClick={() => changeScore(a.key, 1)} disabled={baseScores[a.key] >= 15 || remaining < (abilityCost(baseScores[a.key] + 1) - abilityCost(baseScores[a.key]))}><Plus size={15}/></button><span className="score-final">Final: <b>{finalScores[a.key]}</b></span></div>)}</div>
            </div>

            <div className="builder-section">
              <div className="section-heading"><div><h3>Benefícios do antecedente</h3><p>Distribua os aumentos flexíveis de atributo: +2 e +1.</p></div></div>
              <div className="form-grid bonus-grid">
                <label className="field">Aumento de +2<select value={bonusPrimary} onChange={e => { const next = e.target.value as AbilityKey; setBonusPrimary(next); if (bonusSecondary === next) setBonusSecondary(ABILITIES.find(a => a.key !== next)!.key); }}>{ABILITIES.map(a => <option value={a.key} key={a.key}>{a.label}</option>)}</select></label>
                <label className="field">Aumento de +1<select value={bonusSecondary} onChange={e => setBonusSecondary(e.target.value as AbilityKey)}>{ABILITIES.filter(a => a.key !== bonusPrimary).map(a => <option value={a.key} key={a.key}>{a.label}</option>)}</select></label>
              </div>
              <p className="builder-footnote">Regra híbrida inicial: Point Buy de 27 pontos, espécie com traços próprios e aumentos de atributo de origem no formato +2/+1. O restante da ficha será ampliado por etapas.</p>
            </div>
            <div className="builder-actions"><button className="secondary-btn" onClick={() => setEditingCharacter(false)}>Cancelar</button><button className="primary-btn" onClick={saveCharacter} disabled={!characterName.trim() || spent !== 27 || bonusPrimary === bonusSecondary}><Save size={16}/> Salvar personagem</button></div>
            {spent !== 27 && <p className="validation-note">Para salvar, distribua exatamente 27 pontos. {remaining > 0 ? `Ainda restam ${remaining}.` : `Você ultrapassou o limite.`}</p>}
          </div>}
          </div>}

        {panel === "inventory" && (!active ? <div className="placeholder-panel"><Backpack size={30}/><h2>Inventário</h2><p>Crie ou selecione uma campanha para organizar seus itens.</p></div> : <div className="inventory-page">
          <div className="inventory-heading"><div><p className="eyebrow">RECURSOS DA JORNADA</p><h2>Inventário</h2><p>Itens e moedas ficam salvos separadamente em cada campanha.</p><small>Capacidade baseada na Força: {active.character ? `${carryingCapacity.toFixed(2)} kg` : "crie um personagem"} · disponível: {remainingCapacity.toFixed(2)} kg</small></div><div className="inventory-weight"><Backpack size={18}/><strong>{totalWeight.toFixed(2)} / {carryingCapacity.toFixed(2)} kg</strong><small>carga · capacidade máxima</small></div></div>
          <section className="inventory-wallet">
            <div className="inventory-section-title"><h3>Moedas</h3><small>1 PO = 10 PP = 100 PC</small></div>
            <div className="currency-grid">
              <label className="field">Ouro (PO)<input type="number" min="0" max="999999" value={currency.po} onChange={e => updateCurrency("po", e.target.value)}/></label>
              <label className="field">Prata (PP)<input type="number" min="0" max="999999" value={currency.pp} onChange={e => updateCurrency("pp", e.target.value)}/></label>
              <label className="field">Cobre (PC)<input type="number" min="0" max="999999" value={currency.pc} onChange={e => updateCurrency("pc", e.target.value)}/></label>
            </div>
          </section>
          <section className="inventory-add">
            <div className="inventory-section-title"><h3>Adicionar item</h3><small>Armas, armaduras, consumíveis ou objetos</small></div>
<div className="catalog-section"><div className="inventory-section-title"><h3>Catálogo de equipamentos</h3><small>Itens com dados de jogo prontos para adicionar</small></div><div className="catalog-grid">{ITEM_CATALOG.map((entry, index) => <article className="catalog-item" key={entry.name}><div><strong>{entry.name}</strong><small>{entry.category} · {entry.weight} kg{entry.damage ? ` · ${entry.damage}` : ""}{entry.armorBase ? ` · CA ${entry.armorBase}` : ""}{entry.acBonus ? ` · +${entry.acBonus} CA` : ""}</small><p>{entry.description}</p></div><button className="secondary-btn" onClick={() => addCatalogItem(entry)} disabled={!active.character || totalWeight + entry.weight > carryingCapacity}>Adicionar</button></article>)}</div></div>            <div className="inventory-form-grid">
              <label className="field item-name-field">Nome do item<input value={itemName} onChange={e => setItemName(e.target.value)} maxLength={64} placeholder="Ex.: Espada curta"/></label>
              <label className="field">Categoria<select value={itemCategory} onChange={e => setItemCategory(e.target.value)}><option>Equipamento</option><option>Arma</option><option>Armadura</option><option>Consumível</option><option>Ferramenta</option><option>Material</option><option>Missão</option><option>Outro</option></select></label>
              <label className="field">Quantidade<input type="number" min="1" max="999" value={itemQuantity} onChange={e => setItemQuantity(e.target.value)}/></label>
              <label className="field">Peso por unidade (kg)<input type="number" min="0" max="999" step="0.05" value={itemWeight} onChange={e => setItemWeight(e.target.value)}/></label>
              <label className="field">CA da armadura (opcional)<input type="number" min="1" max="25" value={itemArmorBase} onChange={e => setItemArmorBase(e.target.value)} placeholder="Ex.: 14"/></label>
              <label className="field">Limite de Destreza<select value={itemDexCap} onChange={e => setItemDexCap(e.target.value)}><option value="99">Sem limite</option><option value="2">Máximo +2</option><option value="0">Sem modificador</option></select></label>
              <label className="field">Bônus de CA<input type="number" min="0" max="10" value={itemAcBonus} onChange={e => setItemAcBonus(e.target.value)}/></label>
              <label className="field item-description-field">Descrição (opcional)<input value={itemDescription} onChange={e => setItemDescription(e.target.value)} maxLength={180} placeholder="Detalhes, origem ou observações"/></label>
            </div>
            <button className="primary-btn inventory-add-btn" onClick={addInventoryItem} disabled={!active.character || !itemName.trim() || !Number.isInteger(Number(itemQuantity)) || Number(itemQuantity)<1 || Number(itemQuantity)>999 || !Number.isFinite(Number(itemWeight)) || Number(itemWeight)<0 || Number(itemWeight)>999 || totalWeight + Number(itemQuantity) * Number(itemWeight) > carryingCapacity}><Plus size={16}/> Adicionar ao inventário</button>
          </section>
          <section className="inventory-list-section">
            <div className="inventory-section-title"><h3>Itens carregados</h3><small>{inventoryItems.length} {inventoryItems.length === 1 ? "tipo de item" : "tipos de item"}</small></div>
            {inventoryItems.length === 0 ? <div className="inventory-empty"><Backpack size={25}/><p>Seu inventário está vazio.</p><small>Adicione o primeiro item acima.</small></div> : <div className="inventory-list">
              {inventoryItems.map(item => <article className="inventory-item" key={item.id}>
                <div className="inventory-item-main"><div className="inventory-item-title"><strong>{item.name}</strong>{item.equipped && <span className="equipped-tag">Equipado</span>}</div><small>{item.category} · {(item.weight * item.quantity).toFixed(2)} kg{typeof item.armorBase === "number" ? ` · CA ${item.armorBase}` : ""}{item.acBonus ? ` · bônus CA +${item.acBonus}` : ""}{item.damage ? ` · dano ${item.damage}` : ""}</small>{(item.properties || item.weaponAbility) && <small className="item-rules">{[item.weaponAbility ? `Atributo: ${item.weaponAbility}` : "", item.properties ?? ""].filter(Boolean).join(" · ")}</small>}{item.description && <p>{item.description}</p>}</div>
                <div className="inventory-item-controls">
                  <button className="quantity-btn" onClick={() => updateItem(item.id, { quantity: Math.max(1, item.quantity - 1) })} disabled={item.quantity <= 1} aria-label="Diminuir quantidade"><Minus size={14}/></button>
                  <span>{item.quantity}</span>
                  <button className="quantity-btn" onClick={() => updateItem(item.id, { quantity: Math.min(999, item.quantity + 1) })} disabled={item.quantity >= 999 || totalWeight + item.weight > carryingCapacity} aria-label="Aumentar quantidade"><Plus size={14}/></button>
                  <button className={item.equipped ? "equip-btn active" : "equip-btn"} onClick={() => updateItem(item.id, { equipped: !item.equipped })}>{item.equipped ? "Desequipar" : "Equipar"}</button>
                  <button className="remove-item-btn" onClick={() => removeItem(item.id)} aria-label="Remover item"><X size={15}/></button>
                </div>
              </article>)}
            </div>}
          </section>
          <div className="inventory-finish"><div><strong>Preparação dos itens</strong><small>Revise armas, armaduras, escudo, suprimentos e moedas. Você poderá alterar tudo durante a campanha.</small></div><button className="primary-btn" onClick={finishPreparation} disabled={!active.character || !aiVerified || !(active.inventory ?? []).length}>Concluir e liberar o Mestre <Sparkles size={16}/></button></div><p className="inventory-footnote">Itens equipados com parâmetros defensivos atualizam a Classe de Armadura da ficha. Para armaduras, informe a CA-base e o limite de Destreza; para escudos ou outros bônus, use Bônus de CA. O Mestre ainda não altera o inventário automaticamente.</p>
        </div>) }
        {panel === "spells" && <div className="spells-page">{!active.character ? <div className="placeholder-panel"><Sparkles size={30}/><h2>Grimório</h2><p>Crie um personagem para consultar e preparar magias.</p></div> : <><div className="world-heading"><div><p className="eyebrow">A TRAMA · CONJURAÇÃO</p><h2>Grimório e magias</h2><p>Aprenda apenas magias compatíveis com sua classe e nível. Truques não consomem espaços; magias de círculo consomem espaços ao conjurar.</p></div><span className="world-year">NÍVEL {active.character.level}</span></div><div className="spell-stats"><div><span>ATRIBUTO DE CONJURAÇÃO</span><strong>{spellcastingAbility(active.character.className) ? abilityLabel(spellcastingAbility(active.character.className)!) : "Sem conjuração"}</strong></div><div><span>CD DE MAGIA</span><strong>{spellcastingAbility(active.character.className) ? 8 + proficiencyBonus(active.character.level) + abilityModifier(active.character.scores[spellcastingAbility(active.character.className)!]) : "—"}</strong></div><div><span>BÔNUS DE ATAQUE</span><strong>{spellcastingAbility(active.character.className) ? signed(proficiencyBonus(active.character.level) + abilityModifier(active.character.scores[spellcastingAbility(active.character.className)!])) : "—"}</strong></div></div>{!spellcastingAbility(active.character.className) && <p className="composer-error">Esta classe ainda não possui conjuração no nível atual. Multiclasse e subclasses serão adicionadas em etapa posterior.</p>}<section className="spell-section"><div className="inventory-section-title"><h3>Minhas magias</h3><small>{(active.spellbook ?? []).length} conhecidas/preparadas</small></div>{!(active.spellbook ?? []).length ? <p className="muted">Nenhuma magia adicionada. Escolha no catálogo abaixo.</p> : <div className="spell-list">{(active.spellbook ?? []).map(id => SPELLS.find(s => s.id === id)).filter(Boolean).map(spell => {const item=spell!;const used=active.spellSlotsUsed?.[String(item.level)] ?? 0;const slots=spellSlots(active.character!.className,active.character!.level,item.level);return <article className="spell-card" key={item.id}><div><span className="world-category">{item.level===0?"TRUQUE":`CÍRCULO ${item.level}`} · {item.school}</span><h3>{item.name}</h3><p>{item.description}</p><small>{item.castingTime} · {item.range}{item.concentration?" · Concentração":""}</small></div><button className="secondary-btn" onClick={()=>void castSpell(item.id)} disabled={!spellcastingAbility(active.character!.className)||(item.level>0&&used>=slots)}>Conjurar {item.level>0?`(${Math.max(0,slots-used)}/${slots})`:""}</button></article>;})}</div>}</section><section className="spell-section"><div className="inventory-section-title"><h3>Catálogo compatível</h3><small>Magias iniciais de referência D&D 5e</small></div><div className="spell-list">{SPELLS.filter(s=>canLearnSpell(active.character!.className,active.character!.level,s)&&!(active.spellbook??[]).includes(s.id)).map(spell=><article className="spell-card" key={spell.id}><div><span className="world-category">{spell.level===0?"TRUQUE":`CÍRCULO ${spell.level}`} · {spell.school}</span><h3>{spell.name}</h3><p>{spell.description}</p><small>{spell.castingTime} · {spell.range}{spell.concentration?" · Concentração":""}</small></div><button className="secondary-btn" onClick={()=>learnSpell(spell.id)}>Aprender</button></article>)}</div></section><label className="field">Alvo ou intenção da conjuração<input value={spellTarget} onChange={e=>setSpellTarget(e.target.value)} placeholder="Ex.: o guarda ferido diante de mim"/></label><p className="inventory-footnote">Este grimório controla aprendizado e gasto de espaços. Dano, cura, salvaguardas, concentração e componentes ainda não são resolvidos automaticamente pelo motor de combate. A recuperação de espaços por descanso também será automatizada em etapa posterior.</p></>}</div>}
        {panel === "world" && <div className="world-page">
          <div className="world-heading"><div><p className="eyebrow">COMPÊNDIO · ERA DAS FRONTEIRAS</p><h2>O mundo de Aethoria</h2><p>Conhecimento geral sobre terras, povos, história e forças que moldam os reinos. Seu personagem só conhece aquilo que descobriu em jogo.</p></div><span className="world-year">8.417 E.R.</span></div>
          <div className="world-tools"><input value={worldSearch} onChange={e => setWorldSearch(e.target.value)} placeholder="Pesquisar no compêndio…" aria-label="Pesquisar no compêndio"/><select value={worldCategory} onChange={e => setWorldCategory(e.target.value as WorldCategory | "Todos")} aria-label="Filtrar categoria"><option>Todos</option><option value="Continente">Continentes</option><option value="História">História</option><option value="Magia">Magia</option><option value="Religião">Religiões</option><option value="Facção">Facções</option><option value="Região">Regiões</option></select></div>
          <div className="world-grid">{WORLD_ENTRIES.filter(entry => (worldCategory === "Todos" || entry.category === worldCategory) && (entry.title + " " + entry.summary + " " + entry.detail).toLocaleLowerCase("pt-BR").includes(worldSearch.toLocaleLowerCase("pt-BR"))).map(entry => <article className="world-card" key={entry.title}><span className="world-category">{entry.category}</span><h3>{entry.title}</h3><p>{entry.summary}</p><details><summary>Conhecer mais</summary><p>{entry.detail}</p></details></article>)}</div>
          {WORLD_ENTRIES.filter(entry => (worldCategory === "Todos" || entry.category === worldCategory) && (entry.title + " " + entry.summary + " " + entry.detail).toLocaleLowerCase("pt-BR").includes(worldSearch.toLocaleLowerCase("pt-BR"))).length === 0 && <div className="world-empty">Nenhum registro encontrado. Tente outro termo ou categoria.</div>}
          <p className="world-footnote">Este compêndio apresenta informações de referência do cenário. Descobertas, rumores, segredos e conhecimentos individuais devem ser registrados separadamente durante a campanha.</p>
        </div>}
        {panel === "settings" && <div className="settings-page">
          <div className="settings-heading"><p className="eyebrow">CONFIGURAÇÃO DO MESTRE</p><h2>Conectar Mestre de IA</h2><p>Escolha um provedor e um modelo. As configurações do modelo são salvas neste aparelho; a chave permanece apenas na memória desta sessão.</p></div>
          <section className="settings-card">
            <label className="field">Provedor de IA
              <select value={aiConfig.provider} onChange={e => changeAIProvider(e.target.value as AIProvider)}>
                <option value="openrouter">OpenRouter</option><option value="openai">OpenAI</option><option value="gemini">Google Gemini</option>
              </select>
            </label>
            <label className="field">Identificador do modelo
              <input value={aiConfig.model} onChange={e => { setAiConfig(current => ({ ...current, model: e.target.value })); setAiVerified(false); setAiNotice(""); }} placeholder="Informe o identificador exato do modelo" autoCapitalize="none" autoCorrect="off"/>
            </label>
            <label className="field">Chave de API
              <input type="password" value={aiApiKey} onChange={e => { setAiApiKey(e.target.value); setAiVerified(false); setAiNotice(""); }} placeholder="Cole sua chave de API aqui" autoComplete="off" autoCapitalize="none" autoCorrect="off"/>
            </label>
            <div className="settings-actions"><button className="primary-btn" onClick={() => void testAIConnection()} disabled={aiTesting || aiBusy || !aiApiKey.trim() || !aiConfig.model.trim()}>{aiTesting ? "Testando conexão…" : "Testar conexão"}</button></div>
            {aiNotice && <p className="settings-success">{aiNotice}</p>}
            {aiError && <p className="settings-error">{aiError}</p>}
          </section>
          <section className="security-note"><Shield size={18}/><div><strong>Sobre a segurança da chave</strong><p>A chave não é enviada ao GitHub nem gravada no armazenamento local do app. Ela é usada diretamente no pedido ao provedor e desaparece ao fechar ou recarregar o aplicativo. Ainda assim, chaves usadas em aplicativos clientes podem ser inspecionadas durante a execução. Use limites de gasto e uma chave exclusiva para o Aethoria. Para proteção real, a arquitetura futura deve usar um servidor intermediário.</p></div></section>
          <section className="settings-card settings-help"><h3>Modelos de referência</h3>
            <p><strong>OpenAI:</strong> gpt-6.2-sol</p><p><strong>Gemini:</strong> gemini-3.8-flash</p><p><strong>OpenRouter:</strong> openrouter/free</p>
            <small>Os catálogos e permissões dos modelos podem mudar. Você pode substituir o identificador acima por outro disponível na sua conta.</small>
          </section>
        </div>}
      </>}
    </section>

    {showNew && <div className="modal-backdrop" onClick={() => setShowNew(false)}><div className="modal" onClick={e => e.stopPropagation()}><button className="modal-close icon-btn" onClick={() => setShowNew(false)}><X size={18}/></button><p className="eyebrow">NOVA JORNADA</p><h2>Como será chamada sua campanha?</h2><input value={newName} onChange={e => setNewName(e.target.value)} maxLength={48} autoFocus/><button className="primary-btn full" onClick={createCampaign}>Começar campanha <Sparkles size={16}/></button></div></div>}
    {showRoll && active?.character && <div className="modal-backdrop" onClick={() => setShowRoll(false)}><div className="modal roll-modal" onClick={e => e.stopPropagation()}><button className="modal-close icon-btn" onClick={() => setShowRoll(false)}><X size={18}/></button><p className="eyebrow">MOTOR DE REGRAS · D20</p><h2>Realizar teste</h2><p className="roll-character-name">{active.character.name} · Nível {active.character.level}</p>
      <div className="roll-fields">
        <label className="field">Atributo<select value={rollAbility} disabled>{ABILITIES.map(a => <option key={a.key} value={a.key}>{a.label} ({signed(abilityModifier(active.character!.scores[a.key]))})</option>)}</select></label>
        <label className="field">Classe de dificuldade<input type="number" value={rollDC} readOnly/></label>
        <label className="field">Tipo de rolagem<select value={rollMode} onChange={e => setRollMode(e.target.value as "automatic" | "manual")}><option value="automatic">Automática (aplicativo rola)</option><option value="manual">Manual (informar d20 físico)</option></select></label>
        {rollMode === "manual" && <label className="field">Resultado do dado (1–20)<input type="number" min="1" max="20" value={manualRoll} onChange={e => setManualRoll(e.target.value)}/></label>}
        <label className="field">Vantagem / desvantagem<select value={rollAdvantage} disabled={rollMode === "manual"} onChange={e => setRollAdvantage(e.target.value as "normal" | "advantage" | "disadvantage")}><option value="normal">Normal</option><option value="advantage">Vantagem (2d20, maior)</option><option value="disadvantage">Desvantagem (2d20, menor)</option></select></label>
      </div>
      <label className="proficiency-toggle"><input type="checkbox" checked={rollProficient} onChange={e => setRollProficient(e.target.checked)}/><span>Aplicar bônus de proficiência (+2)</span></label>
      <p className="roll-note">Este teste foi solicitado pelo Mestre. Atributo e CD são fixos para esta ação. O resultado será enviado automaticamente ao Mestre, e não será possível repetir a rolagem da mesma solicitação.</p>
      <div className="builder-actions"><button className="secondary-btn" onClick={() => setShowRoll(false)}>Cancelar</button><button className="primary-btn" onClick={() => void performRoll()} disabled={!active?.pendingCheck || aiBusy || (rollMode === "manual" && (!Number.isInteger(Number(manualRoll)) || Number(manualRoll) < 1 || Number(manualRoll) > 20))}><Dices size={16}/> Rolar d20</button></div>
    </div></div>}
  </main>;
}

export default App;
