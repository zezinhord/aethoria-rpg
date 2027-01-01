import type { Character } from "./character";
import { initialHitPoints } from "./progression";
const HIT_DICE:Record<string,number>={Bárbaro:12,Guerreiro:10,Paladino:10,Patrulheiro:10,Bardo:8,Clérigo:8,Druida:8,Monge:8,Ladino:8,Bruxo:8,Feiticeiro:6,Mago:6};
export function hitDieSize(className:string):number{return HIT_DICE[className]??8;}
function die(sides:number):number {const value=new Uint32Array(1);if(typeof crypto!=="undefined"&&crypto.getRandomValues){const limit=Math.floor(0x100000000/sides)*sides;do{crypto.getRandomValues(value);}while(value[0]>=limit);return value[0]%sides+1;}return Math.floor(Math.random()*sides)+1;}
export function applyShortRest(character:Character):{character:Character;usedDie:boolean;dieRoll:number;conModifier:number;healed:number}{
 const used=character.hitDiceUsed??0;const maxHp=character.maxHp??initialHitPoints(character);const currentHp=character.currentHp??maxHp;const conModifier=Math.floor((character.scores.constituicao-10)/2);
 if(used>=character.level)return {character:{...character,currentHp},usedDie:false,dieRoll:0,conModifier,healed:0};
 const dieRoll=die(hitDieSize(character.className));const healed=Math.min(maxHp-currentHp,Math.max(0,dieRoll+conModifier));
 return {character:{...character,currentHp:currentHp+healed,hitDiceUsed:used+1},usedDie:true,dieRoll,conModifier,healed};
}
export function applyLongRest(character:Character):{character:Character;recoveredHitDice:number}{
 const maxHp=character.maxHp??initialHitPoints(character);const used=character.hitDiceUsed??0;const recoveredHitDice=Math.min(used,Math.max(1,Math.floor(character.level/2)));
 return {character:{...character,currentHp:maxHp,hitDiceUsed:Math.max(0,used-recoveredHitDice)},recoveredHitDice};
}
