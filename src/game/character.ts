export type AbilityKey = "forca" | "destreza" | "constituicao" | "inteligencia" | "sabedoria" | "carisma";
export type AbilityScores = Record<AbilityKey, number>;

export const ABILITIES: { key: AbilityKey; label: string; short: string }[] = [
  { key: "forca", label: "Força", short: "FOR" },
  { key: "destreza", label: "Destreza", short: "DES" },
  { key: "constituicao", label: "Constituição", short: "CON" },
  { key: "inteligencia", label: "Inteligência", short: "INT" },
  { key: "sabedoria", label: "Sabedoria", short: "SAB" },
  { key: "carisma", label: "Carisma", short: "CAR" }
];

export const DEFAULT_SCORES: AbilityScores = {
  forca: 8, destreza: 8, constituicao: 8, inteligencia: 8, sabedoria: 8, carisma: 8
};

export const SPECIES = [
  { name: "Humano", speed: 30, traits: "Versatilidade e adaptação; aprende com facilidade em diferentes sociedades." },
  { name: "Elfo", speed: 30, traits: "Visão no escuro, sentidos aguçados e ancestralidade feérica." },
  { name: "Anão", speed: 25, traits: "Visão no escuro, vigor resistente e familiaridade com trabalhos de pedra." },
  { name: "Halfling", speed: 25, traits: "Pequeno porte, coragem e uma sorte difícil de explicar." },
  { name: "Draconato", speed: 30, traits: "Ancestralidade dracônica, sopro elemental e resistência associada." },
  { name: "Gnomo", speed: 25, traits: "Visão no escuro e curiosidade inventiva." },
  { name: "Orc", speed: 30, traits: "Vigor excepcional, visão no escuro e ímpeto para seguir em frente." },
  { name: "Tiefling", speed: 30, traits: "Legado sobrenatural ligado a pactos e linhagens infernais." },
  { name: "Aasimar", speed: 30, traits: "Herança celestial, energia restauradora e presença luminosa." },
  { name: "Golias", speed: 35, traits: "Porte poderoso e traços herdados de linhagens de gigantes." }
] as const;

export const CLASSES = [
  { name: "Bárbaro", hitDie: 12, saves: ["Força", "Constituição"], role: "Combatente vigoroso que transforma fúria em força." },
  { name: "Bardo", hitDie: 8, saves: ["Destreza", "Carisma"], role: "Artista versátil que combina perícia, inspiração e magia." },
  { name: "Clérigo", hitDie: 8, saves: ["Sabedoria", "Carisma"], role: "Conjurador divino ligado a uma fé, tradição ou princípio." },
  { name: "Druida", hitDie: 8, saves: ["Inteligência", "Sabedoria"], role: "Guardião dos ciclos naturais e da magia primordial." },
  { name: "Guerreiro", hitDie: 10, saves: ["Força", "Constituição"], role: "Especialista em combate e treinamento marcial." },
  { name: "Monge", hitDie: 8, saves: ["Força", "Destreza"], role: "Combatente disciplinado que aperfeiçoa corpo e mente." },
  { name: "Paladino", hitDie: 10, saves: ["Sabedoria", "Carisma"], role: "Combatente juramentado que canaliza convicção em poder." },
  { name: "Patrulheiro", hitDie: 10, saves: ["Força", "Destreza"], role: "Explorador e caçador acostumado a sobreviver em regiões hostis." },
  { name: "Ladino", hitDie: 8, saves: ["Destreza", "Inteligência"], role: "Especialista em precisão, furtividade e exploração." },
  { name: "Feiticeiro", hitDie: 6, saves: ["Constituição", "Carisma"], role: "Conjurador cuja magia nasce de uma fonte inata." },
  { name: "Bruxo", hitDie: 8, saves: ["Sabedoria", "Carisma"], role: "Conjurador que obteve poder por meio de um pacto." },
  { name: "Mago", hitDie: 6, saves: ["Inteligência", "Sabedoria"], role: "Estudioso que domina a magia por pesquisa e técnica." }
] as const;

export const BACKGROUNDS = [
  { name: "Acólito", skills: ["Intuição", "Religião"] },
  { name: "Artesão", skills: ["Intuição", "Persuasão"] },
  { name: "Criminoso", skills: ["Prestidigitação", "Furtividade"] },
  { name: "Erudito", skills: ["Arcanismo", "História"] },
  { name: "Eremita", skills: ["Medicina", "Religião"] },
  { name: "Herói popular", skills: ["Adestrar Animais", "Sobrevivência"] },
  { name: "Marinheiro", skills: ["Acrobacia", "Percepção"] },
  { name: "Nobre", skills: ["História", "Persuasão"] },
  { name: "Órfão", skills: ["Prestidigitação", "Furtividade"] },
  { name: "Soldado", skills: ["Atletismo", "Intimidação"] },
  { name: "Viajante", skills: ["Natureza", "Sobrevivência"] }
] as const;

export type Character = {
  id: string;
  name: string;
  species: string;
  className: string;
  background: string;
  alignment: string;
  level: number;
  xp?: number;
  currentHp?: number;
  maxHp?: number;
  hitDiceUsed?: number;
  asiBonuses?: AbilityScores;
  asiChoicesDue?: number;
  deathSaves?: { successes: number; failures: number; stable: boolean; dead: boolean };
  baseScores: AbilityScores;
  bonusPrimary: AbilityKey;
  bonusSecondary: AbilityKey;
  scores: AbilityScores;
  createdAt: string;
};

export function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function abilityCost(score: number): number {
  if (score <= 13) return Math.max(0, score - 8);
  if (score === 14) return 7;
  if (score === 15) return 9;
  return 99;
}

export function pointsSpent(scores: AbilityScores): number {
  return ABILITIES.reduce((total, ability) => total + abilityCost(scores[ability.key]), 0);
}

export function applyOriginBonuses(base: AbilityScores, primary: AbilityKey, secondary: AbilityKey): AbilityScores {
  return {
    ...base,
    [primary]: base[primary] + 2,
    [secondary]: base[secondary] + 1
  };
}

export function speciesDetails(name: string) {
  return SPECIES.find(item => item.name === name) ?? SPECIES[0];
}

export function classDetails(name: string) {
  return CLASSES.find(item => item.name === name) ?? CLASSES[4];
}

export function backgroundDetails(name: string) {
  return BACKGROUNDS.find(item => item.name === name) ?? BACKGROUNDS[1];
}
