import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Backpack, Map, MessageCircle, Plus, Send, Settings, Shield, Sparkles, UserRound, X, Minus, Heart, Save, RotateCcw, Pencil, Dices, Swords, Download, Upload } from "lucide-react";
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
import { createSceneIllustration, loadSceneIllustration, exportSceneIllustrations, restoreSceneIllustrations } from "./game/illustration";
import { parseCampaignBackup, CAMPAIGN_BACKUP_FORMAT, CAMPAIGN_BACKUP_VERSION } from "./game/campaign-backup";
import { applyShortRest, applyLongRest, hitDieSize } from "./game/rest";
import { rollDie, rollInitiative, resolveAttack, resolveSavingThrow, rollDamage, scaleDamageExpression, resolveDeathSavingThrow, nextLivingTurn, type CombatEncounter, type Combatant } from "./game/combat";
import { applyCampaignMemoryUpdates, type CampaignMemoryEntry, type CampaignMemoryCategory } from "./game/campaign-memory";

type InventoryItem = { id: string; name: string; category: string; quantity: number; weight: number; description: string; equipped: boolean; armorBase?: number; dexCap?: number; acBonus?: number; damage?: string; weaponAbility?: string; properties?: string };
type Currency = { pc: number; pp: number; po: number };
type Campaign = { id: string; name: string; updatedAt: string; memory?: CampaignMemoryEntry[]; messages: { role: "master" | "player" | "roll"; text: string; imageId?: string }[]; character?: Character | null; inventory?: InventoryItem[]; currency?: Currency; spellbook?: string[]; spellSlotsUsed?: Record<string, number>; portraitId?: string; setupComplete?: boolean; heroStory?: string; playerIntent?: string; openingStarted?: boolean; pendingCheck?: { ability: AbilityKey; dc: number; reason: string } | null; combat?: CombatEncounter | null };
type Panel = "journey" | "character" | "inventory" | "combat" | "spells" | "world" | "settings";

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
const MEMORY_CATEGORY_LABELS: Record<CampaignMemoryCategory, string> = { npc: "NPC", location: "Local", faction: "Facção", quest: "Missão", event: "Acontecimento", relationship: "Relação", promise: "Promessa", clue: "Pista" };
const NPC_DETAIL_LABELS: Record<string, string> = { appearance: "Aparência", personality: "Personalidade", voice: "Voz", motivation: "Motivação", goal: "Objetivo", affiliation: "Afiliação", relationship: "Relações", knowledge: "Conhecimento", status: "Situação", lastSeen: "Último contato" };
const WEAPON_PROFICIENCY: Record<string, string[]> = {
  "Espada longa": ["Bárbaro", "Bardo", "Guerreiro", "Paladino", "Patrulheiro", "Ladino"],
  "Espada curta": ["Bárbaro", "Bardo", "Guerreiro", "Monge", "Paladino", "Patrulheiro", "Ladino"],
  "Adaga": ["Bárbaro", "Bardo", "Clérigo", "Druida", "Guerreiro", "Monge", "Paladino", "Patrulheiro", "Ladino", "Feiticeiro", "Bruxo", "Mago"],
  "Arco longo": ["Bárbaro", "Guerreiro", "Paladino", "Patrulheiro"],
  "Machado de batalha": ["Bárbaro", "Guerreiro", "Paladino", "Patrulheiro"],
  "Maça": ["Bárbaro", "Bardo", "Clérigo", "Druida", "Guerreiro", "Monge", "Paladino", "Patrulheiro", "Ladino", "Bruxo"]
};
function isWeaponProficient(className: string, weaponName: string): boolean {
  return WEAPON_PROFICIENCY[weaponName]?.includes(className) ?? false;
}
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
  const [backupBusy, setBackupBusy] = useState(false);
  const backupFileInput = useRef<HTMLInputElement>(null);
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
  const [combatEnemyName, setCombatEnemyName] = useState("");
  const [combatEnemyAC, setCombatEnemyAC] = useState("12");
  const [combatEnemyHP, setCombatEnemyHP] = useState("10");
  const [combatEnemyInitiative, setCombatEnemyInitiative] = useState("0");
  const [combatEnemyAttackBonus, setCombatEnemyAttackBonus] = useState("");
  const [combatEnemyDamage, setCombatEnemyDamage] = useState("");
  const [combatTargetId, setCombatTargetId] = useState("");
  const [combatWeaponId, setCombatWeaponId] = useState("");
  const [combatSpellId, setCombatSpellId] = useState("");
  const [combatSaveBonus, setCombatSaveBonus] = useState("");
  const [combatSpellSlotLevel, setCombatSpellSlotLevel] = useState("1");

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
  const encounter = active?.combat ?? null;
  const currentCombatant = encounter?.active ? encounter.combatants[encounter.turnIndex] ?? null : null;
  const livingCombatEnemies = encounter?.combatants.filter(combatant => combatant.side === "enemy" && combatant.currentHp > 0) ?? [];
  const selectedCombatTargetId = livingCombatEnemies.some(combatant => combatant.id === combatTargetId) ? combatTargetId : (livingCombatEnemies[0]?.id ?? "");
  const equippedWeapons = inventoryItems.filter(item => item.category === "Arma" && item.equipped && !!item.damage && item.quantity > 0);
  const selectedCombatWeapon = equippedWeapons.find(item => item.id === combatWeaponId) ?? equippedWeapons[0] ?? null;
  const availableHealingPotions = inventoryItems.filter(item => item.name.toLocaleLowerCase().includes("poção de cura") && item.quantity > 0);
  const combatSpells = (active?.spellbook ?? []).map(id => SPELLS.find(spell => spell.id === id)).filter((spell): spell is NonNullable<typeof spell> => !!spell?.combatEffect && spell.castingTime !== "Reação");
  const selectedCombatSpell = combatSpells.find(spell => spell.id === combatSpellId) ?? combatSpells[0] ?? null;
  const selectedSpellIsBonusAction = !!selectedCombatSpell?.castingTime.toLocaleLowerCase().includes("bônus");
  const selectedSpellSlotOptions = selectedCombatSpell && selectedCombatSpell.level > 0 && active?.character ? Array.from({length: Math.max(0,9-selectedCombatSpell.level+1)},(_,i)=>selectedCombatSpell.level+i).filter(level => spellSlots(active.character!.className,active.character!.level,level) > (active.spellSlotsUsed?.[String(level)] ?? 0)) : [];
  const selectedCombatSpellSlot = selectedSpellSlotOptions.includes(Number(combatSpellSlotLevel)) ? Number(combatSpellSlotLevel) : (selectedSpellSlotOptions[0] ?? selectedCombatSpell?.level ?? 0);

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
    const combatAction = !!active.combat?.active;
    if (combatAction && currentCombatant?.side !== "hero") { setAiError("Ainda não é o turno do personagem. Acompanhe a ordem no painel Combate."); setPanel("combat"); return false; }
    if (combatAction && active.combat?.actionUsed) { setAiError("A ação principal deste turno já foi utilizada. Use uma ação bônus disponível ou encerre o turno."); setPanel("combat"); return false; }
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
      const priorMessages = !active.openingStarted
        ? active.messages.filter(message => !(message.role === "master" && message.text.startsWith("A chuva cai sobre as estradas de Eldrath.")))
        : active.messages;
      const history = priorMessages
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
        characterBackstory: active.heroStory ?? "",
        playerObjective: active.playerIntent ?? "",
        campaignMemory: active.memory ?? [],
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
      setCampaigns(current => current.map(c => {
        if (c.id !== active.id) return c;
        const previousMessages = !active.openingStarted
          ? c.messages.filter(message => !(message.role === "master" && message.text.startsWith("A chuva cai sobre as estradas de Eldrath.")))
          : c.messages;
        return {
          ...c,
          updatedAt: new Date().toISOString(),
          pendingCheck: reply.check,
          combat: combatAction && c.combat ? { ...c.combat, actionUsed: true } : c.combat,
          memory: applyCampaignMemoryUpdates(c.memory, reply.memoryUpdates),
          messages: [...previousMessages, { role: "player", text }, { role: "master", text: answer }]
        };
      }));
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

  async function exportActiveCampaignBackup() {
    if (!active || backupBusy) return;
    setBackupBusy(true);
    setAiError("");
    setAiNotice("");
    try {
      const imageIds = [
        ...(active.portraitId ? [active.portraitId] : []),
        ...active.messages.map(message => message.imageId).filter((id): id is string => !!id)
      ];
      const images = await exportSceneIllustrations(imageIds);
      const backup = {
        format: CAMPAIGN_BACKUP_FORMAT,
        version: CAMPAIGN_BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        campaign: active,
        images
      };
      const contents = JSON.stringify(backup, null, 2);
      if (contents.length > 100 * 1024 * 1024) {
        throw new Error("Este backup ultrapassa 100 MB. Remova algumas ilustrações antes de exportar.");
      }
      const blob = new Blob([contents], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      const safeName = active.name.normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "campanha";
      anchor.href = url;
      anchor.download = "aethoria-" + safeName + "-backup.json";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      setAiNotice("Backup de " + active.name + " exportado. Guarde o arquivo fora do aparelho.");
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "Não foi possível exportar o backup.");
    } finally {
      setBackupBusy(false);
    }
  }

  async function importCampaignBackup(file: File) {
    if (backupBusy) return;
    setBackupBusy(true);
    setAiError("");
    setAiNotice("");
    try {
      if (file.size <= 0 || file.size > 100 * 1024 * 1024) {
        throw new Error("O arquivo precisa ter conteúdo e não pode ultrapassar 100 MB.");
      }
      const parsed = parseCampaignBackup(JSON.parse(await file.text()));
      const original = parsed.campaign;
      const importedId = crypto.randomUUID();
      const restoredImages = await restoreSceneIllustrations(parsed.images);
      const existingNames = new Set(campaigns.map(campaign => campaign.name.toLocaleLowerCase("pt-BR")));
      let importedName = String(original.name).slice(0, 90);
      if (existingNames.has(importedName.toLocaleLowerCase("pt-BR"))) importedName = (importedName.slice(0, 78) + " (restaurada)").slice(0, 100);
      const originalMessages = original.messages as Campaign["messages"];
      const restoredMessages = originalMessages.map(message => {
        if (!message.imageId) return message;
        const imageId = restoredImages[message.imageId];
        if (!imageId) {
          const { imageId: _missingImage, ...withoutImage } = message;
          return withoutImage;
        }
        return { ...message, imageId };
      });
      const originalPortraitId = typeof original.portraitId === "string" ? original.portraitId : undefined;
      const restoredCampaign = {
        ...original,
        id: importedId,
        name: importedName,
        updatedAt: new Date().toISOString(),
        messages: restoredMessages,
        portraitId: originalPortraitId ? restoredImages[originalPortraitId] : undefined
      } as Campaign;
      setCampaigns(current => [restoredCampaign, ...current]);
      setActiveId(importedId);
      setPanel("journey");
      setAiApiKey("");
      setAiVerified(false);
      setAiNotice("Campanha restaurada como uma nova cópia. Conecte e valide sua API para continuar a jornada.");
      setMobileMenu(false);
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "Não foi possível restaurar este backup.");
    } finally {
      setBackupBusy(false);
    }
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
      deathSaves: active.character?.deathSaves,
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
    if (active.character.deathSaves?.dead) { setAiError("Um personagem morto não pode recuperar PV com descanso."); return; }
    const result = applyLongRest(active.character);
    result.character.deathSaves = { successes: 0, failures: 0, stable: false, dead: false };
    setCampaigns(current => current.map(c => c.id === active.id ? { ...c, character: result.character, spellSlotsUsed: {}, updatedAt: new Date().toISOString(), messages: [...c.messages, { role: "roll", text: `DESCANSO LONGO: PV restaurados para ${result.character.maxHp}. ${result.recoveredHitDice} Dado(s) de Vida recuperado(s). Espaços de magia restaurados.` }] } : c));
    setAiError("");
    setAiNotice(`Descanso longo concluído. ${result.recoveredHitDice} Dado(s) de Vida recuperado(s); PV e espaços de magia restaurados.`);
  }

  function useHealingPotion(itemId: string) {
    if (!active?.character || aiBusy || active.pendingCheck) return;
    if (active.combat?.active) { setPanel("combat"); setAiError("Durante o combate, a poção consome a ação principal. Use o botão no painel Combate."); return; }
    if (active.character.deathSaves?.dead) { setAiError("Uma poção não pode reviver um personagem morto."); return; }
    const potion = (active.inventory ?? []).find(item => item.id === itemId && item.name.toLocaleLowerCase().includes("poção de cura") && item.quantity > 0);
    if (!potion) return;
    const roll = () => Math.floor(Math.random() * 4) + 1;
    const dice = [roll(), roll()];
    const healed = dice[0] + dice[1] + 2;
    const oldHp = active.character.currentHp ?? active.character.maxHp ?? initialHitPoints(active.character);
    const maxHp = active.character.maxHp ?? initialHitPoints(active.character);
    const newHp = Math.min(maxHp, oldHp + healed);
    const actual = newHp - oldHp;
    setCampaigns(current => current.map(c => c.id === active.id ? { ...c, character: { ...c.character!, currentHp: newHp, deathSaves: newHp > 0 ? { successes: 0, failures: 0, stable: false, dead: false } : c.character!.deathSaves }, inventory: (c.inventory ?? []).map(item => item.id === itemId ? { ...item, quantity: item.quantity - 1 } : item).filter(item => item.quantity > 0), updatedAt: new Date().toISOString(), messages: [...c.messages, { role: "roll", text: `POÇÃO DE CURA: 2d4 + 2 = ${dice[0]} + ${dice[1]} + 2 = ${healed}. Recuperação efetiva: ${actual} PV. PV atuais: ${newHp}/${maxHp}. Uma poção foi consumida.` }] } : c));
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
    if (active.combat?.active) {
      if (spell?.combatEffect) {
        setCombatSpellId(spellId);
        setPanel("combat");
        setAiError("Durante o combate, conjure esta magia pelo bloco Conjuração em combate para gastar a ação e o espaço corretamente.");
      } else {
        setPanel("combat");
        setAiError("Esta magia ainda não possui resolução mecânica de combate. Use-a fora de encontros ou aguarde sua integração.");
      }
      return;
    }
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

  function updateCampaignText(field: "heroStory" | "playerIntent", value: string) {
    if (!active) return;
    setCampaigns(current => current.map(c => c.id === active.id
      ? { ...c, [field]: value, updatedAt: new Date().toISOString() }
      : c));
  }

  async function beginAdventure() {
    if (!active || aiBusy) return;
    const heroStory = (active.heroStory ?? "").trim();
    const playerIntent = (active.playerIntent ?? "").trim();
    if (!heroStory) { setAiError("Conte ao Mestre a história do seu personagem antes de começar."); return; }
    if (!playerIntent) { setAiError("Diga ao Mestre o que você deseja buscar ou fazer na aventura."); return; }
    if (!aiVerified || !aiApiKey.trim()) { setPanel("settings"); setAiError("Reconecte e valide a API antes de iniciar a aventura."); return; }

    const openingPrompt = [
      "ABERTURA PERSONALIZADA DA CAMPANHA — PRIMEIRA INTERAÇÃO",
      "HISTÓRIA DO PERSONAGEM, CONTADA PELO JOGADOR:",
      heroStory,
      "O QUE O JOGADOR DESEJA FAZER OU VIVER:",
      playerIntent,
      "DIRETRIZES PARA ESTA ABERTURA:",
      "Comece a aventura a partir dessas informações. Conecte a primeira cena à origem, às motivações, aos vínculos e ao objetivo declarados, sem contradizer a ficha ou inventar como fatos detalhes que o jogador não contou.",
      "Escolha um local, situação e personagens coerentes com essa história e com o mundo de Aethoria. Não imponha uma profecia, missão principal, vilão ou destino obrigatório. O objetivo declarado orienta a campanha, mas não garante sucesso nem obriga o mundo a cooperar.",
      "Apresente uma cena concreta e imersiva, com algo acontecendo agora e uma oportunidade clara para o jogador agir. Não decida ações, falas ou pensamentos do protagonista. Não faça novamente perguntas já respondidas. Se houver lacuna importante, deixe espaço para o jogador esclarecer durante a história."
    ].join("\n\n");

    const started = await sendMessage(openingPrompt);
    if (started) {
      setCampaigns(current => current.map(c => c.id === active.id
        ? { ...c, openingStarted: true, updatedAt: new Date().toISOString() }
        : c));
    }
  }

  function finishPreparation() {
    if (!active?.character) { setPanel("character"); return; }
    if (!(active.inventory ?? []).length) { setPanel("inventory"); setAiError("Adicione ao menos um item ao inventário antes de iniciar a jornada."); return; }
    if (!aiVerified || !aiApiKey.trim()) { setPanel("settings"); setAiError("Reconecte e teste a API antes de iniciar a jornada."); return; }
    setCampaigns(current => current.map(c => c.id === active.id
      ? { ...c, setupComplete: true, updatedAt: new Date().toISOString() }
      : c));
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


  function addCombatEnemy() {
    if (!active || encounter?.active || encounter?.combatants.some(item => item.side === "hero")) return;
    const name = combatEnemyName.trim();
    const ac = Number(combatEnemyAC), hp = Number(combatEnemyHP), initiativeModifier = Number(combatEnemyInitiative);
    const attackBonus = combatEnemyAttackBonus.trim() === "" ? undefined : Number(combatEnemyAttackBonus);
    const damage = combatEnemyDamage.trim() || undefined;
    if (!name || !Number.isInteger(ac) || ac < 1 || ac > 40 || !Number.isInteger(hp) || hp < 1 || hp > 10000 || !Number.isInteger(initiativeModifier) || initiativeModifier < -10 || initiativeModifier > 20) {
      setAiError("Informe nome, CA entre 1 e 40, PV entre 1 e 10.000 e modificador de iniciativa entre -10 e +20."); return;
    }
    if (attackBonus !== undefined && (!Number.isInteger(attackBonus) || attackBonus < -10 || attackBonus > 30)) { setAiError("O bônus de ataque deve estar entre -10 e +30."); return; }
    if ((attackBonus === undefined) !== (damage === undefined)) { setAiError("Para habilitar o ataque inimigo, informe bônus e dano juntos (ex.: 1d6+2)."); return; }
    const enemy: Combatant = { id: crypto.randomUUID(), name, side: "enemy", currentHp: hp, maxHp: hp, ac, initiative: 0, initiativeModifier, ...(attackBonus !== undefined ? { attackBonus } : {}), ...(damage ? { damage } : {}) };
    const previous = active.combat?.combatants.filter(item => item.side === "enemy") ?? [];
    const next: CombatEncounter = { active: false, round: 1, turnIndex: 0, actionUsed: false, combatants: [...previous, enemy] };
    setCampaigns(current => current.map(c => c.id === active.id ? { ...c, combat: next, updatedAt: new Date().toISOString() } : c));
    setCombatEnemyName(""); setCombatEnemyAC("12"); setCombatEnemyHP("10"); setCombatEnemyInitiative("0"); setCombatEnemyAttackBonus(""); setCombatEnemyDamage(""); setAiError("");
  }

  function removeCombatEnemy(id: string) {
    if (!active || encounter?.active) return;
    const remaining = (active.combat?.combatants ?? []).filter(item => item.id !== id && item.side === "enemy");
    setCampaigns(current => current.map(c => c.id === active.id ? { ...c, combat: remaining.length ? { active: false, round: 1, turnIndex: 0, actionUsed: false, combatants: remaining } : null, updatedAt: new Date().toISOString() } : c));
  }

  function startCombat() {
    if (!active?.character || encounter?.active || encounter?.combatants.some(item => item.side === "hero")) return;
    const enemies = (active.combat?.combatants ?? []).filter(item => item.side === "enemy" && item.currentHp > 0);
    if (!enemies.length) { setAiError("Adicione ao menos um inimigo antes de iniciar."); return; }
    const character = active.character;
    const heroHp = character.currentHp ?? character.maxHp ?? initialHitPoints(character);
    if (heroHp <= 0) { setAiError("Um personagem com 0 PV não pode iniciar um encontro."); return; }
    const heroMaxHp = character.maxHp ?? initialHitPoints(character);
    const dexMod = abilityModifier(character.scores.destreza);
    const heroInit = rollInitiative(dexMod);
    const hero: Combatant = { id: "hero-" + character.id, name: character.name, side: "hero", currentHp: heroHp, maxHp: heroMaxHp, ac: effectiveArmorClass, initiative: heroInit.total, initiativeModifier: dexMod, initiativeDie: heroInit.die, dying: false, stable: false, dead: false };
    const rolledEnemies = enemies.map(enemy => { const roll = rollInitiative(enemy.initiativeModifier); return { ...enemy, currentHp: enemy.maxHp, initiative: roll.total, initiativeDie: roll.die }; });
    const combatants = [hero, ...rolledEnemies].sort((a,b) => b.initiative-a.initiative || b.initiativeModifier-a.initiativeModifier);
    const next: CombatEncounter = { active: true, round: 1, turnIndex: 0, actionUsed: false, combatants };
    const log = "INICIATIVA: " + combatants.map(item => item.name + " d20 " + (item.initiativeDie ?? "—") + " + modificador " + signed(item.initiativeModifier) + " = " + item.initiative).join("; ") + ".";
    setCampaigns(current => current.map(c => c.id === active.id ? { ...c, combat: next, updatedAt: new Date().toISOString(), messages: [...c.messages, { role: "roll", text: log }] } : c));
    setCombatTargetId(rolledEnemies[0]?.id ?? ""); setCombatWeaponId(equippedWeapons[0]?.id ?? ""); setPanel("combat"); setAiError("");
    void narrateCombatOutcome("O encontro começou. A ordem de iniciativa é: " + combatants.map(item => item.name + " (" + item.initiative + ")").join(", ") + ".");
  }

  async function narrateCombatOutcome(outcome: string) {
    if (!active || !aiVerified || !aiApiKey.trim()) { setAiError("O resultado foi salvo. Reconecte a API para o Mestre narrar as consequências."); return; }
    setAiBusy(true); setAiError("");
    try {
      const history = active.messages.slice(-36).map(message => ({ role: message.role === "master" ? "assistant" as const : "user" as const, content: message.role === "roll" ? "[RESULTADO OFICIAL DO MOTOR]: " + message.text : message.text }));
      const reply = await askAethoriaMaster({ config: aiConfig, apiKey: aiApiKey, character: active.character ?? null, campaignName: active.name, messages: [...history, { role: "user", content: "[RESULTADO OFICIAL DO COMBATE — não altere PV, CA, acerto ou dano; narre apenas as consequências]: " + outcome }] });
      const parts = [reply.narration];
      if (reply.suggestedActions.length) parts.push("Possibilidades (você pode agir de qualquer outra forma):\n" + reply.suggestedActions.map(action => "• " + action).join("\n"));
      if (reply.check) parts.push("Teste solicitado: " + abilityLabel(reply.check.ability) + " (CD " + reply.check.dc + "). " + reply.check.reason);
      setCampaigns(current => current.map(c => c.id === active.id ? { ...c, pendingCheck: reply.check, updatedAt: new Date().toISOString(), messages: [...c.messages, { role: "master", text: parts.join("\n\n") }] } : c));
    } catch (error) {
      setAiError(error instanceof Error ? "O resultado foi salvo, mas o Mestre não conseguiu narrar: " + error.message : "O resultado foi salvo, mas o Mestre não conseguiu narrar.");
    } finally { setAiBusy(false); }
  }

  function performCombatAttack() {
    if (!active?.character || !encounter?.active || encounter.actionUsed || currentCombatant?.side !== "hero" || currentCombatant.currentHp <= 0 || active.pendingCheck || aiBusy) return;
    const weapon = selectedCombatWeapon;
    const target = encounter.combatants.find(item => item.id === selectedCombatTargetId && item.side === "enemy" && item.currentHp > 0);
    if (!weapon?.damage || !target) { setAiError("Equipe uma arma com dano no Inventário e selecione um inimigo vivo."); return; }
    const strMod = abilityModifier(active.character.scores.forca), dexMod = abilityModifier(active.character.scores.destreza);
    const ability: AbilityKey = weapon.weaponAbility?.includes("Destreza") ? (weapon.weaponAbility.includes("ou") ? (dexMod > strMod ? "destreza" : "forca") : "destreza") : "forca";
    const abilityMod = abilityModifier(active.character.scores[ability]);
    const proficient = isWeaponProficient(active.character.className, weapon.name);
    const proficiency = proficient ? proficiencyBonus(active.character.level) : 0;
    const bonus = proficiency + abilityMod;
    const d20 = rollDie(20), attack = resolveAttack(d20, bonus, target.ac);
    let remainingHp = target.currentHp, damageText = "";
    if (attack.hit) {
      const damage = rollDamage(weapon.damage, attack.critical, abilityMod);
      remainingHp = Math.max(0, target.currentHp - damage.total);
      damageText = " Dano: " + damage.dice.join(" + ") + " + modificadores " + signed(damage.flatBonus + damage.extraModifier) + " = " + damage.total + ".";
    }
    const combatants = encounter.combatants.map(item => item.id === target.id ? { ...item, currentHp: remainingHp } : item);
    const defeated = combatants.filter(item => item.side === "enemy").every(item => item.currentHp <= 0);
    const updated: CombatEncounter = { ...encounter, combatants, actionUsed: true, active: !defeated && (combatants.find(item => item.side === "hero")?.currentHp ?? 0) > 0 };
    const log = "ATAQUE DO PERSONAGEM: " + active.character.name + " usa " + weapon.name + " contra " + target.name + ". d20 " + d20 + " + bônus "+ signed(bonus) + " (proficiência " + (proficient ? "aplicada" : "não aplicada") + ") = " + attack.total + " contra CA " + target.ac + ". " + (attack.naturalOne ? "FALHA CRÍTICA (1 natural)." : attack.critical ? "ACERTO CRÍTICO (20 natural)." : attack.hit ? "ACERTO." : "ERRO.") + (attack.hit ? damageText + " PV restantes do alvo: " + remainingHp + "/" + target.maxHp + "." : "") + (defeated ? " Todos os inimigos foram derrotados." : "");
    setCampaigns(current => current.map(c => c.id === active.id ? { ...c, combat: updated, updatedAt: new Date().toISOString(), messages: [...c.messages, { role: "roll", text: log }] } : c));
    setAiError(""); void narrateCombatOutcome(log);
  }

  function performEnemyAttack() {
    if (!active?.character || !encounter?.active || encounter.actionUsed || currentCombatant?.side !== "enemy" || active.pendingCheck || aiBusy) return;
    const enemy = encounter.combatants.find(item => item.id === currentCombatant.id);
    const hero = encounter.combatants.find(item => item.side === "hero");
    if (!enemy || !hero || enemy.attackBonus === undefined || !enemy.damage) { setAiError("Este inimigo não tem bônus de ataque e dano cadastrados."); return; }
    const d20 = rollDie(20), attack = resolveAttack(d20, enemy.attackBonus, hero.ac);
    let heroHp = hero.currentHp;
    let deathSaves = active.character.deathSaves ?? { successes: 0, failures: 0, stable: false, dead: false };
    let dying = !!hero.dying, stable = !!hero.stable, dead = !!hero.dead;
    let damageText = "";
    if (attack.hit) {
      if (hero.currentHp > 0) {
        const damage = rollDamage(enemy.damage, attack.critical);
        heroHp = Math.max(0, hero.currentHp - damage.total);
        damageText = " Dano: " + damage.dice.join(" + ") + " + bônus da expressão " + signed(damage.flatBonus) + " = " + damage.total + ".";
        if (heroHp === 0) {
          deathSaves = { successes: 0, failures: 0, stable: false, dead: false };
          dying = true; stable = false; dead = false;
          damageText += " O personagem caiu inconsciente e começou a fazer salvaguardas contra a morte.";
        }
      } else if (hero.dying || hero.stable) {
        const addedFailures = attack.critical ? 2 : 1;
        const failures = deathSaves.failures + addedFailures;
        deathSaves = { ...deathSaves, failures, stable: false, dead: failures >= 3 };
        dying = failures < 3; stable = false; dead = failures >= 3;
        damageText = " O personagem caído sofreu " + addedFailures + " falha(s) em salvaguarda contra a morte" + (dead ? " e morreu." : ".");
      }
    }
    const combatants = encounter.combatants.map(item => item.side === "hero" ? { ...item, currentHp: heroHp, dying, stable, dead } : item);
    const enemiesRemain = combatants.some(item => item.side === "enemy" && item.currentHp > 0);
    const updated: CombatEncounter = { ...encounter, combatants, actionUsed: true, active: !dead && enemiesRemain };
    const log = "ATAQUE INIMIGO: " + enemy.name + " ataca " + hero.name + ". d20 " + d20 + " + bônus " + signed(enemy.attackBonus) + " = " + attack.total + " contra CA " + hero.ac + ". " + (attack.naturalOne ? "FALHA NATURAL (1)." : attack.critical ? "ACERTO CRÍTICO (20 natural)." : attack.hit ? "ACERTO." : "ERRO.") + damageText + (heroHp > 0 ? " PV do personagem: " + heroHp + "/" + hero.maxHp + "." : heroHp === 0 ? " PV do personagem: 0." : "");
    setCampaigns(current => current.map(c => c.id === active.id ? {
      ...c, combat: updated,
      character: c.character ? { ...c.character, currentHp: heroHp, deathSaves } : c.character,
      updatedAt: new Date().toISOString(),
      messages: [...c.messages, { role: "roll", text: log }]
    } : c));
    setAiError(""); void narrateCombatOutcome(log);
  }

  function performDeathSave() {
    if (!active?.character || !encounter?.active || currentCombatant?.side !== "hero" || currentCombatant.currentHp > 0 || !currentCombatant.dying || encounter.actionUsed || aiBusy || active.pendingCheck) return;
    const previous = active.character.deathSaves ?? { successes: 0, failures: 0, stable: false, dead: false };
    const result = resolveDeathSavingThrow(rollDie(20), previous);
    const heroHp = result.regainedConsciousness ? 1 : 0;
    const dying = !result.regainedConsciousness && !result.state.stable && !result.state.dead;
    const combatants = encounter.combatants.map(item => item.side === "hero" ? {
      ...item, currentHp: heroHp, dying, stable: result.state.stable, dead: result.state.dead
    } : item);
    const enemiesRemain = combatants.some(item => item.side === "enemy" && item.currentHp > 0);
    const updated: CombatEncounter = {
      ...encounter, combatants,
      actionUsed: !result.regainedConsciousness,
      bonusActionUsed: !result.regainedConsciousness && (encounter.bonusActionUsed ?? false),
      active: !result.state.dead && enemiesRemain
    };
    const outcome = result.regainedConsciousness
      ? "20 natural: o personagem recuperou 1 PV e recobrou a consciência."
      : result.state.dead
        ? "A terceira falha foi acumulada. O personagem morreu."
        : result.state.stable
          ? "A terceira salvaguarda bem-sucedida estabilizou o personagem. Ele permanece inconsciente com 0 PV."
          : result.d20 >= 10
            ? "Salvaguarda bem-sucedida. Sucessos: " + result.state.successes + "/3; falhas: " + result.state.failures + "/3."
            : "Salvaguarda fracassada. Sucessos: " + result.state.successes + "/3; falhas: " + result.state.failures + "/3.";
    const log = "SALVAGUARDA CONTRA A MORTE: d20 " + result.d20 + ". " + outcome;
    setCampaigns(current => current.map(c => c.id === active.id ? {
      ...c, combat: updated,
      character: c.character ? { ...c.character, currentHp: heroHp, deathSaves: result.state } : c.character,
      updatedAt: new Date().toISOString(),
      messages: [...c.messages, { role: "roll", text: log }]
    } : c));
    setAiError(""); setAiNotice(outcome);
    void narrateCombatOutcome(log);
  }

  function useCombatHealingPotion() {
    if (!active?.character || !encounter?.active || currentCombatant?.side !== "hero" || currentCombatant.currentHp <= 0 || encounter.actionUsed || aiBusy || active.pendingCheck) return;
    const potion = availableHealingPotions[0];
    if (!potion) { setAiError("Não há poção de cura disponível no inventário."); return; }
    const dice = [rollDie(4),rollDie(4)];
    const healed = dice[0]+dice[1]+2;
    const hero = encounter.combatants.find(item=>item.side==="hero");
    if(!hero)return;
    const newHp = Math.min(hero.maxHp,hero.currentHp+healed);
    const actual = newHp-hero.currentHp;
    const combatants = encounter.combatants.map(item=>item.side==="hero"?{...item,currentHp:newHp,dying:false,stable:false,dead:false}:item);
    const updated: CombatEncounter = {...encounter,combatants,actionUsed:true};
    const log = "POÇÃO DE CURA EM COMBATE: 2d4 + 2 = "+dice[0]+" + "+dice[1]+" + 2 = "+healed+". Recuperação efetiva: "+actual+" PV; atuais "+newHp+"/"+hero.maxHp+". Ação principal consumida.";
    setCampaigns(current=>current.map(c=>c.id===active.id?{
      ...c,combat:updated,
      character:c.character?{...c.character,currentHp:newHp,deathSaves:{successes:0,failures:0,stable:false,dead:false}}:c.character,
      inventory:(c.inventory??[]).map(item=>item.id===potion.id?{...item,quantity:item.quantity-1}:item).filter(item=>item.quantity>0),
      updatedAt:new Date().toISOString(),
      messages:[...c.messages,{role:"roll",text:log}]
    }:c));
    setAiError("");setAiNotice("Poção consumida; ação principal utilizada. Recuperação: "+actual+" PV.");
    void narrateCombatOutcome(log);
  }

  function castCombatSpell() {
    if (!active?.character || !encounter?.active || currentCombatant?.side !== "hero" || currentCombatant.currentHp <= 0 || aiBusy || active.pendingCheck) return;
    const spell = selectedCombatSpell;
    const effect = spell?.combatEffect;
    if (!spell || !effect) return;
    const bonusAction = spell.castingTime.toLocaleLowerCase().includes("bônus");
    if (bonusAction ? encounter.bonusActionUsed : encounter.actionUsed) {
      setAiError(bonusAction ? "Ação bônus já utilizada neste turno." : "A ação principal já foi utilizada neste turno.");
      return;
    }
    const casterAbility = spellcastingAbility(active.character.className);
    if (!casterAbility) { setAiError("Esta classe não possui atributo de conjuração configurado."); return; }
    const casterModifier = abilityModifier(active.character.scores[casterAbility]);
    const attackBonus = proficiencyBonus(active.character.level) + casterModifier;
    const spellDC = 8 + attackBonus;
    const slotLevel = spell.level > 0 ? selectedCombatSpellSlot : 0;
    if (spell.level > 0) {
      const available = spellSlots(active.character.className,active.character.level,slotLevel);
      const used = active.spellSlotsUsed?.[String(slotLevel)] ?? 0;
      if (slotLevel < spell.level || available <= used) { setAiError("Não há espaço disponível para conjurar esta magia nesse círculo."); return; }
    }
    const target = effect.kind === "healing"
      ? encounter.combatants.find(item => item.side === "hero" && item.currentHp > 0)
      : encounter.combatants.find(item => item.id === selectedCombatTargetId && item.side === "enemy" && item.currentHp > 0);
    if (!target) { setAiError(effect.kind === "healing" ? "O personagem não pode receber cura neste momento." : "Selecione um inimigo vivo como alvo."); return; }
    let expression = effect.kind === "healing" ? effect.healing : effect.damage;
    if ("cantripScaling" in effect && effect.cantripScaling) {
      const multiplier = active.character.level >= 17 ? 4 : active.character.level >= 11 ? 3 : active.character.level >= 5 ? 2 : 1;
      const baseDice = Number(expression.match(/^(\d+)d/i)?.[1] ?? 1);
      expression = scaleDamageExpression(expression,baseDice*(multiplier-1));
    } else if (spell.level > 0 && "upcastDicePerSlot" in effect && effect.upcastDicePerSlot) {
      const extraLevels = Math.max(0,slotLevel-spell.level);
      const extraFlat = effect.kind === "automatic" ? extraLevels*(effect.upcastFlatPerSlot ?? 0) : 0;
      expression = scaleDamageExpression(expression,extraLevels*effect.upcastDicePerSlot,extraFlat);
    }
    let combatants = [...encounter.combatants];
    let log = "";
    if (effect.kind === "attack") {
      const d20 = rollDie(20);
      const attack = resolveAttack(d20,attackBonus,target.ac);
      let damageText = "ERRO.";
      if (attack.hit) {
        const damage = rollDamage(expression,attack.critical);
        const hp = Math.max(0,target.currentHp-damage.total);
        combatants = combatants.map(item => item.id===target.id ? {...item,currentHp:hp} : item);
        damageText = (attack.critical ? "ACERTO CRÍTICO." : "ACERTO.")+" Dano "+effect.damageType+": "+damage.dice.join(" + ")+" = "+damage.total+". PV do alvo: "+hp+"/"+target.maxHp+".";
      }
      log = "MAGIA DE ATAQUE: "+active.character.name+" conjura "+spell.name+" contra "+target.name+". d20 "+d20+" + ataque mágico "+signed(attackBonus)+" = "+attack.total+" contra CA "+target.ac+". "+(attack.naturalOne?"FALHA NATURAL (1).":damageText);
    } else if (effect.kind === "save") {
      const saveBonus = Number(combatSaveBonus);
      if (!Number.isInteger(saveBonus) || combatSaveBonus.trim()==="" || saveBonus < -10 || saveBonus > 30) {
        setAiError("Informe o modificador de salvaguarda do alvo para "+abilityLabel(effect.saveAbility)+ " (entre -10 e +30). Nenhum valor será presumido.");
        return;
      }
      const saveDie = rollDie(20);
      const save = resolveSavingThrow(saveDie,saveBonus,spellDC);
      let damageValue = 0;
      let damageText = "Nenhum dano.";
      if (!save.success || effect.saveEffect === "half") {
        const rolled = rollDamage(expression);
        damageValue = save.success ? Math.floor(rolled.total/2) : rolled.total;
        damageText = "Dano "+effect.damageType+": "+rolled.dice.join(" + ")+" = "+rolled.total+(save.success ? "; metade pela salvaguarda: "+damageValue : "")+".";
        const hp = Math.max(0,target.currentHp-damageValue);
        combatants = combatants.map(item=>item.id===target.id?{...item,currentHp:hp}:item);
        damageText += " PV restantes: "+hp+"/"+target.maxHp+".";
      }
      log = "MAGIA COM SALVAGUARDA: "+active.character.name+" conjura "+spell.name+" contra "+target.name+". Salvaguarda de "+abilityLabel(effect.saveAbility)+": d20 "+saveDie+" + "+signed(saveBonus)+" = "+save.total+" contra CD "+spellDC+". "+(save.success?"SUCESSO. ":"FALHA. ")+damageText;
    } else if (effect.kind === "automatic") {
      const damage = rollDamage(expression);
      const hp = Math.max(0,target.currentHp-damage.total);
      combatants = combatants.map(item=>item.id===target.id?{...item,currentHp:hp}:item);
      log = "MAGIA DE ACERTO AUTOMÁTICO: "+active.character.name+" conjura "+spell.name+" contra "+target.name+". Dano "+effect.damageType+": "+damage.dice.join(" + ")+" = "+damage.total+". PV restantes: "+hp+"/"+target.maxHp+".";
    } else {
      const healing = rollDamage(expression,false,casterModifier);
      const oldHp = target.currentHp;
      const newHp = Math.min(target.maxHp,oldHp+healing.total);
      const actual = newHp-oldHp;
      combatants = combatants.map(item=>item.id===target.id?{...item,currentHp:newHp}:item);
      log = "MAGIA DE CURA: "+active.character.name+" conjura "+spell.name+". Cura: "+healing.dice.join(" + ")+" + modificador de conjuração "+signed(casterModifier)+" = "+healing.total+". Recuperação efetiva: "+actual+" PV; atuais "+newHp+"/"+target.maxHp+".";
    }
    const enemiesDefeated = combatants.filter(item=>item.side==="enemy").every(item=>item.currentHp<=0);
    const heroHp = combatants.find(item=>item.side==="hero")?.currentHp ?? 0;
    const updated: CombatEncounter = {
      ...encounter,
      combatants,
      actionUsed: encounter.actionUsed || !bonusAction,
      bonusActionUsed: (encounter.bonusActionUsed ?? false) || bonusAction,
      active: heroHp > 0 && !enemiesDefeated
    };
    const spellSlotsUsed = spell.level > 0 ? {...(active.spellSlotsUsed ?? {}),[String(slotLevel)]:(active.spellSlotsUsed?.[String(slotLevel)] ?? 0)+1} : active.spellSlotsUsed;
    setCampaigns(current=>current.map(c=>c.id===active.id?{
      ...c,combat:updated,spellSlotsUsed,
      character:c.character?{...c.character,currentHp:heroHp}:c.character,
      updatedAt:new Date().toISOString(),
      messages:[...c.messages,{role:"roll",text:log+(enemiesDefeated?" Todos os inimigos foram derrotados.":"")}]
    }:c));
    setAiError("");
    setAiNotice("Magia resolvida pelo motor. "+spell.name+" foi registrada.");
    void narrateCombatOutcome(log);
  }

  function advanceCombatTurn() {
    if (!active || !encounter?.active || aiBusy || active.pendingCheck) return;
    const next = nextLivingTurn(encounter);
    setCampaigns(current => current.map(c => c.id === active.id ? { ...c, combat: next, updatedAt: new Date().toISOString() } : c));
    setAiError("");
  }

  function resetCombat() {
    if (!active) return;
    setCampaigns(current => current.map(c => c.id === active.id ? { ...c, combat: null, updatedAt: new Date().toISOString() } : c));
    setCombatTargetId(""); setPanel("combat"); setAiError("");
  }

  const nav = [
    { id: "journey" as const, label: "Jornada", icon: MessageCircle },
    { id: "character" as const, label: "Personagem", icon: UserRound },
    { id: "inventory" as const, label: "Inventário", icon: Backpack },
    { id: "combat" as const, label: "Combate", icon: Swords },
    { id: "spells" as const, label: "Magias", icon: Sparkles },
    { id: "world" as const, label: "Mundo", icon: Map },
    { id: "settings" as const, label: "Ajustes", icon: Settings }
  ];

  return <main className="app-shell">
    <aside className={mobileMenu ? "sidebar open" : "sidebar"}>
      <div className="brand"><div className="brand-mark">A</div><div><strong>AETHORIA</strong><small>RPG SOLO</small></div><button className="icon-btn close-menu" onClick={() => setMobileMenu(false)}><X size={18}/></button></div>
      <button className="new-campaign" onClick={() => setShowNew(true)} disabled={!aiVerified}><Plus size={17}/> Nova campanha</button>
      <button className="backup-side-btn" onClick={() => backupFileInput.current?.click()} disabled={backupBusy}><Upload size={15}/> {backupBusy ? "Processando backup…" : "Importar backup"}</button>
      <button className="backup-side-btn" onClick={() => void exportActiveCampaignBackup()} disabled={!active || backupBusy}><Download size={15}/> Exportar campanha</button>
      <input ref={backupFileInput} className="backup-file-input" type="file" accept="application/json,.json" onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (file) void importCampaignBackup(file); }} />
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
        {panel === "journey" && <div className="journey">{!aiVerified || !active.setupComplete ? <div className="setup-gate"><p className="eyebrow">PREPARAÇÃO DA CAMPANHA</p><h2>Antes da primeira cena</h2><p>O Aethoria libera o Mestre somente depois que a conexão de IA estiver validada, o protagonista criado e os equipamentos revisados.</p><div className="setup-steps"><div className={!aiVerified ? "setup-step pending" : "setup-step done"}><strong>1. Conexão com a IA</strong><span>{aiVerified ? "Conexão validada nesta sessão" : "Configure e teste a chave de API"}</span><button className="secondary-btn" onClick={() => setPanel("settings")}>Configurar API</button></div><div className={active.character ? "setup-step done" : "setup-step pending"}><strong>2. Criar personagem</strong><span>{active.character ? `${active.character.name} · ${active.character.className}` : "Defina espécie, classe e atributos"}</span><button className="secondary-btn" onClick={() => { beginCharacterEdit(); setPanel("character"); }}> {active.character ? "Revisar personagem" : "Criar personagem"}</button></div><div className={(active.inventory ?? []).length ? "setup-step done" : "setup-step pending"}><strong>3. Preparar inventário</strong><span>{(active.inventory ?? []).length ? `${(active.inventory ?? []).length} tipo(s) de item cadastrado(s)` : "Escolha armas, armaduras e suprimentos"}</span><button className="secondary-btn" onClick={() => setPanel("inventory")}>Organizar itens</button></div></div><button className="primary-btn" onClick={finishPreparation} disabled={!aiVerified || !active.character}>Concluir preparação e iniciar jornada <Sparkles size={16}/></button><small className="setup-note">Você pode voltar e alterar ficha e inventário depois. A IA não poderá editar esses dados sem sua confirmação.</small></div> : !active.openingStarted ? <div className="opening-gate">
            <p className="eyebrow">ANTES DA PRIMEIRA CENA · SUA HISTÓRIA</p>
            <h2>Como sua jornada começa?</h2>
            <p className="opening-intro">O Mestre quer conhecer seu personagem e entender o tipo de aventura que você procura. Não existe uma história certa: suas respostas orientarão a cena inicial, os primeiros encontros e os caminhos que poderão surgir.</p>
            <div className="opening-character"><span>PERSONAGEM</span><strong>{active.character?.name ?? "Aventureiro"} · {active.character?.species ?? "Espécie não definida"} · {active.character?.className ?? "Classe não definida"}</strong></div>
            <label className="opening-field"><span>1. Conte a história do seu personagem</span><small>De onde veio? Como era sua vida antes da aventura? O que marcou seu passado? Pode incluir família, amizades, perdas, segredos, crenças, personalidade ou acontecimentos importantes.</small><textarea className="opening-textarea" value={active.heroStory ?? ""} onChange={e => updateCampaignText("heroStory", e.target.value)} maxLength={3000} rows={6} placeholder="Meu personagem nasceu em... Antes de chegar aqui, ele..." /></label>
            <label className="opening-field"><span>2. O que você quer fazer ou viver em Aethoria?</span><small>Conte seus objetivos e o tipo de experiência que procura. Você pode buscar alguém, explorar terras desconhecidas, enriquecer, proteger uma pessoa, descobrir um mistério, conquistar influência ou simplesmente descobrir o que acontece.</small><textarea className="opening-textarea" value={active.playerIntent ?? ""} onChange={e => updateCampaignText("playerIntent", e.target.value)} maxLength={2000} rows={4} placeholder="Quero começar tentando... Gostaria que a aventura tivesse..." /></label>
            <div className="opening-footer"><span>{(active.heroStory ?? "").length}/3000 · {(active.playerIntent ?? "").length}/2000 caracteres</span><button className="primary-btn" onClick={() => void beginAdventure()} disabled={aiBusy || !(active.heroStory ?? "").trim() || !(active.playerIntent ?? "").trim()}>{aiBusy ? "O Mestre está preparando sua entrada…" : "O Mestre, comece minha aventura"} <Sparkles size={16}/></button></div>
            {aiError && <p className="composer-error">{aiError}</p>}
            <small className="setup-note">Suas respostas ficam salvas nesta campanha. Você continuará livre para mudar de objetivo e tomar qualquer decisão durante o jogo.</small>
          </div> : <><div className="story-heading"><div><p className="eyebrow">CAPÍTULO I · O COMEÇO</p><h2>{active.name}</h2></div><span className="chapter-tag">AETHORIA</span></div>
          <details className="campaign-memory"><summary><span>MEMÓRIA DA CAMPANHA</span><strong>{(active.memory ?? []).length} registros persistentes</strong></summary>{(active.memory ?? []).length ? <div className="campaign-memory-list">{(active.memory ?? []).slice(0, 12).map(entry => <article className="campaign-memory-entry" key={entry.id}><div><span>{MEMORY_CATEGORY_LABELS[entry.category]} · {entry.certainty === "confirmed" ? "Confirmado" : entry.certainty === "rumor" ? "Rumor" : entry.certainty === "belief" ? "Crença" : "Não verificado"} · {entry.resolved ? "Encerrado" : "Ativo"}</span><strong>{entry.name}</strong></div><p>{entry.summary}</p>{entry.npcDetails?.length ? <div className="npc-memory-details">{entry.npcDetails.map((detail, detailIndex) => <div className="npc-memory-detail" key={detail.aspect + detailIndex}><strong>{NPC_DETAIL_LABELS[detail.aspect] ?? detail.aspect}</strong><span>{detail.value}</span><small>{detail.certainty === "confirmed" ? "Confirmado" : detail.certainty === "rumor" ? "Rumor" : detail.certainty === "belief" ? "Crença" : "Não verificado"} · Conhecido por: {detail.knownBy}</small></div>)}</div> : null}<small>Conhecido por: {entry.knownBy}</small></article>)}</div> : <p className="campaign-memory-empty">Ainda não há registros. O Mestre irá guardar personagens, lugares, missões, relações e acontecimentos relevantes à medida que a campanha avançar.</p>}</details>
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
            {active.character.deathSaves?.dead && <p className="composer-error">Este personagem morreu. Ele não pode recuperar PV com descanso ou poções.</p>}
            {active.character.deathSaves?.stable && <p className="settings-success">Estabilizado: inconsciente com 0 PV. Receber cura recupera a consciência.</p>}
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

        {panel === "combat" && <div className="combat-page">
          {!active?.character ? <div className="placeholder-panel"><Swords size={30}/><h2>Combate</h2><p>Crie um personagem antes de iniciar um encontro.</p></div> : !encounter?.active ? <section className="combat-setup">
            <div className="world-heading"><div><p className="eyebrow">MOTOR DE REGRAS · D&D 5e</p><h2>Preparar encontro</h2><p>Cadastre os dados dos inimigos com base na ficha ou na aventura. O aplicativo não inventa CA, PV ou bônus adversários.</p></div><span className="world-year">NÍVEL {active.character.level}</span></div>
            {encounter?.combatants.some(item => item.side === "hero") && <div className="combat-result-note"><strong>Encontro anterior encerrado.</strong><span>Descarte-o antes de cadastrar outro.</span><button className="secondary-btn" onClick={resetCombat}>Novo encontro</button></div>}
            {!encounter?.combatants.some(item => item.side === "hero") && <>
            <div className="combat-form-grid">
              <label className="field">Nome do inimigo<input value={combatEnemyName} onChange={e => setCombatEnemyName(e.target.value)} maxLength={50} placeholder="Ex.: Bandido"/></label>
              <label className="field">Classe de Armadura<input type="number" min="1" max="40" value={combatEnemyAC} onChange={e => setCombatEnemyAC(e.target.value)}/></label>
              <label className="field">Pontos de vida<input type="number" min="1" max="10000" value={combatEnemyHP} onChange={e => setCombatEnemyHP(e.target.value)}/></label>
              <label className="field">Modificador de iniciativa<input type="number" min="-10" max="20" value={combatEnemyInitiative} onChange={e => setCombatEnemyInitiative(e.target.value)}/></label>
              <label className="field">Bônus de ataque (opcional)<input type="number" min="-10" max="30" value={combatEnemyAttackBonus} onChange={e => setCombatEnemyAttackBonus(e.target.value)} placeholder="Ex.: +4"/></label>
              <label className="field">Dano do ataque (opcional)<input value={combatEnemyDamage} onChange={e => setCombatEnemyDamage(e.target.value)} maxLength={24} placeholder="Ex.: 1d6+2"/></label>
            </div>
            <p className="combat-note">Bônus e dano inimigos precisam ser informados juntos. Sem esses dados, o inimigo entra na iniciativa, mas o ataque dele não será calculado automaticamente. No momento, a arma do personagem usa a primeira expressão de dano cadastrada; o modo versátil será acrescentado depois.</p>
            <button className="secondary-btn" onClick={addCombatEnemy} disabled={!combatEnemyName.trim()}><Plus size={16}/> Adicionar inimigo</button>
            <div className="combat-enemy-list">
              <div className="inventory-section-title"><h3>Inimigos do encontro</h3><small>{(encounter?.combatants ?? []).filter(item => item.side === "enemy").length} cadastrado(s)</small></div>
              {(encounter?.combatants ?? []).filter(item => item.side === "enemy").map(enemy => <article className="combatant-row" key={enemy.id}><div><strong>{enemy.name}</strong><small>CA {enemy.ac} · {enemy.maxHp} PV · iniciativa {signed(enemy.initiativeModifier)}{enemy.attackBonus !== undefined ? " · ataque " + signed(enemy.attackBonus) + " · dano " + enemy.damage : " · sem ataque automático"}</small></div><button className="remove-item-btn" onClick={() => removeCombatEnemy(enemy.id)} aria-label={"Remover " + enemy.name}><X size={15}/></button></article>)}
              {!(encounter?.combatants ?? []).some(item => item.side === "enemy") && <p className="muted">Nenhum inimigo cadastrado.</p>}
            </div>
            <button className="primary-btn" onClick={startCombat} disabled={!(encounter?.combatants ?? []).some(item => item.side === "enemy") || aiBusy || !!active.pendingCheck}><Swords size={16}/> Rolar iniciativa e começar</button>
            </>}
          </section> : <div className="combat-active">
            <div className="world-heading"><div><p className="eyebrow">ENCONTRO EM ANDAMENTO</p><h2>Combate · Rodada {encounter.round}</h2><p>Turno atual: <strong>{currentCombatant?.name ?? "—"}</strong></p></div><span className="world-year">{encounter.actionUsed ? "AÇÃO REALIZADA" : "AÇÃO DISPONÍVEL"}</span></div>
            <section className="combat-order">
              <div className="inventory-section-title"><h3>Ordem de iniciativa</h3><small>Maior resultado age primeiro</small></div>
              {encounter.combatants.map((combatant,index) => <article className={index === encounter.turnIndex ? "combatant-row current" : "combatant-row"} key={combatant.id}>
                <div><strong>{combatant.name}{combatant.side === "hero" ? " · Personagem" : ""}</strong><small>Iniciativa {combatant.initiative} · CA {combatant.ac} · {combatant.currentHp}/{combatant.maxHp} PV{combatant.currentHp <= 0 ? " · derrotado" : ""}</small></div><span className="combat-side">{combatant.currentHp <= 0 ? "0 PV" : index === encounter.turnIndex ? "Turno" : combatant.side === "hero" ? "Aliado" : "Inimigo"}</span>
              </article>)}
            </section>
            {currentCombatant?.side === "hero" && currentCombatant.currentHp > 0 && <section className="combat-actions">
              <h3>Turno de {active.character.name}</h3>
              {equippedWeapons.length ? <>
                <label className="field">Arma equipada<select value={selectedCombatWeapon?.id ?? ""} onChange={e => setCombatWeaponId(e.target.value)}>{equippedWeapons.map(weapon => <option key={weapon.id} value={weapon.id}>{weapon.name} · {weapon.damage}</option>)}</select></label>
                <label className="field">Alvo<select value={selectedCombatTargetId} onChange={e => setCombatTargetId(e.target.value)}>{livingCombatEnemies.map(enemy => <option key={enemy.id} value={enemy.id}>{enemy.name} · CA {enemy.ac} · {enemy.currentHp} PV</option>)}</select></label>
                {selectedCombatWeapon && <p className="combat-note">Ataque: d20 + {isWeaponProficient(active.character.className, selectedCombatWeapon.name) ? "proficiência (+" + proficiencyBonus(active.character.level) + ")" : "0 (sem proficiência cadastrada para esta arma e classe)"} + modificador de {selectedCombatWeapon.weaponAbility?.includes("Destreza") ? "Destreza ou Força" : "Força"}. No crítico, os dados da arma são dobrados.</p>}
                <button className="primary-btn" onClick={performCombatAttack} disabled={encounter.actionUsed || aiBusy || !!active.pendingCheck || !selectedCombatTargetId}><Swords size={16}/> Atacar</button>
              </> : <p className="muted">Nenhuma arma equipada com dados de dano. Equipe uma arma no Inventário para atacar pelo motor.</p>}
            </section>}
            {currentCombatant?.side === "hero" && currentCombatant.currentHp > 0 && combatSpells.length > 0 && <section className="combat-actions combat-spell-actions">
              <h3>Conjuração em combate</h3>
              <label className="field">Magia<select value={selectedCombatSpell?.id ?? ""} onChange={e => { const next=SPELLS.find(spell=>spell.id===e.target.value); setCombatSpellId(e.target.value); if(next) setCombatSpellSlotLevel(String(Math.max(1,next.level))); }}>
                {combatSpells.map(spell => <option key={spell.id} value={spell.id}>{spell.name} · {spell.level===0?"Truque":"Círculo "+spell.level} · {spell.castingTime}</option>)}
              </select></label>
              {selectedCombatSpell && <>
                <p className="combat-note">{selectedCombatSpell.description}</p>
                {selectedCombatSpell.level > 0 && <label className="field">Espaço usado<select value={String(selectedCombatSpellSlot)} onChange={e=>setCombatSpellSlotLevel(e.target.value)}>{selectedSpellSlotOptions.map(level=><option key={level} value={level}>Círculo {level} · {spellSlots(active.character!.className,active.character!.level,level)-(active.spellSlotsUsed?.[String(level)]??0)} disponível(is)</option>)}</select></label>}
                {selectedCombatSpell.combatEffect?.kind === "save" && <label className="field">Bônus de salvaguarda do alvo ({abilityLabel(selectedCombatSpell.combatEffect.saveAbility)})<input type="number" min="-10" max="30" value={combatSaveBonus} onChange={e=>setCombatSaveBonus(e.target.value)} placeholder="Informe o modificador da ficha inimiga"/></label>}
                {selectedCombatSpell.combatEffect?.kind === "healing"
                  ? <p className="combat-note">Alvo: {active.character.name}. A cura respeita o máximo de pontos de vida.</p>
                  : <label className="field">Alvo<select value={selectedCombatTargetId} onChange={e=>setCombatTargetId(e.target.value)}>{livingCombatEnemies.map(enemy=><option key={enemy.id} value={enemy.id}>{enemy.name} · CA {enemy.ac} · {enemy.currentHp} PV</option>)}</select></label>}
                <p className="combat-note">CD de magia: {8+proficiencyBonus(active.character.level)+abilityModifier(active.character.scores[spellcastingAbility(active.character.className) ?? "inteligencia"])} · Ataque mágico: +{proficiencyBonus(active.character.level)+abilityModifier(active.character.scores[spellcastingAbility(active.character.className) ?? "inteligencia"])}. {selectedSpellIsBonusAction?"Consome ação bônus.":"Consome ação principal."} Críticos dobram os dados de ataques mágicos; salvaguardas e cura são calculadas pelo motor.</p>
                <button className="primary-btn" onClick={castCombatSpell} disabled={aiBusy || !!active.pendingCheck || (selectedSpellIsBonusAction ? !!encounter.bonusActionUsed : encounter.actionUsed) || (selectedCombatSpell.level>0 && !selectedSpellSlotOptions.length) || (selectedCombatSpell.combatEffect?.kind!=="healing" && !selectedCombatTargetId) || (selectedCombatSpell.combatEffect?.kind==="save" && (combatSaveBonus.trim()==="" || !Number.isInteger(Number(combatSaveBonus)) || Number(combatSaveBonus)<-10 || Number(combatSaveBonus)>30))}><Sparkles size={16}/> Conjurar magia</button>
              </>}
            </section>}
            {currentCombatant?.side === "hero" && currentCombatant.currentHp <= 0 && currentCombatant.dying && <section className="combat-actions death-save-panel">
              <h3>À beira da morte</h3>
              <p className="combat-note">Seu personagem está inconsciente com 0 PV. No início de cada turno, faça uma salvaguarda contra a morte: resultado 10 ou mais conta como sucesso; 9 ou menos conta como falha. Três sucessos estabilizam; três falhas causam a morte. Um 20 natural recupera 1 PV; um 1 natural conta como duas falhas.</p>
              <div className="death-save-track"><span>Sucessos: {active.character.deathSaves?.successes ?? 0}/3</span><span>Falhas: {active.character.deathSaves?.failures ?? 0}/3</span></div>
              <button className="primary-btn" onClick={performDeathSave} disabled={encounter.actionUsed || aiBusy || !!active.pendingCheck}><Dices size={16}/> Rolar salvaguarda contra a morte</button>
              {encounter.actionUsed && <small className="combat-note">Salvaguarda deste turno concluída. Encerre o turno para avançar.</small>}
            </section>}
            {currentCombatant?.side === "hero" && currentCombatant.currentHp > 0 && availableHealingPotions.length > 0 && <section className="combat-actions">
              <h3>Consumível de combate</h3>
              <p className="combat-note">Poção de cura: recupera 2d4 + 2 PV e consome a ação principal.</p>
              <button className="secondary-btn" onClick={useCombatHealingPotion} disabled={encounter.actionUsed || aiBusy || !!active.pendingCheck}><Heart size={16}/> Beber poção de cura (Ação)</button>
            </section>}
            {currentCombatant?.side === "enemy" && <section className="combat-actions"><h3>Turno de {currentCombatant.name}</h3><p className="combat-note">O ataque automático usa apenas os valores cadastrados para este inimigo.</p><button className="primary-btn" onClick={performEnemyAttack} disabled={encounter.actionUsed || aiBusy || !!active.pendingCheck || currentCombatant.attackBonus === undefined || !currentCombatant.damage}><Swords size={16}/> Resolver ataque inimigo</button></section>}
            <div className="combat-turn-actions"><button className="secondary-btn" onClick={advanceCombatTurn} disabled={aiBusy || !!active.pendingCheck}>Encerrar turno</button><button className="secondary-btn" onClick={resetCombat} disabled={aiBusy}>Encerrar encontro</button></div>
            {active.pendingCheck && <p className="combat-note">O Mestre solicitou um teste pendente. Resolva-o na Jornada antes de continuar o combate.</p>}
          </div>}
          {aiError && <p className="composer-error">{aiError}</p>}
          {aiNotice && <p className="settings-success">{aiNotice}</p>}
        </div>}
        {panel === "spells" && <div className="spells-page">{!active.character ? <div className="placeholder-panel"><Sparkles size={30}/><h2>Grimório</h2><p>Crie um personagem para consultar e preparar magias.</p></div> : <><div className="world-heading"><div><p className="eyebrow">A TRAMA · CONJURAÇÃO</p><h2>Grimório e magias</h2><p>Aprenda apenas magias compatíveis com sua classe e nível. Truques não consomem espaços; magias de círculo consomem espaços ao conjurar.</p></div><span className="world-year">NÍVEL {active.character.level}</span></div><div className="spell-stats"><div><span>ATRIBUTO DE CONJURAÇÃO</span><strong>{spellcastingAbility(active.character.className) ? abilityLabel(spellcastingAbility(active.character.className)!) : "Sem conjuração"}</strong></div><div><span>CD DE MAGIA</span><strong>{spellcastingAbility(active.character.className) ? 8 + proficiencyBonus(active.character.level) + abilityModifier(active.character.scores[spellcastingAbility(active.character.className)!]) : "—"}</strong></div><div><span>BÔNUS DE ATAQUE</span><strong>{spellcastingAbility(active.character.className) ? signed(proficiencyBonus(active.character.level) + abilityModifier(active.character.scores[spellcastingAbility(active.character.className)!])) : "—"}</strong></div></div>{!spellcastingAbility(active.character.className) && <p className="composer-error">Esta classe ainda não possui conjuração no nível atual. Multiclasse e subclasses serão adicionadas em etapa posterior.</p>}<section className="spell-section"><div className="inventory-section-title"><h3>Minhas magias</h3><small>{(active.spellbook ?? []).length} conhecidas/preparadas</small></div>{!(active.spellbook ?? []).length ? <p className="muted">Nenhuma magia adicionada. Escolha no catálogo abaixo.</p> : <div className="spell-list">{(active.spellbook ?? []).map(id => SPELLS.find(s => s.id === id)).filter(Boolean).map(spell => {const item=spell!;const used=active.spellSlotsUsed?.[String(item.level)] ?? 0;const slots=spellSlots(active.character!.className,active.character!.level,item.level);return <article className="spell-card" key={item.id}><div><span className="world-category">{item.level===0?"TRUQUE":`CÍRCULO ${item.level}`} · {item.school}</span><h3>{item.name}</h3><p>{item.description}</p><small>{item.castingTime} · {item.range}{item.concentration?" · Concentração":""}</small></div><button className="secondary-btn" onClick={()=>void castSpell(item.id)} disabled={!spellcastingAbility(active.character!.className)||(item.level>0&&used>=slots)}>Conjurar {item.level>0?`(${Math.max(0,slots-used)}/${slots})`:""}</button></article>;})}</div>}</section><section className="spell-section"><div className="inventory-section-title"><h3>Catálogo compatível</h3><small>Magias iniciais de referência D&D 5e</small></div><div className="spell-list">{SPELLS.filter(s=>canLearnSpell(active.character!.className,active.character!.level,s)&&!(active.spellbook??[]).includes(s.id)).map(spell=><article className="spell-card" key={spell.id}><div><span className="world-category">{spell.level===0?"TRUQUE":`CÍRCULO ${spell.level}`} · {spell.school}</span><h3>{spell.name}</h3><p>{spell.description}</p><small>{spell.castingTime} · {spell.range}{spell.concentration?" · Concentração":""}</small></div><button className="secondary-btn" onClick={()=>learnSpell(spell.id)}>Aprender</button></article>)}</div></section><label className="field">Alvo ou intenção da conjuração<input value={spellTarget} onChange={e=>setSpellTarget(e.target.value)} placeholder="Ex.: o guarda ferido diante de mim"/></label><p className="inventory-footnote">Este grimório controla aprendizado e gasto de espaços. No combate, Raio de Fogo, Chama Sagrada, Curar Ferimentos, Palavra Curativa, Mísseis Mágicos e Onda Trovejante já possuem resolução mecânica de ataque, salvaguarda, dano ou cura. Concentração, componentes, alcance tático e reações ainda precisam de integração específica.</p></>}</div>}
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
