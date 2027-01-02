export type SpellCombatEffect =
 | { kind: "attack"; damage: string; damageType: string; cantripScaling?: boolean }
 | { kind: "save"; damage: string; damageType: string; saveAbility: "forca" | "destreza" | "constituicao" | "inteligencia" | "sabedoria" | "carisma"; saveEffect: "half" | "negate"; cantripScaling?: boolean; upcastDicePerSlot?: number }
 | { kind: "automatic"; damage: string; damageType: string; upcastDicePerSlot?: number; upcastFlatPerSlot?: number }
 | { kind: "healing"; healing: string; upcastDicePerSlot?: number };
export type Spell={id:string;name:string;level:number;school:string;classes:string[];description:string;castingTime:string;range:string;concentration?:boolean;combatEffect?:SpellCombatEffect};
export const SPELLS:Spell[]=[
{id:"light",name:"Luz",level:0,school:"Evocação",classes:["Bardo","Clérigo","Feiticeiro","Mago"],description:"Um objeto emite luz plena em 6 m e penumbra por mais 6 m.",castingTime:"1 ação",range:"Toque"},
{id:"fire-bolt",name:"Raio de Fogo",level:0,school:"Evocação",classes:["Feiticeiro","Mago"],description:"Um raio flamejante atinge uma criatura ou objeto ao alcance.",castingTime:"1 ação",range:"36 m",combatEffect:{kind:"attack",damage:"1d10",damageType:"fogo",cantripScaling:true}},
{id:"mage-hand",name:"Mãos Mágicas",level:0,school:"Conjuração",classes:["Bardo","Feiticeiro","Mago"],description:"Uma mão espectral manipula objetos leves à distância.",castingTime:"1 ação",range:"9 m"},
{id:"minor-illusion",name:"Ilusão Menor",level:0,school:"Ilusão",classes:["Bardo","Bruxo","Feiticeiro","Mago"],description:"Cria um som ou uma imagem estática pequena.",castingTime:"1 ação",range:"9 m"},
{id:"sacred-flame",name:"Chama Sagrada",level:0,school:"Evocação",classes:["Clérigo"],description:"Uma chama radiante envolve uma criatura; o alvo tenta resistir com Destreza.",castingTime:"1 ação",range:"18 m",combatEffect:{kind:"save",damage:"1d8",damageType:"radiante",saveAbility:"destreza",saveEffect:"negate",cantripScaling:true}},
{id:"guidance",name:"Orientação",level:0,school:"Adivinhação",classes:["Clérigo","Druida"],description:"A criatura tocada recebe orientação sobrenatural para um teste de atributo.",castingTime:"1 ação",range:"Toque",concentration:true},
{id:"cure-wounds",name:"Curar Ferimentos",level:1,school:"Evocação",classes:["Bardo","Clérigo","Druida","Paladino","Patrulheiro"],description:"Uma criatura tocada recupera 1d8 + modificador do atributo de conjuração em pontos de vida.",castingTime:"1 ação",range:"Toque",combatEffect:{kind:"healing",healing:"1d8",upcastDicePerSlot:1}},
{id:"healing-word",name:"Palavra Curativa",level:1,school:"Evocação",classes:["Bardo","Clérigo","Druida"],description:"Uma criatura ao alcance recupera 1d4 + modificador do atributo de conjuração em pontos de vida.",castingTime:"Ação bônus",range:"18 m",combatEffect:{kind:"healing",healing:"1d4",upcastDicePerSlot:1}},
{id:"magic-missile",name:"Mísseis Mágicos",level:1,school:"Evocação",classes:["Feiticeiro","Mago"],description:"Três dardos de energia atingem alvos escolhidos, causando 1d4 + 1 de dano de força cada.",castingTime:"1 ação",range:"36 m",combatEffect:{kind:"automatic",damage:"3d4+3",damageType:"força",upcastDicePerSlot:1,upcastFlatPerSlot:1}},
{id:"shield",name:"Escudo Arcano",level:1,school:"Abjuração",classes:["Feiticeiro","Mago"],description:"Uma barreira reativa concede +5 à CA até o início do próximo turno e bloqueia Mísseis Mágicos.",castingTime:"Reação",range:"Pessoal"},
{id:"sleep",name:"Sono",level:1,school:"Encantamento",classes:["Bardo","Feiticeiro","Mago"],description:"Coloca criaturas em sono mágico conforme seus pontos de vida atuais.",castingTime:"1 ação",range:"27 m"},
{id:"thunderwave",name:"Onda Trovejante",level:1,school:"Evocação",classes:["Bardo","Druida","Feiticeiro"],description:"Uma onda de força trovejante causa dano e empurra criaturas próximas.",castingTime:"1 ação",range:"Pessoal (cubo de 4,5 m)",combatEffect:{kind:"save",damage:"2d8",damageType:"trovejante",saveAbility:"constituicao",saveEffect:"half",upcastDicePerSlot:1}},
{id:"bless",name:"Bênção",level:1,school:"Encantamento",classes:["Clérigo","Paladino"],description:"Até três criaturas adicionam 1d4 a ataques e testes de resistência.",castingTime:"1 ação",range:"9 m",concentration:true},
{id:"entangle",name:"Constrição",level:1,school:"Conjuração",classes:["Druida","Patrulheiro"],description:"Ervas e raízes tentam restringir criaturas em uma área.",castingTime:"1 ação",range:"27 m",concentration:true},
{id:"hex",name:"Bruxaria",level:1,school:"Encantamento",classes:["Bruxo"],description:"Marca uma criatura para sofrer dano necrótico adicional quando atingida.",castingTime:"Ação bônus",range:"27 m",concentration:true},
{id:"armor-of-agathys",name:"Armadura de Agathys",level:1,school:"Abjuração",classes:["Bruxo"],description:"Recebe 5 pontos de vida temporários e causa dano de frio a quem atingir você corpo a corpo.",castingTime:"1 ação",range:"Pessoal"},
{id:"misty-step",name:"Passo Nebuloso",level:2,school:"Conjuração",classes:["Bruxo","Feiticeiro","Mago"],description:"Teletransporta você para um espaço desocupado que possa ver a até 9 m.",castingTime:"Ação bônus",range:"Pessoal"},
{id:"invisibility",name:"Invisibilidade",level:2,school:"Ilusão",classes:["Bardo","Feiticeiro","Mago"],description:"Uma criatura tocada fica invisível até atacar, conjurar magia ou o efeito terminar.",castingTime:"1 ação",range:"Toque",concentration:true},
{id:"web",name:"Teia",level:2,school:"Conjuração",classes:["Feiticeiro","Mago"],description:"Uma área fica preenchida por teias espessas que podem restringir criaturas.",castingTime:"1 ação",range:"18 m",concentration:true},
{id:"spiritual-weapon",name:"Arma Espiritual",level:2,school:"Evocação",classes:["Clérigo"],description:"Cria uma arma espectral que ataca criaturas à distância como ação bônus.",castingTime:"Ação bônus",range:"18 m"},
{id:"moonbeam",name:"Raio Lunar",level:2,school:"Evocação",classes:["Druida"],description:"Um cilindro de luz prateada causa dano radiante a criaturas na área.",castingTime:"1 ação",range:"36 m",concentration:true},
{id:"lesser-restoration",name:"Restauração Menor",level:2,school:"Abjuração",classes:["Bardo","Clérigo","Druida","Paladino","Patrulheiro"],description:"Encerra uma doença ou uma condição entre cego, surdo, paralisado ou envenenado.",castingTime:"1 ação",range:"Toque"}
];
export function spellcastingAbility(c:string):"inteligencia"|"sabedoria"|"carisma"|null{if(c==="Mago")return"inteligencia";if(["Clérigo","Druida","Patrulheiro"].includes(c))return"sabedoria";if(["Bardo","Paladino","Feiticeiro","Bruxo"].includes(c))return"carisma";return null;}
const FULL_CASTER_SLOTS:number[][]=[[2],[3],[4,2],[4,3],[4,3,2],[4,3,3],[4,3,3,1],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2,1],[4,3,3,3,2,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1,1],[4,3,3,3,3,1,1,1,1],[4,3,3,3,3,2,1,1,1],[4,3,3,3,3,2,2,1,1]];
const HALF_CASTER_SLOTS:number[][]=[[],[2],[3],[3],[4,2],[4,2],[4,3],[4,3],[4,3,2],[4,3,2],[4,3,3],[4,3,3],[4,3,3,1],[4,3,3,1],[4,3,3,2],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2]];
export function maximumSpellLevel(c:string,l:number):number {
 if(["Bardo","Clérigo","Druida","Feiticeiro","Mago"].includes(c))return l>=17?9:l>=15?8:l>=13?7:l>=11?6:l>=9?5:l>=7?4:l>=5?3:l>=3?2:1;
 if(["Paladino","Patrulheiro"].includes(c))return l>=17?5:l>=13?4:l>=9?3:l>=5?2:l>=2?1:0;
 if(c==="Bruxo")return l>=9?5:l>=7?4:l>=5?3:l>=3?2:l>=1?1:0;
 return 0;
}
export function spellSlots(c:string,l:number,spellLevel=1):number {
 if(spellLevel<1||spellLevel>9)return 0;
 if(["Bardo","Clérigo","Druida","Feiticeiro","Mago"].includes(c))return FULL_CASTER_SLOTS[Math.max(0,Math.min(19,l-1))]?.[spellLevel-1]??0;
 if(["Paladino","Patrulheiro"].includes(c))return HALF_CASTER_SLOTS[Math.max(0,Math.min(19,l-1))]?.[spellLevel-1]??0;
 if(c==="Bruxo"){const pactLevel=maximumSpellLevel(c,l);if(spellLevel!==pactLevel)return 0;return l>=17?4:l>=11?3:l>=2?2:1;}
 return 0;
}
export function canLearnSpell(c:string,l:number,s:Spell):boolean {return s.classes.includes(c)&&(s.level===0||s.level<=maximumSpellLevel(c,l))&&maximumSpellLevel(c,l)>0;}
