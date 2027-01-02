export type CombatantSide = "hero" | "enemy";

export type Combatant = {
  id: string;
  name: string;
  side: CombatantSide;
  currentHp: number;
  maxHp: number;
  ac: number;
  initiative: number;
  initiativeModifier: number;
  initiativeDie?: number;
  dying?: boolean;
  stable?: boolean;
  dead?: boolean;
  attackBonus?: number;
  damage?: string;
};

export type CombatEncounter = {
  active: boolean;
  round: number;
  turnIndex: number;
  actionUsed: boolean;
  bonusActionUsed?: boolean;
  combatants: Combatant[];
};

export type AttackResult = {
  d20: number;
  bonus: number;
  total: number;
  targetAC: number;
  hit: boolean;
  critical: boolean;
  naturalOne: boolean;
};

export type DamageResult = {
  expression: string;
  dice: number[];
  diceTotal: number;
  flatBonus: number;
  extraModifier: number;
  total: number;
};

export function rollDie(sides: number): number {
  if (!Number.isInteger(sides) || sides < 2 || sides > 1000) {
    throw new Error("Dado inválido.");
  }
  const cryptoApi = globalThis.crypto;
  if (cryptoApi?.getRandomValues) {
    const values = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / sides) * sides;
    let value = 0;
    do {
      cryptoApi.getRandomValues(values);
      value = values[0];
    } while (value >= limit);
    return (value % sides) + 1;
  }
  return Math.floor(Math.random() * sides) + 1;
}

export function rollInitiative(modifier: number): { die: number; total: number } {
  const die = rollDie(20);
  return { die, total: die + modifier };
}

export function resolveAttack(d20: number, bonus: number, targetAC: number): AttackResult {
  const naturalOne = d20 === 1;
  const critical = d20 === 20;
  const total = d20 + bonus;
  return {
    d20,
    bonus,
    total,
    targetAC,
    hit: !naturalOne && (critical || total >= targetAC),
    critical,
    naturalOne
  };
}

export function rollDamage(expression: string, critical = false, extraModifier = 0): DamageResult {
  const match = expression.match(/(\d+)\s*d\s*(\d+)(?:\s*([+-])\s*(\d+))?/i);
  if (!match) throw new Error("O dano precisa conter uma expressão de dados, como 1d8 ou 2d6+2.");
  const baseCount = Number(match[1]);
  const sides = Number(match[2]);
  const flatValue = Number(match[4] ?? 0);
  const flatBonus = match[3] === "-" ? -flatValue : flatValue;
  const count = baseCount * (critical ? 2 : 1);
  if (!Number.isInteger(baseCount) || baseCount < 1 || baseCount > 20 || !Number.isInteger(sides) || sides < 2 || sides > 100) {
    throw new Error("A expressão de dano está fora dos limites aceitos.");
  }
  const dice = Array.from({ length: count }, () => rollDie(sides));
  const diceTotal = dice.reduce((sum, value) => sum + value, 0);
  const total = Math.max(0, diceTotal + flatBonus + extraModifier);
  return { expression, dice, diceTotal, flatBonus, extraModifier, total };
}

export type SavingThrowResult = {
  d20: number;
  bonus: number;
  total: number;
  dc: number;
  success: boolean;
};

export function resolveSavingThrow(d20: number, bonus: number, dc: number): SavingThrowResult {
  if (!Number.isInteger(d20) || d20 < 1 || d20 > 20 || !Number.isInteger(bonus) || !Number.isInteger(dc)) {
    throw new Error("Dados inválidos para a salvaguarda.");
  }
  return { d20, bonus, total: d20 + bonus, dc, success: d20 + bonus >= dc };
}

export function scaleDamageExpression(expression: string, additionalDice: number, additionalFlat = 0): string {
  const match = expression.match(/^(\\d+)\\s*d\\s*(\\d+)(?:\\s*([+-])\\s*(\\d+))?$/i);
  if (!match) throw new Error("Expressão de dano inválida para escalonamento.");
  const count = Number(match[1]) + additionalDice;
  const sides = Number(match[2]);
  const originalFlat = Number(match[4] ?? 0) * (match[3] === "-" ? -1 : 1);
  if (!Number.isInteger(count) || count < 1 || count > 40 || !Number.isInteger(sides) || sides < 2 || sides > 100) {
    throw new Error("Escalonamento de dano fora dos limites permitidos.");
  }
  const flat = originalFlat + additionalFlat;
  return `${count}d${sides}${flat > 0 ? "+" + flat : flat < 0 ? String(flat) : ""}`;
}

export type DeathSaveState = {
  successes: number;
  failures: number;
  stable: boolean;
  dead: boolean;
};

export type DeathSaveResult = {
  d20: number;
  state: DeathSaveState;
  regainedConsciousness: boolean;
};

export function resolveDeathSavingThrow(d20: number, previous: DeathSaveState): DeathSaveResult {
  if (!Number.isInteger(d20) || d20 < 1 || d20 > 20) throw new Error("Resultado de salvaguarda contra morte inválido.");
  if (previous.dead || previous.stable) throw new Error("Este personagem não pode realizar outra salvaguarda contra morte.");
  if (d20 === 20) {
    return { d20, state: { successes: 0, failures: 0, stable: false, dead: false }, regainedConsciousness: true };
  }
  const successes = previous.successes + (d20 >= 10 ? 1 : 0);
  const failures = previous.failures + (d20 === 1 ? 2 : d20 < 10 ? 1 : 0);
  return {
    d20,
    state: {
      successes,
      failures,
      stable: successes >= 3,
      dead: failures >= 3
    },
    regainedConsciousness: false
  };
}

export function nextLivingTurn(encounter: CombatEncounter): CombatEncounter {
  const enemies = encounter.combatants.filter(combatant => combatant.side === "enemy" && combatant.currentHp > 0);
  const hero = encounter.combatants.find(combatant => combatant.side === "hero");
  const heroCanSave = !!hero && hero.currentHp <= 0 && !!hero.dying && !hero.stable && !hero.dead;
  if (!hero || hero.dead || (hero.currentHp <= 0 && !heroCanSave)) {
    return { ...encounter, active: false, actionUsed: false, bonusActionUsed: false };
  }
  if (!enemies.length && !heroCanSave) {
    return { ...encounter, active: false, actionUsed: false, bonusActionUsed: false };
  }
  const ordered = encounter.combatants;
  if (!ordered.length) return { ...encounter, active: false, actionUsed: false, bonusActionUsed: false };
  let index = encounter.turnIndex;
  let round = encounter.round;
  for (let attempts = 0; attempts < ordered.length; attempts += 1) {
    index += 1;
    if (index >= ordered.length) {
      index = 0;
      round += 1;
    }
    const candidate = ordered[index];
    const canAct = candidate.currentHp > 0 || (
      candidate.side === "hero" && candidate.dying === true && candidate.stable !== true && candidate.dead !== true
    );
    if (canAct) {
      return { ...encounter, turnIndex: index, round, actionUsed: false, bonusActionUsed: false };
    }
  }
  if (heroCanSave) {
    return { ...encounter, active: true, turnIndex: encounter.combatants.findIndex(item => item.side === "hero"), round: round + 1, actionUsed: false, bonusActionUsed: false };
  }
  return { ...encounter, active: false, actionUsed: false, bonusActionUsed: false };
}
