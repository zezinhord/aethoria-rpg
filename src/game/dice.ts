export type RollMode = "automatic" | "manual";
export type AdvantageMode = "normal" | "advantage" | "disadvantage";

export type D20Result = {
  dice: number[];
  selected: number;
};

function randomDie(sides: number): number {
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const value = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / sides) * sides;
    let candidate = 0;
    do {
      crypto.getRandomValues(value);
      candidate = value[0];
    } while (candidate >= limit);
    return (candidate % sides) + 1;
  }
  return Math.floor(Math.random() * sides) + 1;
}

export function rollD20(mode: RollMode, manualValue: number, advantage: AdvantageMode = "normal"): D20Result {
  if (mode === "manual") {
    if (!Number.isInteger(manualValue) || manualValue < 1 || manualValue > 20) {
      throw new Error("Informe um resultado manual entre 1 e 20.");
    }
    return { dice: [manualValue], selected: manualValue };
  }

  const dice = advantage === "normal" ? [randomDie(20)] : [randomDie(20), randomDie(20)];
  const selected = advantage === "advantage" ? Math.max(...dice) :
    advantage === "disadvantage" ? Math.min(...dice) : dice[0];
  return { dice, selected };
}

export function resolveCheck(input: {
  mode: RollMode;
  manualValue: number;
  advantage: AdvantageMode;
  abilityModifier: number;
  proficiencyBonus?: number;
  dc: number;
}) {
  const roll = rollD20(input.mode, input.manualValue, input.advantage);
  const proficiencyBonus = input.proficiencyBonus ?? 0;
  const total = roll.selected + input.abilityModifier + proficiencyBonus;
  return {
    ...roll,
    abilityModifier: input.abilityModifier,
    proficiencyBonus,
    total,
    dc: input.dc,
    success: total >= input.dc
  };
}
