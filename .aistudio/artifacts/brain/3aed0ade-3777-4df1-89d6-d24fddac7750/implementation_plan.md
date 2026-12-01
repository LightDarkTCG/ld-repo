# Reformulação Estética, Animações Cinematográficas e Automação de Cartas na Sala de Live

Este plano transforma a sala de transmissão ao vivo de Light Dark TCG em uma arena tátil de **mármore claro e escuro com molduras de ouro envelhecido** (no estilo de *Legends of Runeterra*), adicionando animações cinematográficas sincronizadas em tempo real e um sistema de automação por turno vinculado a qualquer carta oficial do acervo.

---

## Revisão e Decisões Confirmadas

> [!IMPORTANT]
> As escolhas abaixo foram confirmadas na etapa de alinhamento e guiam todo o passo a passo da implementação. Caso queira ajustar algum detalhe antes de começarmos a construir, basta responder no feedback do plano.

- **Estética e Textura Principal**: **Mármore Claro vs. Mármore Escuro (Luz vs. Trevas) com Ouro** — lado P1 com textura de mármore alabastro claro e filetes dourados; lado P2 com mármore obsidiana escuro e ouro envelhecido, eliminando o visual genérico de retângulos neon.
- **Pacote de Animações Cinematográficas**: **Completo** — alerta dramático de vida baixa, impactos de dano/cura/recursos com números flutuantes, faixa cinematográfica de troca de turno e sequência épica de derrota/vitória sobre o palco.
- **Limiar de Vida Baixa**: **5 de vida ou menos (`<= 5`)** ativa automaticamente a atmosfera de perigo crítico no quadro do jogador.
- **Automação de Cartas por Turno**: **Seletor livre do acervo oficial + presets prontos** — o juiz/admin pode escolher qualquer carta do banco de dados do jogo (com a arte real dela) e vincular gatilhos automáticos por turno, além de atalhos de 1 clique para cartas recorrentes como **Busca Pela Eternidade** e **Arqcuia - O Conceito do Tempo**.

---

## 1. Visão Geral e Roteiro Passo a Passo

### O Que Será Entregue
Uma atualização em **4 etapas integradas** na sala de transmissão ao vivo, preservando todas as funcionalidades existentes (LiveKit Cloud, câmera única de campo com rotação e achatamento, marcadores arrastáveis de Ataque/Vida/CT/Arquétipo, microfone do juiz, lista de espectadores online e visão limpa do público):

1. **Etapa 1 — Identidade Visual Texturizada (Mármore Luz vs. Trevas & Ouro)**:
   - Geração de texturas físicas em alta definição (mármore alabastro com veios dourados, mármore obsidiana com veios dourados, mesa de pedra cinzelada e ornamentos metálicos) substituindo fundos chapados e bordas neon.
   - Reformulação dos cabeçalhos dos palcos, medalhões de Vida/Mana, placas de CT/Primordial/Runas/Sanidade e barra lateral de carta em destaque com acabamento de pedra gravada e latão polido.
2. **Etapa 2 — Motor de Automação de Cartas por Turno (Controle do Juiz/Admin)**:
   - Painel exclusivo do Juiz/Admin para ativar efeitos contínuos em campo escolhendo **qualquer carta do acervo oficial** (com busca instantânea e miniatura real da carta), atribuindo o dono (P1 ou P2) e configurando 1 ou mais gatilhos por turno (ex.: *no início do turno do dono*, *no início do turno do oponente* ou *em todo turno*; alterando Runas, CT, Vida, Mana, Primordial ou Sanidade).
   - Presets de 1 clique já calibrados pelas regras oficiais do acervo:
     - **Busca Pela Eternidade**: `+1 Runa` para o dono a cada turno enquanto permanecer em campo.
     - **Arqcuia - O Conceito do Tempo**: `-1 CT` para o dono no começo do turno dele e `+1 CT` para o oponente no começo do turno inimigo.
   - Faixa sutil de **"Auras Ativas em Campo"** com a miniatura da carta e resumo do efeito visível na base do palco para jogadores e público acompanharem o porquê de cada alteração automática.
3. **Etapa 3 — Pacote de Animações Cinematográficas (Estilo Legends of Runeterra)**:
   - **Vida Baixa (`<= 5`)**: vinheta carmesim pulsante nas bordas do quadro da câmera, fissuras douradas/rubras no mármore e batimento visual no medalhão de vida (sem cobrir a leitura das cartas no centro).
   - **Impacto de Dano, Cura e Recursos**: números flutuantes com física suave (`-4`, `+3`, `+1 Runa`, `-1 CT`), leve tremor de impacto no palco quando há perda de vida e brilho dourado ao curar ou gerar runas.
   - **Troca de Turno e Nova Rodada**: faixa cinematográfica dourada deslizando rapidamente sobre a mesa (*"TURNO DE [JOGADOR]"* / *"RODADA X · MANA RESTAURADA"*) com transição de luz ativa entre os palcos Luz e Trevas.
   - **Derrota e Vitória**: ao juiz acionar a derrota de um jogador, o palco derrotado recebe fratura em pedra/cristal com escurecimento dramático e selo de *"DERROTADO"*, enquanto o vencedor recebe resplendor dourado e brasão de *"VITÓRIA"* (mantendo a regra de nunca derrotar automaticamente ao zerar a vida).
4. **Etapa 4 — Acabamento Sonoro Opcional e Polimento de Performance**:
   - Efeitos sonoros sutis sintetizados via Web Audio (batida de impacto, sino metálico de turno, pulso grave em vida crítica e acorde de vitória/derrota) com botão de silenciar para cada espectador.
   - Otimização de GPU (apenas propriedades de compositor `transform` e `opacity`, respeito a `prefers-reduced-motion` e ao modo leve de efeitos do site).

### Público e Valor Principal
- **Espectadores e Comunidade**: assistem às partidas da liga com visual de torneio oficial de TCG AAA, leitura imediata de quem está no turno, quem está em perigo crítico (`<= 5` de vida) e quais efeitos contínuos estão moldando a mesa.
- **Juízes e Administradores**: reduzem drasticamente erros manuais de contagem em efeitos recorrentes por turno (como Busca Pela Eternidade e Arqcuia) e ganham direção de transmissão com cara de estúdio profissional.

---

## 2. Experiência do Usuário e Direção Visual

### Fluxos Principais
1. **Abertura da Sala de Duelo**:
   - O fundo escuro genérico cede lugar a uma mesa arquitetônica de pedra escura cinzelada dividida sutilmente entre **Alabastro Claro (P1 — Luz)** e **Obsidiana Profunda (P2 — Trevas)**, unidos por frisos de ouro envelhecido.
   - As câmeras de campo dos jogadores ficam emolduradas como relicários de mármore com cantos biselados dourados, mantendo 100% da visibilidade do tapete e dos marcadores arrastáveis.
2. **Ativação de Carta Automática pelo Juiz**:
   - No painel do Juiz, ele abre a seção **Auras e Efeitos por Turno**.
   - Pode clicar em um preset pronto (**Busca Pela Eternidade** ou **Arqcuia**) escolhendo P1/P2, ou pesquisar **qualquer carta do acervo**, selecionar o dono e montar regras do tipo: *"Quando iniciar [Turno do Dono / Turno do Oponente / Todo Turno] → alterar [Runas / CT / Vida / Mana / Primordial / Sanidade] em [±N]"*.
   - A carta aparece imediatamente como selo visual discreto na barra de auras da mesa. Assim que o botão **Passar Turno** é pressionado, todos os efeitos daquele momento são aplicados automaticamente em uma única atualização sincronizada, registrados no Log de Eventos e exibidos com micro-animação sobre o recurso afetado.
   - Quando a carta sai de campo, o juiz clica em **Remover** (ou pausa temporariamente o efeito) com 1 clique.
3. **Clímax da Partida (Vida Crítica e Desfecho)**:
   - Ao atingir `5` de vida ou menos, a moldura daquele jogador pulsa com veios rubros e brasas sutis nas bordas; se recuperar para `6+`, o efeito se dissipa suavemente.
   - Ao acionar **Declarar Derrota**, dispara a sequência sincronizada de fratura no palco derrotado e brasão dourado no vencedor para todos conectados na sala.

### Identidade Visual e Tema
- **Direção Estética**: *High-Fantasy Crafted Tabletop* (inspiração direta em *Legends of Runeterra*), priorizando **texturas físicas reais** (veios de mármore branco, granulação de obsidiana, metal escovado, sombras internas profundas) em vez de vetores planos, caixas translúcidas genéricas ou brilho neon ciano/roxo.
- **Paleta e Atmosfera (Regra 60-30-10)**:
  - **60% Superfície da Mesa**: pedra escura profunda (`--arena-obsidian: #0E0C10`) com iluminação ambiente quente vinda do centro.
  - **30% Palcos Estruturais**:
    - *Palco Luz (P1)*: textura de mármore alabastro claro com scrim controlado (`--marble-light: #EAE3D5` / moldura `--gold-burnished: #C8A252` e texto escuro de alto contraste `#1C1712` nos frisos claros, mantendo leitura perfeita sobre a câmera).
    - *Palco Trevas (P2)*: textura de mármore obsidiana grafite com veios dourados (`--marble-dark: #161419` / texto marfim `#F3ECE0`).
  - **10% Acentos Funcionais**: ouro polido (`#D4AF37`) para turno ativo e vitória, carmesim ritual (`#B91C1C`) para vida/dano/perigo crítico, ametista profunda (`#6D28D9`) para mana/runas.
- **Tipografia e Hierarquia**:
  - **Títulos, Nomes dos Jogadores e Banners de Turno/Derrota**: `Cinzel` (serifa monumental gravada em pedra, já carregada no projeto, sem `all-caps` excessivo em rótulos longos).
  - **Controles e Leitura Rápida**: `Rajdhani` com espaçamento limpo e rótulos humanos em linha única (`whitespace-nowrap`).
  - **Valores de Vida, Mana, CT, Runas e Log**: `JetBrains Mono` com `tabular-nums` para que nenhum número trema ou desalinhe ao mudar durante animações.
- **Disciplina Anti-Poluição**:
  - Remoção de cápsulas/pílulas estáticas empilhadas sobre os cabeçalhos; metadados passam a usar tipografia limpa com separadores `·`.
  - Nenhum indicador visual dependente apenas de cor (sempre acompanhado de valor numérico, rótulo ou ícone claro).
  - Público continua vendo exclusivamente: palcos/câmeras, status da partida (incluindo auras ativas), carta em destaque (sem texto de admin) e log.

### Texturas Geradas (Lote Único de Alta Qualidade)
Na fase de execução, geraremos um conjunto enxuto (até 4 imagens em paralelo) de texturas contínuas sob medida:
1. Textura de **mármore alabastro claro com veios suaves de ouro** (palco Luz / P1).
2. Textura de **mármore obsidiana escuro com veios de ouro envelhecido** (palco Trevas / P2).
3. Textura de **mesa de pedra vulcânica esculpida** (fundo geral do estúdio de transmissão).
4. Textura de **brasão/fratura em pedra e ouro** para a sequência cinematográfica de derrota e vitória.

---

## 3. Principais Decisões de Produto e Trade-Offs

- **Execução Autoritativa das Automações no Clique de "Passar Turno"**
  - *Abordagem Escolhida*: Calcular todos os efeitos das auras ativas diretamente dentro da transição de turno antes de gravar o novo estado no Firestore, gerando um único pacote atômico (novos contadores + entradas no log + evento visual de pulso).
  - *Por quê*: Garante que mesmo com 20 pessoas conectadas na sala (juiz, jogadores e espectadores), o efeito de **Busca Pela Eternidade** ou **Arqcuia** dispare **exatamente 1 vez** por turno, sem jamais duplicar pontos por múltiplos navegadores ouvindo a sala.
  - *Alternativa Descartada*: Disparar gatilhos reativamente em cada cliente conectado (causaria condição de corrida e contagem duplicada).

- **Texturas Reais em Imagens Otimizadas + Camadas CSS de Relevo**
  - *Abordagem Escolhida*: Usar texturas reais de mármore/pedra geradas sob medida combinadas com gradientes sutis de bisel metálico (`inset shadow` e moldura gravada) e fallback CSS elegante caso uma imagem demore a carregar.
  - *Por quê*: É o único caminho que elimina de verdade a "cara de IA genérica com retângulos neon" e entrega sensação física comparável à mesa de *Legends of Runeterra*.
  - *Alternativa Descartada*: Apenas gradientes CSS lisos ou padrões SVG geométricos (continuam parecendo vetores planos).

- **Animações Não-Obstrutivas sobre a Câmera**
  - *Abordagem Escolhida*: Efeitos contínuos (como vida `<= 5`) ficam confinados às bordas/moldura da câmera; banners de turno e impactos de dano são rápidos (`0.8s–1.6s`) e `pointer-events-none`, nunca bloqueando cliques ou a leitura das cartas físicas.
  - *Por quê*: Em partidas competitivas com câmera física, a clareza das cartas na mesa tem prioridade absoluta sobre efeitos visuais.

---

## 4. Arquitetura Técnica e Estratégia de Dados *(Referência Técnica)*

### Diagrama de Componentes e Fluxo de Estado

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    Firestore · duelRooms/{roomId}                       │
│  • Contadores (Vida, Mana, CT, Primordial, Runas, Sanidade)             │
│  • activeFieldEffects[]  (Cartas em campo com gatilhos por turno)       │
│  • lastBroadcastEvent    (Pulso sincronizado: dano/cura/turno/derrota)  │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ onSnapshot (tempo real)
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                    Estúdio de Transmissão Ao Vivo                       │
│  (Fundo de Pedra Esculpida + Áudio FX Opcional + LiveKit Cloud SFU)     │
├──────────────────────────────┬──────────────────────────────────────────┤
│      Palcos Luz vs. Trevas   │       Painel Lateral & Direção           │
│  ┌────────────────────────┐  │  ┌────────────────────────────────────┐  │
│  │ P1 · Mármore Alabastro │  │  │ Carta em Destaque (Moldura Ouro)   │  │
│  │ • Câmera + Marcadores  │  │  ├────────────────────────────────────┤  │
│  │ • Camada Cinemática:   │  │  │ Automação por Turno (Juiz/Admin):  │  │
│  │   - Alerta Vida <= 5   │  │  │  • Presets (Busca / Arqcuia)       │  │
│  │   - Números Flutuantes │  │  │  • Busca em todas as cartas        │  │
│  │   - Fratura / Vitória  │  │  │  • Regras por turno + Toggle       │  │
│  │ • Medalhões & Auras    │  │  ├────────────────────────────────────┤  │
│  └────────────────────────┘  │  │ Log de Eventos & Controles do Juiz │  │
│  ┌────────────────────────┐  │  └────────────────────────────────────┘  │
│  │ P2 · Mármore Obsidiana │  │                                          │
│  │   (Espelho Dark/Ouro)  │  │                                          │
│  └────────────────────────┘  │                                          │
└──────────────────────────────┴──────────────────────────────────────────┘
```

### Modelo de Dados Adicional na Sala (`duelRooms/{roomId}`)
Sem exigir alterações de segurança destrutivas (reutiliza o documento existente da sala):
- **`activeFieldEffects`** *(lista de efeitos contínuos em campo)*:
  - `id`: identificador único do efeito ativo.
  - `ownerPlayer`: `1` (P1) ou `2` (P2).
  - `cardName`, `cardImageUrl`, `cardCode`: dados da carta escolhida no acervo oficial.
  - `enabled`: booleano para pausar/reativar sem precisar excluir.
  - `triggers`: lista de regras (`when: 'owner_turn' | 'opponent_turn' | 'every_turn'`, `target: 'owner' | 'opponent' | 'both'`, `stat: 'life' | 'mana' | 'ct' | 'primordial' | 'runes' | 'sanity'`, `delta: number`).
- **`lastBroadcastEvent`** *(evento efêmero para sincronizar animações em todos os espectadores)*:
  - `id` (timestamp único para evitar repetição ao reabrir a sala), `kind: 'turn_change' | 'round_start' | 'damage' | 'heal' | 'resource' | 'defeat' | 'aura_trigger'`, `targetPlayer?: 1 | 2`, `delta?: number`, `label: string`.

### Mapeamento de Interações e Estados
- **Alterar Vida / Recursos**: compara valor anterior e novo; se houve dano ou cura/ganho de recurso, publica `lastBroadcastEvent` e dispara número flutuante + tremor (em dano) ou brilho dourado (em cura/runa) no palco correspondente.
- **Passar Turno**: avança `activePlayer` / `rounds`, avalia todas as entradas ativas de `activeFieldEffects` cujo `when` corresponde ao turno que está começando, acumula todos os deltas de CT/Runas/Vida/Mana, grava tudo em uma única escrita no Firestore, registra cada carta disparada no Log de Eventos e dispara a faixa cinematográfica de turno.
- **Resetar Partida (Novo Jogo da MD3)**: limpa automaticamente `activeFieldEffects` e `defeatedPlayer` junto com os marcadores de campo, começando o próximo jogo limpo.
- **Regras de Vida Baixa (`<= 5`)**: derivadas diretamente de `p1Life <= 5` e `p2Life <= 5` (enquanto o jogador não estiver marcado como derrotado), ativando a vinheta crítica e o pulso carmesim imediatamente para todos na sala.
