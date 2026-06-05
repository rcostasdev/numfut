# NumFut — O Jogo dos Números ⚽

Jogo de futebol multijogador online, jogado no browser, com 16 seleções e modos de treino offline. Servidor **autoritativo** em Node.js + Socket.io, pronto para alojar no **Railway**.

> Toda a interface está em português. Os comentários do código estão em inglês.

---

## Índice

1. [Funcionalidades](#funcionalidades)
2. [Estrutura do projeto](#estrutura-do-projeto)
3. [Como correr localmente](#como-correr-localmente)
4. [Como colocar no Railway (multijogador)](#como-colocar-no-railway-multijogador)
5. [Como jogar com um amigo](#como-jogar-com-um-amigo)
6. [Controlos](#controlos)
7. [Modos de jogo](#modos-de-jogo)
8. [Arquitetura técnica](#arquitetura-técnica)

---

## Funcionalidades

- **Online multijogador** (2 humanos) com servidor autoritativo, salas privadas com código, salas públicas, espectadores (até 8) e chat de lobby.
- **Treino offline** com 7 sub-modos (jogo vs IA, livre, remate, penaltis, dribles, guarda-redes, passe).
- **16 seleções** com 16 jogadores cada. Portugal com avaliação máxima e capitão **#7**.
- Física partilhada entre cliente e servidor (`shared/`), interpolação de snapshots e previsão do lado do cliente.
- Estética *pixel-sporty*: relvado verde, painéis brancos, detalhes a vermelho e dourado.
- Classificações (leaderboard) em memória no servidor.

---

## Estrutura do projeto

```
numfut/
├─ server.js              # Servidor Express + Socket.io (autoritativo)
├─ package.json           # Dependências e script "start"
├─ README.md              # Este ficheiro
├─ shared/                # Código partilhado cliente/servidor
│  ├─ constants.js        # Constantes do jogo (campo, física, etc.)
│  ├─ physics.js          # Motor de física determinístico
│  └─ teams.js            # As 16 seleções e jogadores
└─ public/                # Frontend servido estaticamente
   ├─ index.html
   ├─ style.css
   └─ js/
      ├─ main.js          # Ponto de entrada + máquina de estados
      ├─ network.js       # Cliente Socket.io (online)
      ├─ game.js          # Motor local (treino offline)
      ├─ ai.js            # IA (apenas no treino)
      ├─ renderer.js      # Desenho no Canvas 2D
      ├─ input.js         # Teclado / rato / toque
      ├─ ui.js            # Ecrãs em DOM (menus, lobby, etc.)
      ├─ audio.js         # Som procedural (WebAudio)
      └─ particles.js     # Partículas (golos, relva, etc.)
```

---

## Como correr localmente

Precisas de **Node.js 18+**.

```bash
# 1. Instalar dependências
npm install

# 2. Arrancar o servidor
npm start

# 3. Abrir no browser
#    http://localhost:3000
```

Para testar multijogador no mesmo computador, abre **duas janelas** do browser (uma normal e uma anónima): cria uma sala numa e entra com o código na outra.

---

## Como colocar no Railway (multijogador)

[Railway](https://railway.app) aloja o servidor Node com um domínio público, o que permite jogar com um amigo à distância. Segue os passos:

### 1. Põe o código no GitHub

1. Cria um repositório novo no GitHub (ex.: `numfut`).
2. Faz upload de **todo o conteúdo da pasta `numfut/`** (sem `node_modules`).
   - Pela linha de comandos:
     ```bash
     cd numfut
     git init
     git add .
     git commit -m "NumFut"
     git branch -M main
     git remote add origin https://github.com/<o-teu-utilizador>/numfut.git
     git push -u origin main
     ```

### 2. Cria o projeto no Railway

1. Entra em **https://railway.app** e inicia sessão (podes usar o GitHub).
2. Clica em **New Project** → **Deploy from GitHub repo**.
3. Autoriza o Railway a aceder ao GitHub e escolhe o repositório `numfut`.
4. O Railway deteta automaticamente que é um projeto Node:
   - corre `npm install`
   - arranca com `npm start` (definido no `package.json`).

> Não precisas de configurar a porta: o servidor usa `process.env.PORT`, que o Railway injeta automaticamente.

### 3. Gera o domínio público

1. No projeto, abre o separador **Settings** → **Networking** (ou **Domains**).
2. Clica em **Generate Domain**.
3. O Railway dá-te um endereço do tipo `https://numfut-production.up.railway.app`.

### 4. Pronto a jogar!

Abre o endereço gerado no browser. Está online 🎉

> **Variáveis de ambiente:** não é obrigatória nenhuma. Opcionalmente podes definir `PORT` (o Railway já o faz por ti).

---

## Como jogar com um amigo

1. Abre o endereço do Railway.
2. Clica em **Jogar Online (Multijogador)** e escreve o teu nome.
3. Clica em **Criar sala privada**, escolhe a equipa e a formação.
4. Vais ver um **código de sala** (ex.: `ABC123`).
5. Partilha com o teu amigo uma das opções:
   - o **código** (ele clica em *Entrar* e escreve o código), ou
   - o **link direto** `https://<o-teu-dominio>/join/ABC123`.
6. Quando os dois clicarem em **Estou pronto!**, começa a contagem decrescente e o jogo arranca.

Quem quiser apenas assistir entra com o mesmo código depois da sala estar cheia — fica como **espectador** (até 8).

---

## Controlos

| Tecla | Ação |
|-------|------|
| `W` `A` `S` `D` / Setas | Mover o jogador |
| `TAB` | Trocar de jogador |
| `ESPAÇO` | Passe curto |
| `Z` | Passe longo |
| `X` | Passe em profundidade |
| `C` (manter e soltar) | Remate (a força depende da carga) |
| `SHIFT` | Sprint (gasta energia) |
| `E` | Desarme |
| `Q` | Painel de substituições |
| `ESC` | Pausa |

Em telemóvel/tablet aparece automaticamente um **joystick virtual** e botões de ação.

---

## Modos de jogo

### Online Multijogador
- 2 jogadores humanos, servidor autoritativo (sem IA).
- Salas privadas (código) ou públicas, chat de lobby, espectadores.
- Opções da sala: duração das partes, clima, sala pública.

### Treino (offline)
1. **Jogo vs IA** — partida completa contra o computador (5 dificuldades).
2. **Treino livre** — campo sem adversários.
3. **Treino de remate** — 10 remates de várias posições.
4. **Penaltis** — marca e defende.
5. **Desafio de dribles** — passa pelas portas em 60s.
6. **Guarda-redes** — defende 20 remates.
7. **Passe e controlo** — interceta os passes.

---

## Arquitetura técnica

- **Servidor autoritativo:** o `server.js` corre o *loop* de física a 60 ticks/s usando exatamente o mesmo `shared/physics.js` do cliente, e envia *snapshots* a 20 Hz.
- **Cliente:** recebe snapshots, **interpola** (~80 ms de atraso) para movimento suave e faz **previsão** local do jogador controlado.
- **Código partilhado:** `shared/` é servido também ao browser (`/shared/...`), garantindo física idêntica nos dois lados.
- **Sem base de dados:** salas e classificações vivem em memória (reiniciam com o servidor).

---

Feito para ser simples de alojar e divertido de jogar. Bom jogo! ⚽
