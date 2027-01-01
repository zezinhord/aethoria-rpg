import { useEffect, useMemo, useState } from "react";
import { BookOpen, Backpack, Map, MessageCircle, Plus, Send, Settings, Shield, Sparkles, UserRound, X, Minus, Heart, Save, RotateCcw, Pencil, Dices } from "lucide-react";
import {
  ABILITIES, BACKGROUNDS, CLASSES, DEFAULT_SCORES, SPECIES,
  abilityModifier, abilityCost, pointsSpent, applyOriginBonuses,
  speciesDetails, classDetails, backgroundDetails,
  type AbilityKey, type AbilityScores, type Character
} from "./game/character";
import { resolveCheck } from "./game/dice";

type Campaign = { id: string; name: string; updatedAt: string; messages: { role: "master" | "player" | "roll"; text: string }[]; character?: Character | null };
type Panel = "journey" | "character" | "inventory" | "world" | "settings";

const starterText = "A chuva cai sobre as estradas de Eldrath. Ao longe, as luzes de uma pequena hospedaria anunciam abrigo para a noite. Você ainda não conhece os caminhos desta região, nem as pessoas que encontrará nela. A jornada começa com uma escolha.";
const abilityLabel = (key: AbilityKey) => ABILITIES.find(item => item.key === key)?.label ?? key;
const signed = (value: number) => value >= 0 ? `+${value}` : String(value);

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

  useEffect(() => { localStorage.setItem("aethoria-campaigns", JSON.stringify(campaigns)); }, [campaigns]);
  useEffect(() => { if (activeId) localStorage.setItem("aethoria-active", activeId); else localStorage.removeItem("aethoria-active"); }, [activeId]);
  useEffect(() => { setEditingCharacter(false); }, [activeId]);

  const active = useMemo(() => campaigns.find(c => c.id === activeId) ?? null, [campaigns, activeId]);
  const spent = pointsSpent(baseScores);
  const remaining = 27 - spent;
  const finalScores = applyOriginBonuses(baseScores, bonusPrimary, bonusSecondary);
  const selectedClass = classDetails(className);
  const selectedSpecies = speciesDetails(species);
  const selectedBackground = backgroundDetails(background);

  function createCampaign() {
    const id = crypto.randomUUID();
    const campaign: Campaign = { id, name: newName.trim() || "Nova campanha", updatedAt: new Date().toISOString(), messages: [{ role: "master", text: starterText }], character: null };
    setCampaigns(current => [campaign, ...current]);
    setActiveId(id);
    setPanel("journey");
    setShowNew(false);
  }

  function sendMessage() {
    if (!active || !draft.trim()) return;
    const text = draft.trim();
    setCampaigns(current => current.map(c => c.id === active.id ? { ...c, updatedAt: new Date().toISOString(), messages: [...c.messages, { role: "player", text }] } : c));
    setDraft("");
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
      species, className, background, alignment, level: 1,
      baseScores: { ...baseScores }, bonusPrimary, bonusSecondary,
      scores: finalScores,
      createdAt: active.character?.createdAt ?? new Date().toISOString()
    };
    setCampaigns(current => current.map(c => c.id === active.id ? { ...c, character, updatedAt: new Date().toISOString() } : c));
    setEditingCharacter(false);
  }

  function performRoll() {
    if (!active?.character) return;
    const dc = Number(rollDC);
    const manualValue = Number(manualRoll);
    if (!Number.isInteger(dc) || dc < 1 || dc > 30) return;
    if (rollMode === "manual" && (!Number.isInteger(manualValue) || manualValue < 1 || manualValue > 20)) return;
    const modifier = abilityModifier(active.character.scores[rollAbility]);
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
    const message = `Teste de ${abilityLabel(rollAbility)} contra CD ${dc}: d20 ${dice} + modificador ${signed(result.abilityModifier)} + proficiência ${signed(result.proficiencyBonus)} = ${result.total}. ${outcome}.`;
    setCampaigns(current => current.map(c => c.id === active.id ? {
      ...c,
      updatedAt: new Date().toISOString(),
      messages: [...c.messages, { role: "roll", text: message }]
    } : c));
    setShowRoll(false);
  }

  const nav = [
    { id: "journey" as const, label: "Jornada", icon: MessageCircle },
    { id: "character" as const, label: "Personagem", icon: UserRound },
    { id: "inventory" as const, label: "Inventário", icon: Backpack },
    { id: "world" as const, label: "Mundo", icon: Map },
    { id: "settings" as const, label: "Ajustes", icon: Settings }
  ];

  return <main className="app-shell">
    <aside className={mobileMenu ? "sidebar open" : "sidebar"}>
      <div className="brand"><div className="brand-mark">A</div><div><strong>AETHORIA</strong><small>RPG SOLO</small></div><button className="icon-btn close-menu" onClick={() => setMobileMenu(false)}><X size={18}/></button></div>
      <button className="new-campaign" onClick={() => setShowNew(true)}><Plus size={17}/> Nova campanha</button>
      <div className="side-label">CAMPANHAS</div>
      <div className="campaign-list">
        {campaigns.length === 0 && <p className="muted empty-small">Suas jornadas aparecerão aqui.</p>}
        {campaigns.map(c => <div className={c.id === activeId ? "campaign active" : "campaign"} key={c.id}><button onClick={() => { setActiveId(c.id); setPanel("journey"); setMobileMenu(false); }}><BookOpen size={15}/><span>{c.name}</span></button><button className="delete-btn" title="Excluir campanha" onClick={() => deleteCampaign(c.id)}><X size={14}/></button></div>)}
      </div>
      <div className="sidebar-bottom"><Shield size={15}/><span>Era das Fronteiras · 8.417</span></div>
    </aside>

    <section className="main-area">
      <header className="topbar"><button className="icon-btn menu-btn" onClick={() => setMobileMenu(true)}><BookOpen size={19}/></button><div className="top-title">{active ? active.name : "Suas campanhas"}</div><span className="online-dot"/><span className="top-status">Mestre não conectado</span></header>
      {!active ? <div className="welcome">
        <div className="hero-symbol"><Sparkles size={30}/></div>
        <p className="eyebrow">UM MUNDO À SUA ESPERA</p><h1>Suas histórias<br/><em>começam aqui.</em></h1>
        <p className="welcome-copy">Crie uma campanha em Aethoria e descubra um mundo que reage às suas escolhas.</p>
        <button className="primary-btn" onClick={() => setShowNew(true)}><Plus size={18}/> Criar campanha</button>
        <div className="welcome-foot">AETHORIA · ANO 8.417 · ERA DAS FRONTEIRAS</div>
      </div> : <>
        <nav className="tabbar">{nav.map(item => <button key={item.id} className={panel === item.id ? "tab active" : "tab"} onClick={() => setPanel(item.id)}><item.icon size={16}/><span>{item.label}</span></button>)}</nav>
        {panel === "journey" && <div className="journey">
          <div className="story-heading"><div><p className="eyebrow">CAPÍTULO I · O COMEÇO</p><h2>{active.name}</h2></div><span className="chapter-tag">AETHORIA</span></div>
          <div className="messages">{active.messages.map((m, i) => <article key={i} className={m.role === "master" ? "message master" : m.role === "roll" ? "message roll" : "message player"}><span className="message-label">{m.role === "master" ? "MESTRE" : m.role === "roll" ? "SISTEMA DE REGRAS" : "VOCÊ"}</span><p>{m.text}</p></article>)}</div>
          <div className="composer"><textarea value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }} placeholder="Descreva o que seu personagem faz..." rows={2}/><div className="composer-actions"><button className="roll-open-btn" onClick={() => setShowRoll(true)} disabled={!active.character} title={active.character ? "Realizar teste de atributo" : "Crie um personagem primeiro"}><Dices size={17}/><span>Teste</span></button><button className="send-btn" onClick={sendMessage} disabled={!draft.trim()}><Send size={18}/></button></div></div>
          <p className="composer-hint">Enter para enviar · Shift + Enter para nova linha · Mestre de IA ainda não conectado</p>
        </div>}

        {panel === "character" && <div className="character-page">
          {!editingCharacter && active.character ? <div className="character-sheet">
            <div className="character-title-row"><div><p className="eyebrow">FICHA DE AVENTUREIRO · NÍVEL {active.character.level}</p><h2>{active.character.name}</h2><p className="character-subtitle">{active.character.species} · {active.character.className} · {active.character.background}</p></div><button className="secondary-btn" onClick={beginCharacterEdit}><Pencil size={15}/> Editar</button></div>
            <div className="identity-grid">
              <div><span>ESPÉCIE</span><strong>{active.character.species}</strong></div>
              <div><span>CLASSE</span><strong>{active.character.className}</strong></div>
              <div><span>ANTECEDENTE</span><strong>{active.character.background}</strong></div>
              <div><span>ALINHAMENTO</span><strong>{active.character.alignment}</strong></div>
            </div>
            <div className="section-heading"><h3>Atributos</h3><span>MODIFICADORES INCLUÍDOS</span></div>
            <div className="ability-sheet">{ABILITIES.map(a => <div className="ability-sheet-card" key={a.key}><span>{a.short}</span><strong>{active.character!.scores[a.key]}</strong><small>{signed(abilityModifier(active.character!.scores[a.key]))}</small></div>)}</div>
            <div className="derived-grid">
              <div><Heart size={17}/><span>Pontos de vida</span><strong>{Math.max(1, classDetails(active.character.className).hitDie + abilityModifier(active.character.scores.constituicao))}</strong><small>Máximo no nível 1</small></div>
              <div><Shield size={17}/><span>CA base</span><strong>{10 + abilityModifier(active.character.scores.destreza)}</strong><small>Sem armadura ou escudo</small></div>
              <div><Sparkles size={17}/><span>Iniciativa</span><strong>{signed(abilityModifier(active.character.scores.destreza))}</strong><small>Modificador de Destreza</small></div>
              <div><Backpack size={17}/><span>Deslocamento</span><strong>{speciesDetails(active.character.species).speed} pés</strong><small>Por rodada de movimento</small></div>
            </div>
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

        {panel === "inventory" && <div className="placeholder-panel"><Backpack size={30}/><h2>Inventário</h2><p>Equipamentos, itens, moedas e carga da personagem serão exibidos aqui.</p></div>}
        {panel === "world" && <div className="placeholder-panel"><Map size={30}/><h2>O mundo de Aethoria</h2><p>Mapa, locais descobertos, diário e missões da campanha.</p></div>}
        {panel === "settings" && <div className="placeholder-panel"><Settings size={30}/><h2>Configurações</h2><p>Provedores de IA, modelo, preferências de rolagem e opções da campanha.</p></div>}
      </>}
    </section>

    {showNew && <div className="modal-backdrop" onClick={() => setShowNew(false)}><div className="modal" onClick={e => e.stopPropagation()}><button className="modal-close icon-btn" onClick={() => setShowNew(false)}><X size={18}/></button><p className="eyebrow">NOVA JORNADA</p><h2>Como será chamada sua campanha?</h2><input value={newName} onChange={e => setNewName(e.target.value)} maxLength={48} autoFocus/><button className="primary-btn full" onClick={createCampaign}>Começar campanha <Sparkles size={16}/></button></div></div>}
    {showRoll && active?.character && <div className="modal-backdrop" onClick={() => setShowRoll(false)}><div className="modal roll-modal" onClick={e => e.stopPropagation()}><button className="modal-close icon-btn" onClick={() => setShowRoll(false)}><X size={18}/></button><p className="eyebrow">MOTOR DE REGRAS · D20</p><h2>Realizar teste</h2><p className="roll-character-name">{active.character.name} · Nível {active.character.level}</p>
      <div className="roll-fields">
        <label className="field">Atributo<select value={rollAbility} onChange={e => setRollAbility(e.target.value as AbilityKey)}>{ABILITIES.map(a => <option key={a.key} value={a.key}>{a.label} ({signed(abilityModifier(active.character!.scores[a.key]))})</option>)}</select></label>
        <label className="field">Classe de dificuldade<input type="number" min="1" max="30" value={rollDC} onChange={e => setRollDC(e.target.value)}/></label>
        <label className="field">Tipo de rolagem<select value={rollMode} onChange={e => setRollMode(e.target.value as "automatic" | "manual")}><option value="automatic">Automática (aplicativo rola)</option><option value="manual">Manual (informar d20 físico)</option></select></label>
        {rollMode === "manual" && <label className="field">Resultado do dado (1–20)<input type="number" min="1" max="20" value={manualRoll} onChange={e => setManualRoll(e.target.value)}/></label>}
        <label className="field">Vantagem / desvantagem<select value={rollAdvantage} disabled={rollMode === "manual"} onChange={e => setRollAdvantage(e.target.value as "normal" | "advantage" | "disadvantage")}><option value="normal">Normal</option><option value="advantage">Vantagem (2d20, maior)</option><option value="disadvantage">Desvantagem (2d20, menor)</option></select></label>
      </div>
      <label className="proficiency-toggle"><input type="checkbox" checked={rollProficient} onChange={e => setRollProficient(e.target.checked)}/><span>Aplicar bônus de proficiência (+2)</span></label>
      <p className="roll-note">O sistema soma o d20 ao modificador do atributo e, quando marcado, à proficiência. O resultado fica registrado no histórico da jornada.</p>
      <div className="builder-actions"><button className="secondary-btn" onClick={() => setShowRoll(false)}>Cancelar</button><button className="primary-btn" onClick={performRoll} disabled={!Number.isInteger(Number(rollDC)) || Number(rollDC) < 1 || Number(rollDC) > 30 || (rollMode === "manual" && (!Number.isInteger(Number(manualRoll)) || Number(manualRoll) < 1 || Number(manualRoll) > 20))}><Dices size={16}/> Rolar d20</button></div>
    </div></div>}
  </main>;
}

export default App;
