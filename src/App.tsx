import { useEffect, useMemo, useState } from "react";
import { BookOpen, Backpack, Map, MessageCircle, Plus, Send, Settings, Shield, Sparkles, UserRound, X } from "lucide-react";

type Campaign = { id: string; name: string; updatedAt: string; messages: { role: "master" | "player"; text: string }[] };
type Panel = "journey" | "character" | "inventory" | "world" | "settings";

const starterText = "A chuva cai sobre as estradas de Eldrath. Ao longe, as luzes de uma pequena hospedaria anunciam abrigo para a noite. Você ainda não conhece os caminhos desta região, nem as pessoas que encontrará nela. A jornada começa com uma escolha.";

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

  useEffect(() => { localStorage.setItem("aethoria-campaigns", JSON.stringify(campaigns)); }, [campaigns]);
  useEffect(() => { if (activeId) localStorage.setItem("aethoria-active", activeId); else localStorage.removeItem("aethoria-active"); }, [activeId]);

  const active = useMemo(() => campaigns.find(c => c.id === activeId) ?? null, [campaigns, activeId]);

  function createCampaign() {
    const id = crypto.randomUUID();
    const campaign: Campaign = { id, name: newName.trim() || "Nova campanha", updatedAt: new Date().toISOString(), messages: [{ role: "master", text: starterText }] };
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
      <header className="topbar"><button className="icon-btn menu-btn" onClick={() => setMobileMenu(true)}><BookOpen size={19}/></button><div className="top-title">{active ? active.name : "Suas campanhas"}</div><span className="online-dot"/> <span className="top-status">Mestre não conectado</span></header>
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
          <div className="messages">{active.messages.map((m, i) => <article key={i} className={m.role === "master" ? "message master" : "message player"}><span className="message-label">{m.role === "master" ? "MESTRE" : "VOCÊ"}</span><p>{m.text}</p></article>)}</div>
          <div className="composer"><textarea value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }} placeholder="Descreva o que seu personagem faz..." rows={2}/><button className="send-btn" onClick={sendMessage} disabled={!draft.trim()}><Send size={18}/></button></div>
          <p className="composer-hint">Enter para enviar · Shift + Enter para nova linha · Mestre de IA ainda não conectado</p>
        </div>}
        {panel === "character" && <div className="placeholder-panel"><UserRound size={30}/><h2>Ficha do personagem</h2><p>A criação de personagem, atributos, raça e classe será implementada na próxima etapa.</p></div>}
        {panel === "inventory" && <div className="placeholder-panel"><Backpack size={30}/><h2>Inventário</h2><p>Equipamentos, itens, moedas e carga da personagem serão exibidos aqui.</p></div>}
        {panel === "world" && <div className="placeholder-panel"><Map size={30}/><h2>O mundo de Aethoria</h2><p>Mapa, locais descobertos, diário e missões da campanha.</p></div>}
        {panel === "settings" && <div className="placeholder-panel"><Settings size={30}/><h2>Configurações</h2><p>Provedores de IA, modelo, preferências de rolagem e opções da campanha.</p></div>}
      </>}
    </section>

    {showNew && <div className="modal-backdrop" onClick={() => setShowNew(false)}><div className="modal" onClick={e => e.stopPropagation()}><button className="modal-close icon-btn" onClick={() => setShowNew(false)}><X size={18}/></button><p className="eyebrow">NOVA JORNADA</p><h2>Como será chamada sua campanha?</h2><input value={newName} onChange={e => setNewName(e.target.value)} maxLength={48} autoFocus/><button className="primary-btn full" onClick={createCampaign}>Começar campanha <Sparkles size={16}/></button></div></div>}
  </main>;
}

export default App;