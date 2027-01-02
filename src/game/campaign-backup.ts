import type { AbilityKey } from "./character";

const FORMAT = "aethoria-campaign-backup";
const VERSION = 1;
const ABILITIES: AbilityKey[] = ["forca", "destreza", "constituicao", "inteligencia", "sabedoria", "carisma"];
const MEMORY_CATEGORIES = ["npc", "location", "faction", "quest", "event", "relationship", "promise", "clue"];
const MEMORY_CERTAINTIES = ["confirmed", "rumor", "belief", "unverified"];

export type ParsedCampaignBackup = {
  campaign: Record<string, unknown>;
  images: Record<string, string>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function requiredString(value: unknown, field: string, maxLength = 20000): string {
  if (typeof value !== "string" || !value.trim() || value.length > maxLength) {
    throw new Error("O backup contém um campo inválido: " + field + ".");
  }
  return value;
}

function optionalNumber(value: unknown, field: string, min: number, max: number): void {
  if (value !== undefined && (!Number.isFinite(value) || (value as number) < min || (value as number) > max)) {
    throw new Error("O backup contém um valor numérico inválido: " + field + ".");
  }
}

function validateScores(value: unknown, field: string): void {
  if (!isRecord(value)) throw new Error("A ficha do personagem está incompleta (" + field + ").");
  for (const ability of ABILITIES) {
    if (!Number.isInteger(value[ability]) || (value[ability] as number) < 1 || (value[ability] as number) > 30) {
      throw new Error("A ficha contém um atributo inválido (" + ability + ").");
    }
  }
}

function validateCharacter(value: unknown): void {
  if (value === null || value === undefined) return;
  if (!isRecord(value)) throw new Error("A ficha do personagem no backup é inválida.");
  for (const key of ["id", "name", "species", "className", "background", "alignment", "createdAt"]) {
    requiredString(value[key], "personagem." + key, 300);
  }
  if (!Number.isInteger(value.level) || (value.level as number) < 1 || (value.level as number) > 20) {
    throw new Error("O nível do personagem no backup é inválido.");
  }
  validateScores(value.scores, "atributos atuais");
  validateScores(value.baseScores, "atributos-base");
  if (!ABILITIES.includes(value.bonusPrimary as AbilityKey) || !ABILITIES.includes(value.bonusSecondary as AbilityKey)) {
    throw new Error("Os bônus de origem do personagem são inválidos.");
  }
  for (const key of ["xp", "currentHp", "maxHp", "hitDiceUsed", "asiChoicesDue"]) {
    optionalNumber(value[key], "personagem." + key, 0, 10000000);
  }
  if (value.deathSaves !== undefined) {
    if (!isRecord(value.deathSaves) ||
      !Number.isInteger(value.deathSaves.successes) || (value.deathSaves.successes as number) < 0 ||
      !Number.isInteger(value.deathSaves.failures) || (value.deathSaves.failures as number) < 0 ||
      typeof value.deathSaves.stable !== "boolean" || typeof value.deathSaves.dead !== "boolean") {
      throw new Error("Os dados de salvaguarda contra a morte estão inválidos.");
    }
  }
  if (value.asiBonuses !== undefined) validateScores(value.asiBonuses, "bônus de atributos");
}

function validateInventory(value: unknown): void {
  if (value === undefined) return;
  if (!Array.isArray(value) || value.length > 1000) throw new Error("A lista de inventário do backup é inválida.");
  for (const [index, item] of value.entries()) {
    if (!isRecord(item)) throw new Error("Há um item inválido no inventário (posição " + (index + 1) + ").");
    for (const key of ["id", "name", "category", "description"]) requiredString(item[key], "inventário." + key, 1000);
    if (!Number.isInteger(item.quantity) || (item.quantity as number) < 1 || (item.quantity as number) > 999 ||
      !Number.isFinite(item.weight) || (item.weight as number) < 0 || (item.weight as number) > 10000 ||
      typeof item.equipped !== "boolean") {
      throw new Error("O item " + String(item.name) + " possui quantidade, peso ou equipamento inválido.");
    }
    for (const key of ["armorBase", "dexCap", "acBonus"]) optionalNumber(item[key], "inventário." + key, -100, 1000);
    for (const key of ["damage", "weaponAbility", "properties"]) {
      if (item[key] !== undefined && typeof item[key] !== "string") throw new Error("O item " + String(item.name) + " contém dados inválidos.");
    }
  }
}

function validateMemory(value: unknown): void {
  if (value === undefined) return;
  if (!Array.isArray(value) || value.length > 80) throw new Error("A memória da campanha está inválida.");
  for (const entry of value) {
    if (!isRecord(entry) ||
      typeof entry.id !== "string" || typeof entry.name !== "string" || typeof entry.summary !== "string" ||
      !MEMORY_CATEGORIES.includes(String(entry.category)) ||
      !MEMORY_CERTAINTIES.includes(String(entry.certainty)) ||
      typeof entry.knownBy !== "string" || typeof entry.resolved !== "boolean" || typeof entry.updatedAt !== "string") {
      throw new Error("Um registro da memória da campanha está incompleto.");
    }
  }
}

function validateCombat(value: unknown): void {
  if (value === undefined || value === null) return;
  if (!isRecord(value) || typeof value.active !== "boolean" ||
    !Number.isInteger(value.round) || (value.round as number) < 1 ||
    !Number.isInteger(value.turnIndex) || !Array.isArray(value.combatants) || value.combatants.length > 50 ||
    typeof value.actionUsed !== "boolean") {
    throw new Error("O estado do combate salvo no backup é inválido.");
  }
  if (value.combatants.length && ((value.turnIndex as number) < 0 || (value.turnIndex as number) >= value.combatants.length)) {
    throw new Error("A ordem de turnos do combate está inválida.");
  }
  for (const combatant of value.combatants) {
    if (!isRecord(combatant) ||
      typeof combatant.id !== "string" || typeof combatant.name !== "string" ||
      (combatant.side !== "hero" && combatant.side !== "enemy") ||
      !Number.isFinite(combatant.currentHp) || !Number.isFinite(combatant.maxHp) ||
      !Number.isFinite(combatant.ac) || !Number.isFinite(combatant.initiative) ||
      !Number.isFinite(combatant.initiativeModifier)) {
      throw new Error("Um participante do combate está inválido no backup.");
    }
  }
}

export function parseCampaignBackup(value: unknown): ParsedCampaignBackup {
  if (!isRecord(value) || value.format !== FORMAT || value.version !== VERSION) {
    throw new Error("Este arquivo não é um backup compatível do Aethoria (formato ou versão desconhecidos).");
  }
  if (!isRecord(value.campaign)) throw new Error("O backup não contém uma campanha válida.");
  const campaign = value.campaign;
  requiredString(campaign.id, "campanha.id", 120);
  requiredString(campaign.name, "campanha.name", 100);
  requiredString(campaign.updatedAt, "campanha.updatedAt", 80);
  if (!Array.isArray(campaign.messages) || campaign.messages.length > 10000) {
    throw new Error("O histórico da campanha está inválido ou excede o limite permitido.");
  }
  for (const message of campaign.messages) {
    if (!isRecord(message) || !["master", "player", "roll"].includes(String(message.role))) {
      throw new Error("O histórico contém uma mensagem inválida.");
    }
    requiredString(message.text, "mensagem.text", 30000);
    if (message.imageId !== undefined && typeof message.imageId !== "string") {
      throw new Error("Uma referência de imagem no histórico é inválida.");
    }
  }
  validateCharacter(campaign.character);
  validateInventory(campaign.inventory);
  validateMemory(campaign.memory);
  validateCombat(campaign.combat);
  if (campaign.currency !== undefined) {
    if (!isRecord(campaign.currency)) throw new Error("O saldo de moedas do backup é inválido.");
    for (const coin of ["pc", "pp", "po"]) optionalNumber(campaign.currency[coin], "moedas." + coin, 0, 1000000000);
  }
  if (campaign.spellbook !== undefined && (!Array.isArray(campaign.spellbook) || campaign.spellbook.some(item => typeof item !== "string") || campaign.spellbook.length > 500)) {
    throw new Error("O grimório do backup é inválido.");
  }
  if (campaign.spellSlotsUsed !== undefined) {
    if (!isRecord(campaign.spellSlotsUsed)) throw new Error("Os espaços de magia do backup são inválidos.");
    for (const [level, used] of Object.entries(campaign.spellSlotsUsed)) {
      if (!/^([1-9])$/.test(level) || !Number.isInteger(used) || (used as number) < 0 || (used as number) > 100) {
        throw new Error("Um espaço de magia registrado no backup é inválido.");
      }
    }
  }
  if (campaign.pendingCheck !== undefined && campaign.pendingCheck !== null) {
    const check = campaign.pendingCheck;
    if (!isRecord(check) || !ABILITIES.includes(check.ability as AbilityKey) ||
      !Number.isInteger(check.dc) || (check.dc as number) < 5 || (check.dc as number) > 30 ||
      typeof check.reason !== "string") throw new Error("O teste pendente da campanha é inválido.");
  }
  for (const key of ["setupComplete", "openingStarted"]) {
    if (campaign[key] !== undefined && typeof campaign[key] !== "boolean") throw new Error("O estado de preparação da campanha é inválido.");
  }
  for (const key of ["heroStory", "playerIntent", "portraitId"]) {
    if (campaign[key] !== undefined && typeof campaign[key] !== "string") throw new Error("Um campo de configuração da campanha é inválido.");
  }

  if (!isRecord(value.images)) throw new Error("O pacote de imagens do backup está inválido.");
  const images: Record<string, string> = {};
  let totalBytes = 0;
  const entries = Object.entries(value.images);
  if (entries.length > 100) throw new Error("O backup contém imagens demais.");
  for (const [id, dataUrl] of entries) {
    if (!/^[a-zA-Z0-9_-]{1,120}$/.test(id) || typeof dataUrl !== "string" ||
      !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=\r\n]+$/.test(dataUrl)) {
      throw new Error("Uma imagem do backup está inválida.");
    }
    totalBytes += Math.floor(dataUrl.length * 0.75);
    if (totalBytes > 80 * 1024 * 1024) throw new Error("O backup excede o limite de 80 MB em imagens.");
    images[id] = dataUrl;
  }
  return { campaign, images };
}

export const CAMPAIGN_BACKUP_FORMAT = FORMAT;
export const CAMPAIGN_BACKUP_VERSION = VERSION;
