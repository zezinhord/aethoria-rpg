# Aethoria

RPG solo de fantasia para Android, com experiência de Mestre de IA inspirada em jogos narrativos por chat.

## Estado atual

Versão inicial 0.1: estrutura React + TypeScript + Vite + Capacitor, interface responsiva, criação local de campanhas e histórico de mensagens do jogador.

**A integração com provedores de IA, ficha D&D, inventário funcional e sincronização ainda não estão implementados.**

## Tecnologias

- React + TypeScript + Vite
- Capacitor para Android
- Lucide React
- Persistência local inicial via localStorage (temporária; será substituída por armazenamento estruturado)

## Desenvolvimento

```bash
npm install
npm run dev
```

## Build web

```bash
npm run build
```

## Android

Após instalar as dependências:

```bash
npx cap add android
npm run android:sync
```

O projeto utilizará GitHub Actions para gerar APKs sem exigir compilação local no computador do jogador.

## Princípios

- O motor de regras controla o estado mecânico do jogo.
- O Mestre de IA narra e interpreta, sem alterar fichas arbitrariamente.
- Campanhas precisam preservar histórico e continuidade.
- Chaves de API não devem ser incluídas no repositório nem no APK.
