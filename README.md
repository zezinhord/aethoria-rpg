# Aethoria

RPG solo de fantasia para Android, com experiência narrativa por chat e Mestre de IA configurável.

## Estado do projeto

A base Android compila via GitHub Actions. A versão atual reúne:

- Criação e salvamento local de campanhas.
- Criação e edição de personagem com regras de atributos D&D 5e / Point Buy.
- Motor d20 com rolagem automática ou manual, vantagem, desvantagem e registro de resultados.
- Inventário por campanha: adicionar/remover itens, categoria, quantidade, peso, equipamento e moedas PC/PP/PO. Armaduras equipadas calculam CA com limite de Destreza; bônus de escudo/equipamento também são aplicados.
- Compêndio pesquisável de Aethoria: continentes, regiões, eras, magia, religiões e facções.
- Fluxo obrigatório de preparação: validar API → criar personagem → organizar inventário → liberar o chat do Mestre.
- Catálogo inicial de armas, armaduras, escudos, suprimentos e consumíveis com propriedades, dano, peso e parâmetros de CA.
- Mestre de IA integrado ao chat, com adaptadores para OpenAI, Google Gemini e OpenRouter.
- Resposta estruturada validada pelo aplicativo (narração, sugestões e pedido opcional de teste).
- O motor de regras continua sendo a autoridade sobre resultados e estado mecânico.

Ainda em desenvolvimento: integração de armas e dano ao combate, mapa interativo, progressão mecânica abrangente, persistência estruturada/SQLite, testes automatizados e sincronização em nuvem.

## Tecnologias

- React + TypeScript + Vite
- Capacitor 7 para Android
- Lucide React
- Persistência local temporária via `localStorage`

## Configuração do Mestre de IA

No aplicativo, abra **Ajustes → Conectar Mestre de IA**:

1. Selecione OpenAI, Google Gemini ou OpenRouter.
2. Informe o identificador de um modelo habilitado na sua conta.
3. Cole sua chave de API e toque em **Testar conexão**.
4. A chave fica somente na memória da sessão e não é gravada em `localStorage` nem enviada ao GitHub. Ela será perdida ao fechar ou recarregar o app.

Identificadores de referência (confirme disponibilidade e acesso na sua conta):

- OpenAI: `gpt-6.2-sol`
- Gemini: `gemini-3.8-flash`
- OpenRouter: `openrouter/free` (roteador gratuito; escolhe um modelo gratuito disponível e pode ter limites de uso/latência).

**Segurança:** uma chave usada por um aplicativo cliente pode ser inspecionada durante a execução ou extraída do ambiente do aparelho. Não use uma chave de produção ou com permissões amplas. Para distribuição pública, a arquitetura recomendada é um backend intermediário com autenticação, limites de uso e proteção de segredos. O repositório está público; nunca faça commit de chaves.

O CapacitorHttp está habilitado no Android para que chamadas HTTP usem a pilha nativa, evitando bloqueios CORS do WebView. Em execução no navegador comum, as chamadas diretas ainda dependem das políticas CORS de cada provedor.

## Desenvolvimento web

```bash
npm install
npm run dev
```

## Build web

```bash
npm run build
```

## Android local

```bash
npx cap add android
npm run android:sync
```

## APK pelo GitHub Actions

O workflow `.github/workflows/android-apk.yml` compila o app e publica o artefato `aethoria-debug-apk` na execução do GitHub Actions. Baixe o ZIP do artefato, extraia o APK e instale no Android. A compilação aprovada não substitui o teste funcional em aparelho físico.

## Princípios de arquitetura

- O motor determinístico controla atributos, testes e estado persistente.
- O Mestre de IA narra, interpreta NPCs e sugere testes; não altera diretamente a ficha.
- Respostas do modelo passam por validação antes de entrar no diário.
- Campanhas preservam histórico local; narrativa gerada exige internet.
- Nenhuma chave de API deve ser incluída no repositório ou embutida no APK.
