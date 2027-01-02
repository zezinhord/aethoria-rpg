export type CampaignMemoryCategory =
  | "npc"
  | "location"
  | "faction"
  | "quest"
  | "event"
  | "relationship"
  | "promise"
  | "clue";

export type CampaignMemoryCertainty = "confirmed" | "rumor" | "belief" | "unverified";

export type CampaignNpcDetail = {
  aspect: "appearance" | "personality" | "voice" | "motivation" | "goal" | "affiliation" | "relationship" | "knowledge" | "status" | "lastSeen";
  value: string;
  certainty: CampaignMemoryCertainty;
  knownBy: string;
};

export type CampaignMemoryEntry = {
  id: string;
  category: CampaignMemoryCategory;
  name: string;
  summary: string;
  certainty: CampaignMemoryCertainty;
  knownBy: string;
  resolved: boolean;
  updatedAt: string;
  npcDetails?: CampaignNpcDetail[];
};

export type CampaignMemoryUpdate = {
  action: "upsert" | "resolve";
  category: CampaignMemoryCategory;
  name: string;
  summary: string;
  certainty: CampaignMemoryCertainty;
  knownBy: string;
  npcDetails?: CampaignNpcDetail[];
};

const CATEGORIES: CampaignMemoryCategory[] = [
  "npc", "location", "faction", "quest", "event", "relationship", "promise", "clue"
];
const CERTAINTIES: CampaignMemoryCertainty[] = ["confirmed", "rumor", "belief", "unverified"];
const NPC_ASPECTS: CampaignNpcDetail["aspect"][] = ["appearance", "personality", "voice", "motivation", "goal", "affiliation", "relationship", "knowledge", "status", "lastSeen"];

function cleanText(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, maxLength) : "";
}

function memoryKey(category: CampaignMemoryCategory, name: string): string {
  const normalized = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().trim();
  return category + ":" + normalized.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function readNpcDetails(value: unknown): CampaignNpcDetail[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const details: CampaignNpcDetail[] = [];
  for (const raw of value.slice(0, 10)) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const aspect = item.aspect;
    const certainty = item.certainty;
    const detailValue = cleanText(item.value, 500);
    const knownBy = cleanText(item.knownBy, 160) || "desconhecido";
    if (typeof aspect !== "string" || !NPC_ASPECTS.includes(aspect as CampaignNpcDetail["aspect"]) ||
      typeof certainty !== "string" || !CERTAINTIES.includes(certainty as CampaignMemoryCertainty) || !detailValue) continue;
    details.push({ aspect: aspect as CampaignNpcDetail["aspect"], value: detailValue, certainty: certainty as CampaignMemoryCertainty, knownBy });
  }
  return details.length ? details : undefined;
}

export function readCampaignMemoryUpdates(value: unknown): CampaignMemoryUpdate[] {
  if (!Array.isArray(value)) return [];
  const updates: CampaignMemoryUpdate[] = [];
  for (const raw of value.slice(0, 8)) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const category = item.category;
    const certainty = item.certainty;
    const action = item.action;
    const name = cleanText(item.name, 100);
    const summary = cleanText(item.summary, 600);
    const knownBy = cleanText(item.knownBy, 160) || "desconhecido";
    if (
      typeof category !== "string" || !CATEGORIES.includes(category as CampaignMemoryCategory) ||
      typeof certainty !== "string" || !CERTAINTIES.includes(certainty as CampaignMemoryCertainty) ||
      (action !== "upsert" && action !== "resolve") ||
      !name || !summary
    ) continue;
    updates.push({
      action,
      category: category as CampaignMemoryCategory,
      name,
      summary,
      certainty: certainty as CampaignMemoryCertainty,
      knownBy,
      npcDetails: category === "npc" ? readNpcDetails(item.npcDetails) : undefined
    });
  }
  return updates;
}

export function applyCampaignMemoryUpdates(
  current: CampaignMemoryEntry[] | undefined,
  updates: CampaignMemoryUpdate[],
  timestamp = new Date().toISOString()
): CampaignMemoryEntry[] {
  const entries = [...(Array.isArray(current) ? current : [])];
  for (const update of updates) {
    const key = memoryKey(update.category, update.name);
    const index = entries.findIndex(entry => memoryKey(entry.category, entry.name) === key);
    if (update.action === "resolve") {
      if (index >= 0) entries[index] = { ...entries[index], resolved: true, summary: update.summary, certainty: update.certainty, knownBy: update.knownBy, updatedAt: timestamp };
      continue;
    }
    const incomingDetails = update.npcDetails ?? [];
    const existingDetails = index >= 0 ? (entries[index].npcDetails ?? []) : [];
    const mergedDetails = update.category === "npc"
      ? [...existingDetails.filter(detail => !incomingDetails.some(nextDetail => nextDetail.aspect === detail.aspect)), ...incomingDetails].slice(-10)
      : undefined;
    const next: CampaignMemoryEntry = {
      id: index >= 0 ? entries[index].id : "memory-" + key,
      category: update.category,
      name: update.name,
      summary: update.summary,
      certainty: update.certainty,
      knownBy: update.knownBy,
      resolved: false,
      updatedAt: timestamp,
      npcDetails: mergedDetails
    };
    if (index >= 0) entries[index] = next;
    else entries.push(next);
  }
  return entries
    .filter(entry => entry && typeof entry.name === "string" && typeof entry.summary === "string")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 80);
}

export function formatCampaignMemory(memory: CampaignMemoryEntry[] | undefined): string {
  if (!Array.isArray(memory) || !memory.length) return "Ainda não há registros estruturados. Registre apenas fatos duradouros quando surgirem.";
  return memory.slice(0, 60).map(entry => {
    const certainty = entry.certainty === "confirmed" ? "confirmado" : entry.certainty === "rumor" ? "rumor" : entry.certainty === "belief" ? "crença" : "não verificado";
    const status = entry.resolved ? "resolvido" : "ativo";
    const details = entry.npcDetails?.length ? " | Perfil: " + entry.npcDetails.map(detail => `${detail.aspect} [${detail.certainty}; conhecido por: ${detail.knownBy}]: ${detail.value}`).join("; ") : "";
    return `[${entry.category.toUpperCase()} · ${certainty} · ${status} · Conhecido por: ${entry.knownBy}] ${entry.name}: ${entry.summary}${details}`;
  }).join("\n").slice(0, 10000);
}
