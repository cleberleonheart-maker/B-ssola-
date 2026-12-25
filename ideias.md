# Ideias — Próximos recursos da Bússola

> Atualizado em 14/12/2026. Backlog antigo **concluído** (v7.3). Novas ideias (v7.4+)
> listadas abaixo — **GPX**, **retorno pela trilha**, **geocercas fiáveis** e
> **acessibilidade TalkBack** já implementados em v7.83.

## ✅ Feitos (v7.4)
1. **Exportar trilhas em GPX** — botão `GPX` nas trilhas salvas gera arquivo `.gpx`
   (GPX 1.1, com elevação e timestamp) via módulo nativo `TrackShare` (FileProvider +
   compartilhar) e fallback de texto. Abre no Google Maps, Komoot, Gaia, etc.
2. **Retorno pela trilha** — botão `← Voltar` na trilha salva (ou `← Voltar ao início`
   durante a gravação) ativa a navegação inversa: o `TargetNavBar` aponta o próximo
   ponto do trajeto em direção ao início (distância, ângulo e chegada ≤15 m),
   pulando os pontos da trilha já percorridos.

## ✅ Feitos (v7.3)
1. **Marco virtual no AR** — em Waypoints, o botão 📌 fixa um ponto salvo como *marco
   virtual*: a seta ◆ no AR (`CameraARView` e `AROverlay`) aponta sempre para ele, com
   nome e distância reais (antes: placeholder fixo "Marco N · 0°" sem sentido). A escolha
   é persistida por usuário (`saveVirtualWp`).
2. **Backlog concluído** — os itens abaixo, antes no backlog, foram verificado/finalizados:
   trilha gravada, coords DMS/UTM + Maps/Waze, caderneta de campo, widget, geofence,
   comandos de voz da Kefera, seta AR para o destino, tema noturno e calibração do
   detector de metais.
3. **Notificações de chegada** (geofence) — confirmação de que o modo já notifica ao
   chegar perto de waypoints salvos (150 m).

## ✅ Feitos (v7.2)
1. **Índice de vento** — novo modo `🍃 Vento` em `WindView`: mede a turbulência do vento
   pelo microfone (RMS nativo em `MicLevelModule`), exibe **índice relativo 0–100%**, com
   calibração simples (gravar "zero" e "vento forte"), min/máx de sessão, histórico,
   bipes proporcionais e aviso honesto de que é um índice relativo (sem km/h).
2. **Seta até o waypoint** — `TargetNavBar` no modo Bússola com seta girando conforme o
   rumo, distância e ângulo; vibra e avisa ao chegar (≤15 m).
3. **Compasso falado** — toggle em Configurações > Bússola; anuncia rumo e distância
   (a cada ~9 s) via `assistant/voice.ts`.
4. **SOS com localização real** — `EmergencyModal` ganhou botões diretos de **WhatsApp** e
   **SMS** com a posição pré-preenchida, além do compartilhamento do sistema.

## ✅ Feitos (v7.1)
1. **Relógio de sol** — novo modo `☀️ Sol` em `SunWatchView`: nascer/pôr do sol, zênite
   solar, duração do dia, janela de "melhor luz" (≥15° de elevação) e gauge do arco solar.
2. **Som nos sensores** — módulo nativo de bips (AudioTrack) para o detector de metais,
   nível e EMF com tom **proporcional à leitura**; toggle "Sons dos sensores" em
   Configurações.
3. **Históricos e tendência** — `TrendChart` para o histórico do EMF e do barômetro
   (classificação de tendência: subindo / caindo / estável).
4. **Visual futurista** — novo tema **Neon**, cara nova para a **Kefera** (orbe pulsante,
   waveform, brilho neon) e ajustes de glow na interface.

## ✅ Backlog concluído (tudo implementado até v7.3)

### Navegação / outdoor
- ✅ Rota / trilha gravada: registrar o caminho percorrido (track), salvar localmente e no
  Supabase por usuário, desenhar o trajeto, mostrar distância percorrida + elevação.
  (`TrackView` + `trackService` + `cloud.pushTracks`.)
- ✅ Coordenadas em múltiplos formatos: DMS, decimal, UTM + link pra abrir no Google
  Maps/Waze. (`CoordModal` + `utils/coords.ts`.)
- ✅ Caderneta de campo: anotar observações amarradas ao ponto (foto + nota + coords).
  (`FieldNotesSheet` + `notesService`.)
- ✅ Widget / atalho rápido: temperatura, pressão e rumo na tela inicial.
  (`widgetService` → `WidgetBridge` no Android.)

### Segurança
- ✅ Chegada no destino: notificação automática ao chegar num waypoint (geofence, 150 m).
  (`geofenceService`.)

### Assistente Kefera (voz)
- ✅ Falar coordenadas/altitude sob comando ("Kefera, qual a coordenada?"), julgar distância
  até o waypoint. (`assistant/skills.ts` — `locationSkill`, `altitudeSkill`,
  `coordsDmsSkill`, `coordsUtmSkill`, `waypointDistanceSkill`.)

### AR
- ✅ Ver distância até um waypoint sobreposto na cena (`CameraARView`) — marcador 📍 no
  modo Visão e ✨ AR com nome e distância.
- ✅ Marco virtual: cravar uma seta ◆ no AR num ponto salvo (v7.3).
- ✅ Tela preta da Visão (`CameraARView`) corrigida em v7.2: nunca fica preta — marcadores
  N/S/E/W + rumo sempre visíveis, chip compacto "iniciando câmera" no warm-up e fallback
  gráfico com conteúdo + botão "tentar novamente" (antes: cover opaco de tela cheia).

### Sensores / astronomia / extras
- ✅ Modo noturno: tema **Noturno** disponível em Configurações (tons quentes, suaves).
- ✅ Calibração do detector de metais (ajuste fino de sensibilidade) via linha de base com
  re-calibração. (`metalCalibrationService` + `MetalDetectorView`.)
- ✅ Anemômetro/som de vento (briza lida pelo microfone) — feito em v7.2 como **índice de
  vento** relativo com calibração (celulares sem barômetro precisam de uma referência).

## Ideias novas (por avaliar)
- ✅ **1. Exportar trilhas em GPX** — ✅ feito em v7.4.
- ✅ **2. Retorno pela trilha** — ✅ feito em v7.4.
- [x] **3. POIs na trilha** — ✅ feito na v7.38: durante a gravação, o botão 📍
      marca o ponto atual com foto (câmera do sistema, mesma da caderneta) e
      nota opcional; os POIs aparecem desenhados sobre o trajeto na
      pré-visualização e na trilha salva, e o contador fica gravado no registro
      (`pois` em `RecordedTrack`, `toPixel` em `trackProjection.ts`).
- [x] **4. Waypoint por voz** — ✅ feito na v7.17: "marca este ponto como X" salva a
      posição atual sem tirar as mãos do caminho.
- [x] **5. Odômetro histórico** — ✅ feito na v7.17 (hoje/semana/últimos 7 dias).
- [x] **6. Beacon de emergência** — feito (v7.68, code 199). A cada X minutos
      (intervalo de 15 a 120, por omissão 30) a app pede a posição e envia-a por
      **SMS** ao contacto guardado — sem dados móveis, que era o ponto da ideia.
      O aviso chega ao mundo real por notificação (canal próprio, `aviso-beacon`),
      porque o telemóvel está muitas vezes no bolso com o ecrã apagado quando o
      beacon vence; ao tocar, a app abre no SOS com a mensagem já escrita.
      O número do contacto vive em Configurações → SOS (`@bussola/emergContact`).
      O envio sai pela app de SMS do sistema (`buildMessage` + `sendBeaconSms`),
      que é o que deixa a pessoa confirmar antes de mandar.
      **Correcção (v7.70, code 201):** o número do contacto passa automaticamente
      ao formato internacional (`+5521999990000`) — o Android sabe passá-lo
      usando o país do telemóvel (`PhoneNumberModule`, `PhoneNumberUtils
      .formatNumberToE164`), e o que estava guardado em formato local é
      corrigido ao abrir o modal. Sem isso, o WhatsApp respondia "este número
      não está no WhatsApp" (estava; o formato é que não batia) e o botão
      💬 do SOS abria o WhatsApp sem destino — agora abre a conversa com o
      contacto, e avisa em português quando o número guardado não tem código
      de país.
- [x] **7. Detecção de queda** — feito (v7.68, code 199). O acelerómetro mede o
      impacto e a imobilidade a seguir (`utils/fallDetector.ts`: pico forte +
      pouco movimento durante a janela), e o `fallDetectionService` pergunta
      **uma vez** por sessão — se a pessoa responder, o alerta fecha e não
      volta a aparecer. O que se oferece é o SOS, não o envio automático: quem
      caiu e pode tocar é quem decide.
- [x] **8. Contexto no SOS** — feito (v7.68, code 199). O alerta passou a levar
      **percentagem de bateria** e **operadora/tipo de rede** (`buildMessage`),
      lidos do `BatteryManager` e do `NetworkInfoModule` — quem vai ajudar sabe
      se o aparelho ainda tem autonomia e se há rede. A bateria também aparece
      no resumo do modal e no link de partilha ao vivo (#103).
- [x] **9. Kefera troca modos** — ✅ feito em v7.5: "Kefera, abre o detector de metais" / "modo sol".
- [x] **10. Kefera conta o histórico** — ✅ feito na v7.17 (hoje, ontem, semana, trilha
      mais longa).
- [x] **11. Alarme de chegada por voz** — ✅ já implementado: com um waypoint ativo
      e o "Compasso falado" ligado (`voiceGuide`), ao chegar a `ARRIVE_METERS`
      (15 m) a Kefera vibra e fala `voice_guide_arrived` = "Você chegou a
      {nome}". `CompassScreen.tsx:1145`. A linha só não estava marcada.
- [x] **12. Elevação no AR** — ✅ feito: na Visão (câmera) o marcador do alvo
      move-se na vertical conforme a elevação real; usando `accel` no
      `CameraARView`, calcula-se a elevação do eixo de visão (via −z) e o FOV
      vertical (do horizontal calibrado × razão do ecrã). Sol/lua mostram `▲/▼`
      (sempre têm elevação); o waypoint ativo e o marco virtual mostram
      `· ▲N°` quando o waypoint e a posição têm altitude — senão ficam na
      altura fixa de sempre. Os cardeais N/E/S/O passam a desenhar-se na linha
      do horizonte. Helpers puros (e testados) em `utils/compass.ts`:
      `viewElevationDeg`, `verticalFovDeg`, `markerTopPct`.
- [x] **13. Calibração pela Estrela Polar** — ✅ feito: as definições da bússola
      ganharam "⭐ Calibrar pela Estrela Polar". `utils/astro.ts` calcula onde
      está a Polaris (J2000 + precessão IAU 1976, sem nutação: a estrela está
      a menos de meio grau do polo e desloca-se ~50"/ano); a altitude dela é a
      latitude e o azimute é o norte verdadeiro. A mira (`utils/polaris.ts` +
      `PolarisCalibrationModal`) diz quanto falta para virar e para levantar o
      telefone (com a câmara do eixo −Z, em retrato) e, quando o alvo está no
      centro, mede a declinação por 3 s de média: `verdadeiro − magnético`,
      com a convenção "leste positivo" da app. A partir de 44° de latitude a
      estrela fica alta demais para o telefone e a app diz que não dá — melhor
      do que um número errado.
      **Alargado na v7.72 (code 203)**: a Polaris só se vê a norte do
      equador — no Brasil está uns 23° abaixo do horizonte, ou seja, a
      calibração que interessava a quem usa o app nunca chegou a funcionar.
      A mira passou a aceitar **qualquer estrela**: `utils/starCatalog.ts` traz
      as 42 mais brilhantes (Sirius, Canopus, Achernar…) e o centro da Cruz do
      Sul (`utils/astro.ts`, interseção dos dois grandes círculos), e a app
      ordena os alvos por altura e magnitude e escolhe o melhor. A mira ficou
      em `utils/starCalibration.ts` + `StarCalibrationModal`, com a escolha do
      alvo e avisos honestos: de dia, sem GPS, sem estrelas no horizonte, e
      fora da faixa de 4°–44°, onde o telefone lê mal o azimute — aí a app
      recusa medir em vez de gravar um número errado. A medição lê o sensor em
      tempo real (as 12 amostras são do momento, não do clique) e aborta se a
      estrela se perder a meio.
- [x] **14. Tiles Android** — ✅ feito na v7.73 (code 204): o app tem tiles
      para as Definições Rápidas do Android — bússola, AR, nível, detector de
      metais, EMF, sol, trilha e triângulo. Cada tile é um `TileService`
      (`ModeTileService.kt`; uma classe por modo, porque o Android só mostra
      um tile por serviço) e abre a app pelo atalho `bussola://mode/<modo>`,
      que o JavaScript lê em `utils/deepLinks.ts` (`parseModeUrl`) e que o
      `CompassScreen` transforma em `openMode`: a app abre já no modo pedido,
      sem passar pelo menu. Para os usar, arrasta-se os tiles da Bússola para
      o painel de Definições Rápidas.
      **Na v7.74 (code 205)**: as Definições > Bússola ganharam uma entrada
      para os tiles (`TilesDialog`): diz em três passos como os pôr no painel
      e mostra quais já lá estão. Para saber isso, o `TileService` marca a
      entrada e a saída de cada tile (`onTileAdded`/`onTileRemoved`) em
      `TilePrefs`, e o módulo `TileStatus` leva a lista ao JavaScript.
      **Na v7.75 (code 206)**: deixou de haver oito tiles escolhidos pela app
      e passou a haver **um por cada um dos 19 modos** — a lista do diálogo
      mostra-os todos, e os que já estão no painel aparecem primeiro. A app
      não pode retirar um tile do seletor do Android (isso é do sistema), por
      isso a configuração é no painel de atalhos; o que a app garante é que
      qualquer modo pode ter o seu.
- [x] **15. Tema automático** — ✅ feito: opção "Automático" no grid de tema, com
      três estratégias (Claro/Escuro por horário 6h–18h; Sol forte/Noturno por
      horário; e "pelo sol real" via `sunEvents`, com recuo ao horário sem GPS).
      Reavalia a cada minuto e ao voltar ao primeiro plano; transição com fade de
      250 ms. Lógica pura em `themeAuto.ts`; última posição partilhada por
      `lastLocation.ts`. Testes em `__tests__/themeAuto.test.ts`.
- [x] **16. Brilho/keep-awake outdoor** — ✅ feito na v7.36: toggle "Tela sempre
      acesa" em Configurações. Aplica `FLAG_KEEP_SCREEN_ON` na janela da Activity
      (`KeepAwakeModule`, módulo nativo) enquanto o app está aberto — ideal para
      Bússola/Visão/trilha — e relembra a preferência no arranque
      (`@bussola/keepAwake`).
      **Corrigido na v7.39 (code 170)**: ligar/desligar chamava `Window.setFlags`
      na thread do JavaScript, e o Android mata a app com
      `ViewRootImpl$CalledFromWrongThreadException` (`KeepAwakeModule.setEnabled`).
      Passou a correr em `activity.runOnUiThread`, que é a única thread com
      permissão para mexer na janela.

## Ideias novas (23/09/2026)
- [x] **17. AR sobre a câmera real** — marcar sol/lua/destino com o fundo da câmera
      viva (a camada de marcadores do `CameraARView` já existe; falta unir os dois).
      **Já estava feito**: o `CameraARView` desenha a `<Camera>` do vision-camera
      (`styles.cameraLayer`) e, por cima, a camada de marcadores (`styles.markersLayer`,
      `pointerEvents="none"`), onde entram sol, lua, cardeais, alvo e marco virtual.
      A nota ficou escrita antes de o código existir e ninguém voltou a abri-la —
      a linha só não estava marcada.
- [x] **18. Backup e sincronização de notas/waypoints** — ✅ feito. A escrita
      para a nuvem existia sem leitura (`fetchCloudNotes`/`fetchCloudTracks` não
      tinham chamador) e os waypoints não falhavam com a nuvem de modo nenhum.
      Agora há um ciclo pull → merge → push no `cloudSync.ts`, igual para
      pontos, anotações e trilhas: junta por `id` (o local ganha no empate; o
      que só está na nuvem entra — é o que recupera um aparelho novo), grava o
      resultado e sobe só o que mudou. Os apagados deixam lápide
      (`syncTombstones.ts`, 90 dias) que o sync apaga na nuvem, para um ponto
      apagado não ressuscitar no arranque seguinte. Nova tabela `waypoints` no
      `rls.sql` (e no `delete_my_account`). O arranque do `CompassScreen` corre
      o sync em segundo plano; guardar/apagar um ponto repete-o; o painel de
      Configurações mostra o estado (ok / offline / falha). Testes em
      `__tests__/cloudSync.test.ts`.
- [x] **19. Nível em graus** — ✅ feito: a leitura de bolha mostra agora
      `Pitch N° · Roll N°` no lugar do `X/Y` adimensional. Usa
      `pitchRollDeg(accel)` (novo, `utils/compass.ts`): pitch do eixo Y, roll
      do eixo X, correto em m/s² e em g. O cruzamento com o teodolito continua
      a ser manual: a altura já mostra o ângulo em tempo real. **Atenção:**
      `verticalAngle` do Rezarte tem sinal provavelmente invertido — ver nota
      na 65.
- [x] **20. Widget do rumo — publicar/validar** — o `widgetService` existe. Dois
      defeitos corrigidos daqui: (A) o push do JS mandava `sendBroadcast` só com
      `setPackage` e a ação `WIDGET_UPDATE`, que não está no `<intent-filter>` do
      receiver (o manifesto só declara `APPWIDGET_UPDATE`) — nunca era entregue, e
      o widget ficava preso no último valor; agora `WidgetBridgeModule` aponta
      para o componente (`Intent(context, BussolaWidgetProvider::class.java)`) e o
      `onReceive` roda. (B) a temperatura era morta (`--°C` para sempre): não havia
      fonte. Passou a buscar `current.temperature_2m` no open-meteo
      (`fetchCurrentTemperature` em `alertsService`, com parser puro
      `parseCurrentTemperature`), atualizada no mesmo ritmo dos alertas (primeiro
      fixe + a cada 30 min) e enviada ao widget. **Validado no aparelho** (v211,
      guião do `scripts/validar-apk.sh`): widget no seletor, rumo vivo ao girar,
      pressão/altitude, tap abre o app.
      Limitação conhecida: `updatePeriodMillis="0"` — com o app fechado o widget
      congela no último valor.
- [x] **21. FOV calibrado por aparelho** — ✅ feito em v7.9: botões −/+ (60°–140°, passo
      10) que gravam por aparelho (`fovService`). A linha ficou por marcar desde 23/09.
- [x] **22. Cadência GPS econômica** — ✅ feito em v7.9: parado (4 leituras sem
      movimento) o watch relaxa para intervalo 20–40 s e filtro 20–50 m, e volta ao fino
      a andar. A linha ficou por marcar desde 23/09.

## ✅ Feitos (v7.9 e v7.10)
1. **AR sem giroscópio (v7.9)** — removido o bloqueio pelo sensor de orientação; o AR
   agora funciona só pelo rumo (heading), mesmo sem giroscópio.
2. **GPS econômico (v7.9)** — quando o usuário fica parado (4 leituras seguidas sem
   movimento), o watch do GPS relaxa (intervalo 20–40 s, filtro 20–50 m) e volta ao fino
   ao andar de novo.
3. **FOV ajustável na Visão (v7.9)** — botões −/+ (60°–140°, passo 10) salvam por
   aparelho (novidade #21 adiantada).
4. **⌖ Altura (v7.10)** — novo modo: mira no topo e na base com a inclinação + distância
   (manual ou de um waypoint ativo) → altura = D × (tan topo − tan base).
5. **🚗 Meu carro (v7.10)** — novo modo: 1 toque marca onde parou; seta, distância e
   "chegou" guiam de volta; ponto fica salvo no aparelho.

## Ideias novas (23/09/2026, 2ª leva)
- [x] **23. "Volte antes do escuro"** — ✅ feito: com a trilha gravando, o
      `TrackView` estima o ritmo médio e a distância em linha reta de volta e
      mostra a hora-limite para começar a regressar antes do pôr do sol (com
      20 min de margem). Passada a hora, o cartão fica em vermelho e dispara uma
      notificação (`showReturnBeforeDarkNotification`) uma vez por sessão, para
      o aviso chegar com o telemóvel no bolso. Lógica pura em
      `src/utils/returnBeforeDark.ts`; testes em `__tests__/returnBeforeDark.test.ts`.
- [x] **24. Rastreio ao vivo por link** — ✅ feito na v7.19 (30 min, expira sozinho).
- [x] **25. Foto com rumo** — ✅ feito: ao tirar a foto, a `FieldNotesSheet`
      grava o rumo da bússola daquele instante (`heading` em `FieldNote`) e a
      anotação mostra `🧭 137° SE`; sem foto, guarda o rumo atual. O campo vai
      também no push para a nuvem, é opcional (anotações antigas sem ele são
      toleradas) e sobrevive ao backup. Testes em `__tests__/fieldNotes.test.ts`.
- [x] **26. Metrônomo de passo** — ✅ feito nos modos 👣 Cadência. Bipe agudo
      (1,2 kHz) + vibração por pulso. Dois gatilhos:
      - ⏱️ **No tempo**: BPM ajustável em −/+ de 5 entre 90 e 160 (default 120,
        persistido em `@bussola/cadenceBpm`), contagem de passos e pulso visual
        sincronizado.
      - 🦶 **No seu passo** (v7.35): o acelerômetro sente o impacto real do pé
        no chão e o bipe acompanha a caminhada; contagem de passos reais
        (modo persistido em `@bussola/cadenceMode`).
      Pausar não perde a contagem; sair do modo reinicia. "Kefera, abre o
      metrônomo" reconhece o modo.
- [x] **27. Triangulação offline por rumos** — feito (v7.68, code 199). O modo
      Triângulo ganhou **duas abas**: "Por rumos" (o observador muda de sítio e
      mira o alvo duas vezes; cruzam-se os dois raios) e "Por marcadores" (a
      ressecção: os marcos são conhecidos, e quem mira é que se estima a posição).
      O cálculo deixou de ser a fórmula trigonométrica antiga — que errava por
      centenas de metros — e passou a ser a interseção de círculos máximos em
      vetores (`utils/triangulate.ts`), com o teste a recuperar a posição de
      quem mirou a menos de um metro.

## ✅ Feitos (v7.11)
1. **Bússola adaptativa** — a suavização do rumo agora muda de intensidade: rápida
   quando você caminha/vira (α 0.45) e forte quando está parado (α 0.08), reduzindo a
   tremedeira.
2. **Visão: zoom e lanterna** — pinch (gesto) + botão de zoom (×1…×6, multiplica o
   neutral) e lanterna liga/desliga 🔦.
3. **Trilha: GPX podado** — antes de exportar, os pontos passam pelo Douglas–Peucker
   (tol. 0.00002° ≈ 2,2 m) → arquivo menor e linha mais limpa; e o ganho/perda de
   elevação ignora variações < 1,5 m (barulho do altímetro).

## ✅ Feitos (v7.12)
1. **Rumo de volta sempre visível** (ideia #40) — abaixo do rumo atual aparece a
   direção inversa (graus + ponto cardeal), sem precisar calcular nada.

## ✅ Feitos (v7.13)
1. **Atalho em linha reta na trilha** (ideia #34) — no retorno, ative "⚡ Ver atalho" e
   veja a distância e o rumo direto ao início (e o rumo de volta) para cortar caminho.

## ✅ Feitos (v7.14)
1. **Verificação pelo Sol** (ideia #45) — na calibração, aponte o topo do aparelho ao
   sol e o app compara a leitura média com o azimute solar real (±6° de tolerância) e
   diz se o norte está deslocado para a esquerda/direita.

## ✅ Feitos (v7.15)
1. **Novo modo: Triangulação** (ideia #33) — aviste o mesmo alvo distante de 2 lugares
   (topo do aparelho apontado ao alvo + toque em Avistar); o app cruza os rumos
   geográficos, estima a coordenada do alvo e permite adicioná-lo como waypoint.
   (A estimativa de posição própria por 2 marcos — #27 — continua pendente.)

## ✅ Feitos (v7.16)
1. **EMF: ambiente, vibração e ponto quente** — botão "🍃 Ambiente" fixa a referência e
   a barra passa a escalar pelo Δ (variação fica visível); vibração a cada pulso mesmo
   sem som; "📌 Ponto quente" guarda um waypoint na sua posição com a leitura atual.

## ✅ Feitos (v7.17 · code 148)
1. **Ponto por voz** (#4) — "marca este ponto como X" salva a posição atual sem tirar
   as mãos do caminho.
2. **Odômetro** (#5) — distância de hoje, da semana e dos últimos 7 dias.
3. **Kefera conta o histórico** (#10) — a assistente responde sobre hoje, ontem, a semana
   e a trilha mais longa já percorrida.
4. **Bloqueio por PIN** (#31) — PIN de 4 dígitos ao abrir o app (criar, trocar, remover).
5. **Backup completo** (#38) — exportar/restaurar pontos, trilhas, notas, declinação e
   configurações em um JSON.
6. **Leitura em mil** (#32) — azimute também em milésimos (6400).

## ✅ Feitos (v7.18 · code 149)
1. **Aviso de atualização corrigido** — `versionService.ts` volta a identificar a build
   corrente; o `version.generated.ts` passa a ser sincronizado no commit, então o
   "prompt de update" funciona.
2. **Dial mais compacto** — mostrador menor e cabeçalho com mais espaço, para o link do
   Painel não cobrir a tela.
3. **Infra de CI/CD** (sem mudança visível no app) — RLS do Supabase para
   `virgin_memory`/`tracks`/`notes`/`app_version`, gate de lint+teste no build do APK e
   gravação automática de `app_version` no Supabase ao publicar.

## ✅ Feitos (v7.19 · code 150)
1. **Rastreio ao vivo por link** (#24) — botão 📡 no SOS abre uma sessão de 30 min e gera
   um link que qualquer pessoa abre no navegador para acompanhar a posição. O app faz
   push da posição a cada 10 s para a tabela `live_shares`; o viewer
   (`web/live.html`, publicado no GitHub Pages) consulta a RPC `get_live_position` a
   cada 5 s. Sem websocket: é polling.

## ✅ Feitos (v7.20 · code 151)
1. **Controle único de sessão** — botão para **parar** o rastreio, retomada da sessão ao
   reabrir o app e primeiro fix enviado antes de o timer começar (falha de upsert aborta).
2. **Viewer com estado do sinal** — `● AO VIVO`, `● SEM SINAL` (fix > 25 s), `🛑`
   encerrado, `⏳` expirado, `⌛` aguardando o primeiro fix e `📡` offline, com backoff
   exponencial até 30 s e pausa quando a aba fica em segundo plano.

## ✅ Feitos (v7.21 · code 152)
1. **Assinatura de release sem fallback** — o `build.gradle` não cai mais no keystore de
   debug: se `ANDROID_KEYSTORE_FILE`/`PASSWORD`/`KEY_ALIAS`/`KEY_PASSWORD` faltarem, o
   `assembleRelease` aborta com a lista do que falta. `publicar.sh` passa a carregar o
   keystore de `~/.bussola-keystore/`. Motivo: build local e CI assinavam com chaves
   diferentes, e um APK assinado com a chave errada não atualiza por cima do instalado.
2. **Typecheck no CI** — `npm run typecheck` (`tsc --noEmit`) entra no gate junto com
   lint e testes.
3. **Refatoração de telas** — `CompassScreen` (2058 → 1293 linhas) e `SettingsModal`
   (1328 → 449) foram quebrados em componentes e estilos, eliminando ~8 blocos de
   switch/radio repetidos à mão. Sem mudança visual: os 115 blocos de estilo extraídos
   são idênticos aos originais.
4. **Limpeza** — APIs duplicadas de live-share e 2 scripts SQL abandonedos removidos;
   changelog das versões 149–151 escrito.

## ✅ Feitos (v7.22 · code 153)
1. **Rumo no rastreio ao vivo** — o `LocationFix` passou a carregar o rumo sobre o solo
   (`coords.heading`) e o `pushLiveFix` o repassa. O viewer já mostrava "rumo NN°"
   quando `p.heading != null` (`web/live.html:137`), mas o app mandava `null` fixo: o
   recurso existia na tabela, na RPC e no viewer sem nunca poder aparecer. Parado, o
   Android não fornece *bearing* e o campo vai `null` — omitido de propósito.
2. **`LiveSession.userId` removido** — o campo saía sempre como `''` e só era lido com
   fallback para `ensureCloudUser()`. Era armadilha: com um id na sessão, o insert usaria
   um usuário e o `stopLiveShare` outro, e a linha ficaria órfã na tabela. Agora a
   identidade tem fonte única, a mesma no push e na remoção. 3 testes novos, todos
   verificados por mutação.

## Ideias novas (27/09/2026, 6ª leva — outras ideias e melhorias)
Saem de uma revisão de código feita na v7.22. As três primeiras fecham riscos que
foram encontrados de verdade, não ideias soltas.

### Risco / processo
- [x] **50. 🔏 O CI confere a assinatura do APK** — feito. O `assembleRelease` passava
      porque as env vars existiam, não porque a chave era a certa. Agora há um passo
      "Confere a assinatura do APK" **antes** de publicar, e o mesmo gate no
      `publicar.sh`: `apksigner verify --print-certs` compara o SHA-256 com
      `android/app/release-cert.sha256` e aborta se não bater. O fingerprint esperado
      entrou no filtro de paths do CI, então trocar o valor também dispara build.
      Testado nos três caminhos: APK de produção passa, APK assinado com outra chave
      aborta, SDK ausente aborta.
- [x] **51. 🔗 `version.properties` × `version.generated.ts` podem divergir** — feito. Um
      passo "Confere coerencia da versao" compara os dois no CI, antes de qualquer build.
      O arquivo gerado é reescrito a cada build pelo Gradle, mas é versionado: o valor
      commitado podia divergir do `version.properties` e o app anunciaria uma versão que
      não corresponde ao que foi compilado. Também entrou no filtro de paths o próprio
      workflow, para que mudar o pipeline dispare build em vez de ficar sem teste.
- [x] **52. 🔐 Assinar só no CI** — o aparelho é `f2fs` e não aplica bits de permissão
      (testado: um arquivo `600` de root é legível por `nobody`), então a senha do
      keystore fica exposta a qualquer processo no aparelho. Movendo o keystore para
      fora — o `--clobber` e os secrets já funcionam — o aparelho nunca vê a chave.

      **Premissa reconfirmada a 2026-10-04**, e é exacta: `su nobody -c cat`
      leu um `600` de root em `/root`. O mount é mesmo `f2fs ... user_xattr,
      acl, ...`.

      **O que trava a ideia, e é o que este parágrafo existe para impedir**: o
      CI tem a chave certa, mas *não se consegue provar*. O secret
      `ANDROID_KEYSTORE_BASE64` é write-only — nem o `gh` nem ninguém o lê de
      volta. O que se confirma é o que já foi provado: três builds seguidos
      (161, 162, 163) saíram do CI e o gate "Confere a assinatura do APK"
      comparou o certificado com `android/app/release-cert.sha256`
      (`a793040…ae77`), batendo certo. O keystore local tem o mesmo
      certificado.

      Apagar `/root/.bussola-keystore/` sem uma cópia fora daqui deixa a chave
      num sítio só, desse sítio não se consegue recuperar, e o pior caso não é
      perder um build: é o Bússola deixar de poder ser actualizado para sempre,
      porque o Android exige a mesma chave e a fuga seria mudar o
      `applicationId` — cada utilizador a perder trilhas, notas e waypoints ao
      reinstalar. Hoje a chave está em dois sítios e um deles é fraco em
      permissões; isso é melhor do que num só e irrecuperável.

      O risco já não é o "segredo trocado em silêncio": o gate "Confere a
      assinatura do APK" compara o certificado com o que está no repositório, e
      uma chave diferente aborta o build antes de publicar seja o que for. O
      risco é só a chave **desaparecer** — aí não há build nenhum, e recuperar
      passa por ter cópia noutro sítio.

      **Feito a 2026-10-10**, nesta ordem:
      1. Backup cifrado (AES-256, PBKDF2 200k) e **verificado por ida e volta**:
         descifrei-o, abri o keystore com `keytool -list` e o certificado deu
         `A7:93…:AE:77`, igual ao de `release-cert.sha256`. Dentro vão o
         keystore, o `password.txt` e um `LEIA-ME.txt` com o alias e o
         certificado; o `ks.b64` ficou de fora por ser o mesmo keystore em
         base64. SHA-256 do `.enc`: `562ce813…d4a1a5`.
      2. `/root/.bussola-keystore/` apagado com `shred`, e varri o aparelho à
         procura de cópias — nenhuma em claro do Bússola sobrou.
      3. `publicar.sh` já não lê `~/.bussola-keystore/`: sem `ANDROID_KEYSTORE_*`
         aborta antes do build, e se o directório voltar a existir avisa que o
         arquivo já não é usado. Assim um `publicar.sh` a correr por engano já
         não assina nada com a chave que actualiza o app de toda a gente.
      4. `PUBLICACAO-ATUALIZACAO.md` actualizado.

      **Falta o dono passar a cópia cifrada para o pendrive** — e apagá-la da
      pasta `Download` depois, conferindo o SHA-256 no destino. A cópia actual
      está em `/sdcard/Download/bussola-chave-producao-2026-10-10.enc`, ou
      seja, ainda dentro do aparelho: mais segura do que a chave em claro, não
      mais segura do que o aparelho.

      Uma coisa que isto não resolve, e que é do mesmo feitio: este aparelho tem
      as chaves de produção de outros projectos na mesma postura fraca
      (`gps-pro/gpspro.keystore` está mesmo na pasta `Download`). Não são
      minhas para mexer, mas o `--clobber` do CI não protege ninguém lá.

### Produto
- [x] **53. 📜 Changelog acumulado** — o `changelogFor` mostra só a entrada da versão
      atual. Quem salta do cod 80 para o 153 vê uma linha e não sabe o que houve no
      meio. Acumular as entradas entre a última versão vista (guardada no
      AsyncStorage) e a atual.
      **Fechado na v7.27 (code 158)** com `changelogBetween()` em
      `services/changelog.ts`: acumula o intervalo, grava-se ao *fechar* o modal
      (a gravação ao abrir perdia o intervalo se o processo morresse com o modal
      na tela) e uma entrada repetida em vários builds aparece uma vez só.
- [x] **54. 🧭 Rumo magnético como reserva** — ✅ feito junto da auditoria pós-v7.26
      (bug nº 4 do commit `362b41b`). `resolveLiveHeading()` em `liveShareService.ts`
      prefere o bearing do GPS e cai na bússola magnética quando ele vem `null` — que é
      o caso do SOS com o aparelho parado no bolso, que é justamente onde o viewer
      ficava sem rumo. Normaliza para 0-360 e trata NaN/Infinity como ausente. O
      `EmergencyModal` passa o rumo num ref para o interval de 10 s. 4 testes em
      `bugfixes.test.ts` + 4 em `liveSession.test.ts`.
- [x] **55. ⏱️ Tirar o "SEM SINAL" piscando** — app empurra a cada 10 s e o viewer
      considera stale acima de 25 s. **Causa raiz confirmada: não era folga do viewer.**
      Com o app em background o Android estrangula o `setInterval` e o `LocationManager`
      para de entregar fix — o caso de uso real (aparelho no bolso durante uma emergência).
      Implementado na 155: `LiveTrackingService` (foreground service `location`) + módulo
      `LiveTracking` + `ACCESS_BACKGROUND_LOCATION`/`FOREGROUND_SERVICE_LOCATION`, com
      notificação persistente e ação "Parar"; sem a permissão o app avisa em vez de prometer
      que funciona. 9 testes em `__tests__/liveTracking.test.ts`.
      Não aumentar o stale do viewer — isso só mascara o sumiço.
      **Fechado em 2026-10-04**: verificado em campo no aparelho, e o `● AO VIVO`
      aguentou com a tela travada. Era o que faltava desde a 155 — o código estava
      pronto há 22 builds e nenhuma das suítes apanha *throttling* do Android, que
      só existe no aparelho. Uma dívida que só o campo fecha é uma dívida que
      nenhuma CI pode fechar; fica escrito para a próxima não a contar como feita
      só porque compila.

- [x] **55b. 💀 Processo morto ≠ timer estrangulado** — a #55 fecha o caso do
      *throttling*: com o processo promovido, o `setInterval` do `EmergencyModal` volta
      a puxar. O serviço é `START_STICKY`, então o Android recria o processo se ele
      morrer — **mas quem faz o push continua sendo o JavaScript**, e o `setInterval`
      só nasce de novo quando o modal do SOS monta e chama `getActiveLiveSession()`.
      Ou seja: se o app for morto de vez (não estrangulado), o rastreio continua no
      `live_shares` com a última posição e o viewer marca `● SEM SINAL` de forma
      permanente, sem nenhum aviso de que a sessão ainda consta como ativa.
      **Diferente da #55 e mais grave:** lá o sumiço é temporário, aqui é definitiva
      enquanto ninguém reabrir o modal. O conserto é mover o push para dentro do
      `LiveTrackingService` (o serviço passa a ter a própria posição e a fazer o upsert),
      o que exige location no serviço e não só `startForeground`. Levanta também a
      questão de expiração: quem apaga a linha quando o prazo passa se o JS não
      volta? Teste de campo no mesmo roteiro da #55, com o app forçado a morrer
      (adb kill do processo).
      **Fechado na v7.27 (code 158)**: o serviço passou a ser dono do push
      (`LiveTrackingSession.kt`), com `START_REDELIVER_INTENT` para o Intent
      voltar com o processo e `ownerRef` para dois autores não oscilarem o
      `updated_at`. **Teste de campo de 2026-10-04**: com a paragem forçada a
      partir das definições, o link passa a `● SEM SINAL` e deixa de actualizar
      — e está certo. A paragem forçada pelo utilizador põe o pacote em estado
      *stopped*, e o Android recusa-se a recomeçar serviço, alarme ou o que for
      até alguém abrir o app; nenhum `START_STICKY` sobrevive a isso, porque o
      sistema não está a matar o processo por falta de memória, está a dizer que
      não quer que corra.
      **O caso que este `START_REDELIVER_INTENT` cobre continua por verificar**
      e é o mais barato de todos: matar o processo por fora, sem marcar o
      pacote — `adb shell kill -9 $(adb shell pidof com.bussola.app)`. O
      `am force-stop` não serve (marca o pacote como *stopped*, o que é o
      teste de hoje) e o `am kill` também não (só mata processos em cache, e
      um serviço em primeiro plano não está). Com o `kill -9` o sistema tem de
      reerguer o serviço e redelregar o Intent; se o link continuar a andar, o
      `onStartCommand` está a fazer o que deve.

- [x] **56. 💥 Relatório de crash** — feito, e sem Sentry. A ideia sugeria o Sentry
      porque dá o stack real, mas o que se pede aqui é mandar o stack e o
      dispositivo de quem usa uma app de emergência para um serviço de terceiro —
      isso é uma decisão do dono, não uma conversa de implementação. A
      infraestrutura para receber já existia, e é o que torna a alternativa
      pequena: `scripts/crashes.sql` entra pelos seis ficheiros que o CI aplica
      sozinho, e o verificador passa a exigir que a tabela existe (que é o que
      impede que o ficheiro fique meses por correr, como aconteceu com o
      `rls.sql`). O que se guarda chega para fechar o bug — mensagem, stack,
      versão, quando, e um fingerprint para contar — e não chega para fazer uma
      lista de quem usa a app: sem device id, sem nome, sem coordenadas.
      O relatório sai no arranque seguinte, nunca durante o crash: uma app que
      acabou de partir não tem rede garantida, e um reporter que lança dentro do
      tratamento do erro é um crash que se reproduz sozinho. Se o Supabase
      recusar, o relatório fica na fila e desiste ao fim de três tentativas — um
      crash sem rede não pode ser um relatório perdido, que era o problema que
      veio resolver. `ErrorUtils` no `index.js` apanha o que o `try/catch` não
      apanha, e um `CrashBoundary` novo apanha o erro de render, que é o caso mais
      comum nesta app e não chegava a lado nenhum. Só JavaScript: um crash nativo
      é outro mecanismo e não é o que mais interessa, porque o bug mais caro e
      mais silencioso aqui não é uma exceção, é o `Log.w` e o link parado quando
      o push do serviço falha. Um reporter de crash não apanha isso.
- [x] **57. 🧪 Testes dos componentes extraídos** — feito. 12 testes para as primitivas de
      `settings/primitives.tsx`, cobrindo a fiação de `onPress` (que é onde a refatoração
      poderia ter quebrado em silêncio), a área clicável de cada linha, `disabled` e as
      cores Selected/unselected. Sete mutações foram aplicadas no fonte de propósito
      para conferir que os testes detectam: as sete derrubaram a suíte.
- [x] **58. 🧪 Teste do `live.html`** — já existia. `__tests__/liveViewer.test.js` tem 13
      casos cobrindo stale, expiração, erro de rede, polls sobrepostos e aba oculta. Este
      item foi anotado como pendência por engano e está encerrado.
- [x] **59. 🏗️ Build local do Android** — encerrado sem implementação, de propósito.
      O objetivo original era deixar o `assembleRelease` local funcional, mas o usuário
      trabalha **num celular, sem máquina potente**, e o diagnóstico de 29/09 selou a
      questão: o `assembleDebug` levou ~5 h, o `clang++` do NDK roda sob emulação
      `qemu-x86_64` e o próprio aparelho reiniciou no meio do build, que não é
      retomável (morrer no meio = trabalho perdido, e só o `.cxx/` já gravado
      escapa). Descartar o build local e deixar o CI compilar é mais rápido, mais
      barato e não consome a bateria de quem está no campo. **Regra: nunca buildar
      localmente neste setup** — commitar e deixar o `build-apk.yml` rodar.
- [x] **60. ☀️ Lembrar de conferir o norte pelo Sol** — feito na v7.23. A conferência
      exige apontar o aparelho para o Sol e segurar 12 leituras por 3 s, então não dá
      para rodá-la sozinha: o app só pode lembrar. Ele guarda quando foi a última
      conferência que deu certo e, passados 30 dias sem uma, mostra um banner
      dispensável com atalho para a calibração. Três decisões vieram do caso de um
      sensor ruim: (1) só conta a conferência que deu certo, senão o app cala justamente
      quando o norte está torto; (2) o banner só aparece com GPS e Sol acima do
      horizonte, senão volta sem que o usuário possa fazer nada; (3) quem nunca calibrou
      continua recebendo o modal de sempre — o banner é para quem já tem calibração.

## Ideias novas (23/09/2026, 3ª leva — melhorias em modos existentes)
- [x] **28. Teodolito com altura direta** — ✅ feito. A distância do waypoint
      ativo já entrava sozinha na fórmula (`HeightView` mostra o chip "usar
      alvo"); faltava a média de N leituras. Agora cada captura (topo ou base)
      é a média das últimas ~15 leituras do `verticalAngle`, o que come o tremor
      da mão — sem ela, dois ângulos tremidos perto de 0° fazem a diferença de
      tangentes saltar dezenas de metros. Fórmula e média puras em
      `utils/height.ts` (`heightFromAngles`, `meanAngle`), testadas em
      `height.test.ts`.
- [x] **29. SOS com contexto** — feito. Alerta de emergência inclui % de bateria e operadora/rede (nativo `NetworkInfo`) no texto e resumo.
- [x] **30. Aviso de desvio de rota** — ✅ feito na v7.37: no retorno pela trilha,
      a distância ao traço (polilinha, não só vértices) é medida sempre; a mais
      de 30 m entra um banner "⚠️ Fora da rota" com o rumo e a distância até o
      trajeto, mais uma vibração na transição
      (`distanceToTrackPath` em `trackProjection.ts`).

## Ideias novas (23/09/2026, 4ª leva)
- [x] **31. 🔐 PIN/biometria no app** — trancar o app (privacidade, útil ao compartilhar
      o telefone). Configurável em Configurações.
      **PIN feito na v7.17** (`LOCK_PIN_KEY` em `preferencesService`): criar, trocar,
      remover. **Falta a biometria** — não há `BiometricPrompt` nem dependência nenhuma
      em `src`, portanto quem já destravou o telemóvel com o dedo tem de escrever o PIN
      à mesma. A linha fica aberta pelo que falta, como a #41.
      **Fechado na v7.68 (code 199)**: o que a nota dizia estar em falta já estava
      escrito — `BiometricModule.kt` (com `androidx.biometric`, registado no
      `MainApplication`), `services/biometric.ts` e o botão 👆 no `LockScreen` — mas
      a linha nunca foi marcada, porque ninguém pegou no código para ver. **O que
      faltava de facto era o resto do bloqueio**:
      - **Voltar a trancar ao sair do fundo.** O bloqueio só existia na abertura
        (`App.tsx` lia o PIN uma vez), que é a única altura em que ninguém empresta
        o telemóvel com o app aberto — o caso que o bloqueio existe para cobrir.
        Agora há um `AppState` que marca quando o app foi para segundo plano e
        volta a pedir o PIN ao regressar, depois de uma janela de tolerância de
        30 s (uma calculadora, uma chamada não trancam o telemóvel). A decisão
        está em `src/utils/appLock.ts`, pura e testada (`__tests__/appLock.test.ts`).
      - **Biometria ligável e desligável.** Antes era automática: se o aparelho
        tivesse digital registada, o dedo destrancava o app — sem o utilizador
        poder escolher. Agora há um interruptor em Configurações → Segurança, que
        só aparece quando há PIN definido; quando o aparelho não tem biometria, a
        linha diz isso em vez de prometer uma opção que não funciona. A
        preferência é `@bussola/lockBiometric` (ligada por omissão).
      - O atalho interno da biometria (a string vazia que o `LockScreen` passa
        ao destrancar) só passa quando a biometria está ligada — senão o PIN
        deixava de ser a única porta.
      O resto já estava feito e não foi mexido: PIN de 4 dígitos com confirmar,
        alterar e remover (`SecuritySection` + `PinDialog`), e o ecrã de bloqueio
        (`LockScreen`) por cima de tudo, com o PIN pedido ao abrir.
- [x] **32. 🧭 Leitura em mil (militar)** — alternar azimute entre graus e **milésimos**
      (mrad/"mils", 6400/6000). Bom pra quem usa bússola tática.
      **Fechado na v7.23 (code 153)**: `MILS_PER_DEG` em `utils/compass.ts` e a
      opção que escreve o azimute em milésimos na `CompassScreen`. A linha ficou
      por fazer durante as versões todas; o código estava lá desde o primeiro
      backlog.
- [x] **33. 📸 Waypoint pela câmera** — marcar um ponto distante sem chegar perto: 2+
      avistagens de lugares diferentes cruzam os rumos e **estimam a coordenada**
      (complemento da triangulação #27, usando teodolito + AR).
      **A v7.68 (code 199) deu-lhe o ecrã que faltava**: o painel existia
      (`WaypointTriangulation`, do commit `6109c35`) mas não era desenhado em
      lado nenhum — ficou atrás de um wrapper órfão. Agora vive na aba "Por
      marcadores" do modo Triângulo, com a conta certa: quem mira o marco A
      com a agulha em α está no raio que sai de A com o rumo α+180°, e o
      cruzamento dos dois raios invertidos é a posição de quem mirou.
- [x] **34. 🗺️ Atalho de volta (linha reta)** — na trilha, além do retorno pelo trajeto,
      mostrar o rumo direto ao início ("em linha reta") para encurtar quando dá.
- [x] **35. 🔲 QR de localização** — feito (v7.65). Gerar QR com as coordenadas
      (`geo:`) para outro aparelho ler/abrir em mapa. Tipo "compartilhar sem redes
      sociais". Adicionado ao modal de coordenadas com botões copiar/compartilhar.
- [x] **36. 🌡️ Heatmap "onde estive"** — ✅ feito: o modo Mapa tem uma segunda
      aba, "Onde estive". As posições por onde a app passa ficam registadas
      (`whereaboutsService.ts`, `AsyncStorage`, uma semana, amostragem preguiçosa:
      15 m **e** 20 s), e o mapa de calor (`utils/heatmap.ts` + `WhereaboutsHeatmap`)
      agrupa-as numa grelha de 40 m: azul onde se passou, vermelho onde se
      esteve, com a escolha "Hoje" ou "7 dias" e a escala de cores por baixo.
      Sem tiles e sem rede, como o resto do app (#93).
- [x] **37. 🔗 GPX por link** — além do arquivo, gerar link curto da trilha salva na
      nuvem para compartilhar (email/WhatsApp).
      **Feito na v7.76 (code 207)**: o botão "Link" ao lado do GPX cria uma
      partilha na nuvem (`track_shares`, com token e validade de 30 dias) e
      manda o link pelo menu de partilha do sistema. O link não leva os dados:
      leva um token no hash, e a página `web/gpx.html` lê a trilha pela
      `get_track_share`, mostra o percurso e deixa descargar o GPX. A
      `get_track_share` é `SECURITY DEFINER` e valida tudo — token certo,
      não expirado, e a trilha a ser do dono da partilha; nunca devolve
      `user_id`. O GPX da página é byte a byte o mesmo que o do app (há um
      teste de paridade, como o da geometria do mapa). O que fica de fora: a
      app não pode revogar o link sem o owner apagar a linha, e o link não
      tem “ver no Google Maps” com o percurso todo — só o GPX e o mapa
      desenhado.
- [x] **38. 💾 Backup completo** — exportar tudo (notas, waypoints, trilhas, calibrações,
      declinação, FOV) como um JSON/PDF para restaurar/transferir.
      **Feito na v7.17** (JSON, com validação de `fileVersion` reforçada no commit
      `2d8b204`). O **PDF** é o que continua por fazer, e já está coberto pela #44
      (relatório da caderneta) — esta linha fecha pela parte que era exportar/restaurar.
- [x] **39. ⚠️ Aviso de bateria do sistema** — feito. Banner alerta quando o app não está isento de otimização de bateria; oferece "Permitir sem restrição" (direto ao diálogo) ou abrir configurações, com opção de ocultar. Implementado com módulo nativo `BatteryOpt` + `BatteryOptBanner`.
- [x] **40. 🧭 Melhoria: rumo inverso sempre visível** — mostrar o rumo de volta em tempo
      real (não só no retorno de trilha), útil em navegação de retorno simples.
- [x] **41. 🛠️ Gesture de pinch na Visão** — ✅ feito (code 187). A v7.11 anunciou
      "pinch (gesto) + botão de zoom" e só o botão existia; a v7.32 corrigiu o
      texto para não prometer o que não havia. O gesto entrou na build 187 sem
      `react-native-gesture-handler`: o vision-camera 5.2.3 já traz pinça nativa
      (`enableNativeZoomGesture` + `ScaleGestureDetector` no Android). A única
      trava era o prop `zoom` (numérico) não poder coexistir com o gesto — o
      `CameraARView` passou a setar o zoom imperativamente pelo
      `cameraRef.controller.setZoom` nos botões ×1–×6, e o rótulo lê o zoom
      real do controller (inclusive o que o pinch moveu) a cada 300 ms. O
      `wn_campro_desc` voltou a dizer "pinça ou botões" nos três idiomas — e
      agora é verdade.
- [x] **42. 🎨 Tema "sol forte"** — ✅ feito: novo tema `sun` (8º), contraste
      máximo para leitura sob o sol: branco puro e preto puro (21:1), bordas
      quase pretas, cores saturadas escuras o suficiente para passarem 4.5:1
      sobre branco, sem cinzentos nem transparências. Aparece na grelha de
      temas ao lado do Claro; persistência automaticamente válida (a lista de
      temas é a fonte da verdade).
- [x] **43. ⚡ Performance: memoizar marcos** — ✅ revisado: já está memoizado.
      `activeTarget` (`CompassScreen.tsx:897`), `virtualMarker` (:964) e
      `assistantWaypoints` (:1169) são `useMemo` com as dependências certas
      (`waypoints` + lat/lon/alt). O recálculo por fix é inerente — distância e
      rumo a um marco mudam mesmo com a posição — e é O(N) de trig barato para
      N pequeno; os skills leem `wp.distance/bearing` já prontos e caem no
      `ctx.latitude/longitude` quando são `null` (`skills.ts:441`). Sem ganho
      real em mexer.
- [x] **44. 🧾 Caderneta: exportar relatório** — feito. Botão "Exportar relatório" na caderneta gera relatório com notas, coordenadas, altitude, rumo, mapa e foto (compartilhável via Share como texto; cobre PDF/relatório).
- [x] **45. 🧪 Verificação cruzada da calibração** — comparar o norte do app com o
      azimute do sol naquele horário/local (didático, combina Sol + bússola).

## Ideias novas (23/09/2026, 5ª leva — EMF)
- [x] **46. 🧲 EMF com calibração magnética** — ✅ feito. O `EmfReaderView` passa
      cada amostra pelo `applyCalibration` (hard/soft-iron) antes de calcular a
      magnitude e as componentes X/Y/Z: sem isso o offset do próprio aparelho
      entrava na leitura e ela variava com a orientação, não só com a fonte. A
      calibração chega por prop do `CompassScreen` (novo state que espelha o
      `calibrationRef`) e é lida por ref dentro do sensor, para trocar a
      calibração sem reabrir o magnetômetro. Um chip mostra se está aplicada e,
      se não estiver, abre a tela de calibração num toque.
- [x] **47. 🧭 EMF: direção da fonte** — ✅ feito: três pastilhas X/Y/Z com as
      componentes filtradas (EMA) e a dominante destacada. Com linha de base
      ("🍃 Ambiente") o dominante é o eixo que mais se afastou do ambiente —
      aponta para a anomalia enquanto caminha; sem ambiente, é o de maior
      magnitude (o que depende da orientação do aparelho). Legenda explicita:
      "Eixo dominante: X". Lógica pura e testada em `utils/emf.ts`.
- [x] **48. 🗺️ EMF: levantamento geolocalizado** — ✅ feito: o botão "🖍️ Marcar
      leitura" grava a leitura actual (magnitude em µT, desvio face ao ambiente
      e nível de 0 a 1) com a posição do GPS. As marcações ficam no
      `AsyncStorage` (`emfSurveyService.ts`) e o painel de levantamento
      desenha-as no `EmfSurveyMap`: cada ponto com a cor do nível que a leitura
      tinha, o número ao lado, o trajecto entre leituras e a posição actual
      marcada a-ringue. Aponta-se um ponto ou limpa-se tudo. É a parte
      geolocalizada do heatmap: sem base cartográfica, como o resto do app
      (ideia #93).
- [x] **49. ❄️ EMF: travar leitura** — ✅ feito: chip ❄️ Congelar ao lado do valor
      (torna-se ▶️ Retomar). Enquanto congelado o subscription é ignorado —
      ecrã, barra, histórico, min/máx, bipes e vibração ficam no último valor,
      e o 📌 Ponto quente marca o pico congelado. "🍃 Ambiente" fica
      desativado (o valor em ecrã já não é o ambiente). Ao sair do modo a
      leitura volta a correr.

## Ideias novas (29/09/2026, 7ª leva — pós-auditoria)
Saem da auditoria dos bugs corrigidos (commit 8dc0c59). Não repetem ideias já
existentes e focam em reduzir riscos ou em usabilidade percebida pela Kefera.

### Risco / processo
- [x] **61. 🐢 Acelerar o build local** — encerrado junto com a 59, mesmo motivo: sem
      máquina potente, não há o que acelerar. Fica o registro do diagnóstico, porque
      ele explica a lentidão caso alguém tente de novo: o plugin
      `io.invertase.gradle.build:1.5` do
      notifee só resolve com rede (`--offline` falha) e o `clang++` do NDK roda sob
      emulação `qemu-x86_64` (o que explica ~5 h para o `assembleDebug`). O cache do
      CMake é válido — só o que muda o hash de configuração força recompilar tudo.
- [x] **62. 🧪 Autoteste de campo** — feito. Novo modo 🧪 no launcher que valida no
      próprio aparelho: (1) acelerômetro em repouso entre 0,98 g e 1,02 g, (2) norte
      parado com variação ≤ 2° numa janela de 5 s, (3) resposta do `verticalAngle` à
      inclinação. Mostra **✓/✕ com os números** e o que era esperado, não só um
      veredito. Lógica pura em `src/services/sensorSelfTest.ts` (testável sem mock) +
      painel `SensorSelfTestView`. Três decisões vindas do caso do sensor ruim:
      (1) a escala do acelerômetro é **detectada** (Android entrega m/s², iOS entrega
      g) e não assumida, senão o repouso reprovaria num aparelho correto; (2) o norte
      parado é medido com quebra de 0/360, senão o teste reprovaria justamente onde a
      bússola é mais estável; (3) sem calibração magnética o painel **avisa** em vez
      de reprovar, porque aí a culpa é da calibração e não do sensor. 23 testes,
      com 4 mutações confirmadas.

      **Correção em campo (v7.26, code 157):** o primeiro teste reprovou no
      aparelho do usuário com `1,05–1,4 g`. Duas coisas saíram disso. A boa:
      ler 1,05 e não 9,8 confirmou que a **detecção de escala funcionou** — é
      a parte que eu mais temia, porque errá-la reprovaria qualquer aparelho.
      A má: `1,4` é aceleração real, não sensor ruim, e o painelPuniu o
      sensor por um toque do usuário. Duas correções, ambas de projeto e não
      de número: (1) a janela passou a **descartar 1 s de acomodação**
      (`WARMUP`), porque a coleta começava no instante do toque; (2) o
      veredito deixou de ser booleano e virou `ok`/`moved`/`fault`. Reprovar
      "o aparelho mexeu" mandava o usuário atrás de um defeito que não
      existe. A classificação usa **mediana**, não média: um pico isolado de
      1,4 g numa janela de 8 amostras joga a média para 1,06 e acusaria um
      sensor perfeito — a mediana responde onde o aparelho estava parado, que
      é a pergunta certa. `MOVED_SPREAD_G` (0,5 g) existe para o caso de
      nível errado *e* dispersão larga, que é movimento, não ganho torto.
      10 testes novos, 4 mutações confirmadas.
 - [x] **63. 🔇 Relatório de bug com dados de sensores** — feito. "Ajuda → Relatar um
      problema" abre um diálogo com campo de texto; ao enviar, o relato vai para a mesma
      tabela dos crashes com `message = "[relato] …"` e o trecho dos sensores na coluna
      nova `sensor_log`. O `sensorLogService` mantém um ring buffer em memória (últimos
      60 s, uma amostra por segundo, alimentado no callback do acelerómetro do
      `CompassScreen`) com ax/ay/az, mx/my/mz, heading e a **qualidade** do GPS
      (precisão e velocidade) — **nunca coordenadas**, como a ideia pedia: as lat/lon
      nem chegam ao serviço. É só em memória porque o momento do crash morre com o
      processo — um relato manual, com a app viva, é o caso em que o trecho existe.
      `reportProblem` envia já (não vai para a fila): quem escreveu está à espera, e a
      UI distingue `sent`/`offline`/`failed`. Como no crash, o `user_id` vem da sessão
      anônima e a RLS garante que o relato de um aparelho nunca cai na linha de outro.
      11 testes em `problemReport.test.ts` (buffer, throttle, esquecimento aos 60 s,
      ausência de "lat"/"lon" no payload, envio/anexo/offline).

### Produto
- [x] **64. 📟 Painel de diagnóstico dos sensores** — feito (v7.68, code 199).
      Modo novo (📟 Diagnóstico) com os valores crus X/Y/Z do acelerómetro e do
      magnetómetro, o eixo dominante, a magnitude e o estado da calibração
      (hard/soft iron efetivo), mais o botão "Confirmar eixo": põe-se o
      aparelho de pé e toca-se no eixo que aponta para cima, e a resposta fica
      gravada (`@bussola/axisConfirmed`). Fecha a ressalva deixada no commit
      `8dc0c59`: em vez de a app assumir a convenção de eixos, o **aparelho**
      diz. Lógica pura em `utils/sensorDiagnostics.ts`, com testes.
- [x] **65. 🧭 Auto-detecção da convenção do teodolito** — feito (v7.62/v7.66). Ao
      apontar o topo para o céu, se `verticalAngle` for claramente negativo
      (`≤ -45°`), sugere correção com aviso ("Corrigir inclinação (aponte o topo ao
      céu)") e aplica inversão com persistência (`@bussola/tiltInverted`), com opção
      de desfazer. Aplica a Altura e ao Teodolito via `applyConvention`, cobre
      hardware com convenção invertida sem painel completo.
- [x] **66. 🎙️ Pré-visualizar o que a Kefera ouviu** — feito (v7.66). Exibe a
      transcrição (com confiança baixa) **antes** de executar: "Ouvi: *marcar
      waypoint*. Executar? Corrigir? Cancelar?". Funciona para ativação com comando
      inline, espera por comando após wake, microfone manual e wake fora de
      sessão. Botão "Corrigir" joga o texto no campo de digitação para editar.
      Cláusula: não aplicar a comandos explícitos de "ativa/desativa kefera".
      Reaproveita o mesmo caminho `send()` e não adiciona estado novo no motor —
      só o modal pergunta antes de chamar.
- [x] **67. 🕵️ Segunda chance com confiança baixa** — ✅ feito. Novo
      `assistant/suggest.ts` (puro): distância de Levenshtein + sobreposição de
      palavras dão um "quão perto" entre 0 e 1, comparado contra um catálogo de
      comandos concretos extraído dos `patterns` dos skills (`buildCommandCatalog`,
      exportado como `skillCatalog`). Quando todos os skills falham, o motor
      consulta o catálogo e, se o vizinho mais próximo passar do limiar de 0,5,
      responde `as_did_you_mean` ("Acho que não entendi. Você quis dizer *que hora
      sao*?") em vez do fallback seco. Padrões abertos (`*`, `...`, `{a|b}`) ficam
      de fora: não são comandos sugeríveis. Testes em `__tests__/suggest.test.ts`.
- [x] **68. 📏 Unidades imperiais** — ✅ feito. Novo `utils/units.ts` (puro) com
      o tipo `UnitSystem` ('metric'|'imperial'), conversões (metros↔pés/milhas,
      m/s↔km/h/mph) e formatadores `formatDistance`/`formatAltitude`/`formatSpeed`/
      `formatAccuracy` (+ `altitudeValue`/`altitudeUnit` para layouts que estilizam
      a unidade à parte). O app segue a medir e guardar tudo em SI; a conversão é
      só na apresentação. `formatDistance` passou a viver em `units.ts` e é
      reexportada de `utils/geo` — os ~50 call sites ficam unit-aware sem mudanças.
      O sistema escolhido vive num único global (`setUnitSystem`), carregado do
      disco no `CompassScreen`; os formatadores leem-no por omissão, mas aceitam
      um argumento explícito (usado nos testes). Toggle "Unidades imperiais" em
      Configurações → Bússola (`set_units_*` ×3), persistido em
      `@bussola/unitSystem` e incluído no backup. Aplicado em distância (todas as
      telas), altitude (Barômetro, Coordenadas, waypoint, Emergência, StatusPanels,
      ganho/perda de trilha), velocidade (StatusPanels e a fala da Kefera) e
      precisão do GPS. Fora do escopo: pressão (hPa), temperatura (°C), vento (é
      índice %), o input manual de distância do Altímetro e a página web de
      rastreio (formata no seu próprio `live.html`). Testes em
      `__tests__/units.test.ts`.
- [x] **69. 🔇 Silenciar Kefera por N minutos** — ✅ feito: chips "Silenciar:
      5/15/30 min" no rodapé da Kefera (`AssistantModal`) e, enquanto durar, a
      linha vira "🔇 Silenciada · 🔊 Reativar". O silêncio é desligado na fonte
      (`setMuted` em `assistant/voice.ts`), por onde passa toda a fala — nada de
      espalhar verificações pelo app. Silenciar também fecha a escuta
      (`beginSession` recusa reabrir o microfone), senão a palavra de ativação
      continuaria a disparar respostas que ninguém ouve; ao terminar o prazo (ou
      no "Reativar"), a escuta volta sozinha se o wake estava ligado. O prazo é
      reposto a cada escolha. É temporário e só em memória: reiniciar o app
      reativa a voz. Testes em `__tests__/keferaMute.test.ts`.
- [x] **70. ♻️ Importar backup com pré-visualização** — ✅ feito. `inspectBackup`
      (síncrono, sem gravar nada) lê o envelope e devolve o resumo; o
      `ImportDialog` passou a ter dois passos — colar o JSON e depois ver
      "O que vai ser importado" (pontos, trilhas, anotações) com **Substituir**
      ou **Mesclar**. `applyBackup(raw, { mode })` ganhou o modo `merge`, que
      junta as coleções por `id` sem apagar o que já estava (o item do backup
      ganha quando o `id` coincide); o padrão continua a ser `replace`. As
      preferências de valor único (declinação, calibrações, ajustes) são
      aplicadas nos dois modos, porque não há como juntá-las. Testes em
      `__tests__/backupService.test.ts`.

### Fechado no commit `2d8b204` (7 bugs P0/P1)
- [x] **71. 📦 Backup aceito sem `fileVersion` válido** — `applyBackup` exigia só
      `!parsed.fileVersion`, então um `0` ou uma string passavam. Passou a exigir
      inteiro igual a `BACKUP_FILE_VERSION` (1) e a distinguir `invalid`,
      `unsupported_version` e `write_failed`; o alerta passa a dizer a versão.
- [x] **77. 📏 Odómetro perdia leituras ao fechar o app** — a escrita é adiada por
      debounce e nada forçava o flush. Agora roda no `background`/`inactive` do
      `AppState`, no cleanup e ao parar ou descartar uma gravação.
- [x] **⬇️ Atualizador baixava o APK sozinho** — 700 ms depois de aparecer ele
      começava a usar internet sem o utilizador pedir. Passou a exigir toque, a
      aceitar só `https:` e a ter timeout de 5 min com cancelar e remoção do
      ficheiro parcial (idem no `ApkDownloaderModule.kt`).
- [x] **🌐 Paridade i18n testada por contagem** — `new Set(counts).size === 1`
      passa com uma chave a faltar em `en` e outra a sobrar em `es`, e como o
      tradutor cai no português sem aviso o bug é invisível na tela. O teste passa
      a comparar conjuntos de chaves e a varrer os `t()` usados no código.
- [x] **🛡️ Um crash no modo matava a tela toda** — o `ErrorBoundary` não existia
      fora da câmera e não tinha tradução nem "Tentar de novo". Agora envolve os
      17 modos em `ModeView` e diz que modo falhou.
- [x] **🧲 Sem forma de esquecer a linha de base do detector** — "Re-calibrar" refaz
      as 32 amostras, o que não ajuda quando o problema é o ambiente (dentro do
      carro, mesa com metal). `clearMetalCalibration()` existia sem chamador; ganhou
      botão próprio.
- [x] **📢 "Compartilhando sua local"** — typo numa notificação que fica meia hora
      na tela. Corrigido, e os textos de notificação foram para `strings.xml` com
      `values-en` e `values-es` novos, para saírem no idioma do aparelho.

### Fechadas do mesmo commit (v7.27)
- [x] **83. 📡 Push do rastreio ao vivo morria com o processo morto** — o
      foreground service só mantinha o processo vivo e quem enviava a posição era
      o `setInterval` do JS. Com `START_STICKY` o processo voltava, mas o timer
      só nasce de novo quando o modal do SOS monta, e até lá a linha ficava
      parada. Agora o serviço faz o push (`LiveTrackingSession.kt`), com
      `START_REDELIVER_INTENT` e sem Intent completo o serviço não sobe em vez
      de derrubar 401 a cada 10 s em silêncio. O JS só manda o primeiro fix e
      passa a contar a contagem decrescente — `ownerRef` evita dois autores a
      oscilar o `updated_at`.
- [x] **84. 🔐 Push nativo sem JWT e sem o par url/anon key** — a RLS de
      `live_shares` compara `user_id` com `auth.uid()`, que vem do token, não de
      um parâmetro. `getCloudAccessToken()` e `cloudEndpoint()` dão o par ao
      nativo a partir da mesma fonte do `supabase-js`, e sem credencial o
      rastreio cai para o JS, que pelo menos avisa.
- [x] **85. 📝 "Novidades" mostrava só a última versão** — quem ficava desatualizado
      nunca via o que tinha perdido, e o build visto era gravado ao *abrir* o
      app: matar o processo com o modal na tela perdia o intervalo para sempre.
      Agora `changelogBetween()` acumula o intervalo e grava-se ao fechar.
- [x] **86. ⏰ Fim de rastreio sem explicação** — a posição some por dois motivos e
      o viewer dizia "🛑 encerrado pela pessoa" nos dois, inclusive no prazo só
      cumprido. Nova RPC `get_live_status` (devolve carimbos, nunca coordenada)
      e `resolveEnd()` no `web/live.html`.
      **Em 2026-10-05 descobriu-se que a RPC nunca foi criada na nuvem** — o
      código estava certo e o `resolveEnd()` continuava a cair no `catch` que
      escreve "encerrado". Ver o #87, que é onde ficou o que falta fazer.
- [x] **78b. 🧪 Testes do cancelamento e do timeout** — fechado junto com o bug:
      o `downloadApk` agora rejeita por aqui quando o nativo resolve `false`, e o
      `UpdateAvailableModal` distingue `download_cancelled` de
      `download_timeout` para não mostrar um erro que o próprio utilizador
      provocou. Coberto por `__tests__/apkUpdate.test.ts`.
- [x] **81b. 🔨 Compilar o Kotlin** — fechado. `./gradlew compileDebugKotlin`
      acusou três coisas que o `tsc` nunca veria: `android.R.drawable.ic_stat_live`
      e `ic_stat_alert` nunca estiveram no SDK público (`android.R.drawable` tem
      174 campos e nenhum é `ic_stat_*`; são recursos `@hide`), e este código
      vinha deles — agora são `R.drawable.*` com dois vetores próprios; `val
      safeName` estava declarado dentro do `try` e usado no `catch`; e o
      `GeomagneticField` desta leva, que também é `@hide`, saiu — o
      `resolveLiveHeading` passou a seguir a mesma ordem de preferência do JS, senão
      a agulha saltava no instante em que o serviço assumia.
- [x] **82b. 🧪 Testes de `applyBackup`** — fechado: `__tests__/backupService.test.ts`
      cobre versão ausente, `0`, string, versão futura e a gravação.

### Dívidas abertas do mesmo commit
- [x] **71b. 🔐 Verificar SHA-256 do APK antes de instalar** — a descarga passa a ser
      `https`, o que resolve servidor falso mas não o binário trocado no caminho.
      Falta `expectedHash` do release + `crypto` no nativo, e um ecrã de
      "verificando" para não parecer que a instalação falhou.

      **Código pronto a 2026-10-10**, a nada falta:
      - `ApkDownloaderModule.verify(uri, expected)` lê o ficheiro **já em disco**
        com `MessageDigest` e compara. Escolhi reler do disco em vez de hashear
        durante o download: o que vai ser instalado é o que ficou gravado, e
        reler dá um estado "a verificar" verdadeiro em vez de decorativo.
      - **Se não bater, o ficheiro é apagado.** Deixá-lo na pasta Download seria
        deixar um `.apk` com cara de atualização à espera de o utilizador tocar
        nele a seguir — que é o que ele faria.
      - `apkSha256` e `hashConflict` entram no `AvailableUpdate`; o modal tem
        estado `verifying` e dois erros distintos: `upd_error_hash` (o ficheiro
        não é o anunciado) e `upd_error_hash_conflict` (as fontes discordam, e
        não instalamos).

      **O truque é haver duas fontes, e nenhuma ser o app.** A GitHub calcula um
      `digest` SHA-256 por asset na sua própria infraestrutura, e o CI grava o
      hash na tabela `app_version`. Quem consiga mexer num dos dois esbarra na
      comparação. Confirmei com a v163 em mãos: o `digest` que a GitHub publica
      bate certo com o `sha256sum` do ficheiro descarregado
      (`962f9c3d…8fa881`).

      Um caso que deu a volta: se a release já tiver um asset **mais novo** do que
      a linha da nuvem, os dois hashes são de ficheiros diferentes e compará-los
      acusaria um conflito falso em todas as releases. Só se comparam quando
      `asset.code === cloud.version_code` — e há teste para isso.

      **Feito a 2026-10-10** (v7.33, code 164). A coluna `apk_sha256` já correu
      no SQL Editor e foi confirmada por REST (o `select apk_sha256` devolveu a
      linha em vez de reclamar da coluna), e o CI escreve o hash no mesmo PATCH
      que publica a release — com uma segunda tentativa sem o campo, para a
      coluna em falta nunca partir uma publicação.

      **E a garantia que faltava, a 2026-11-13: o APK publicado de uma versão
      é imutável.** As duas fontes de hash só valem se ambas falam do mesmo
      ficheiro, e o ficheiro published é o que os utilizadores descarregam. O
      workflow fazia `--clobber` a cada build, e um APK não é reprodutível byte
      a byte: o digest da v211 rodou, o repositório ficou com o hash antigo e a
      nuvem passou a dizer 211 com o hash de um APK 211 diferente — o app deu
      "hash não bate certo" e recusou-se a instalar.

      Agora: o asset publicado não se substitui (um APK novo é uma versão nova,
      com o `versionCode` subido); o hash que vai para a nuvem é o `digest` do
      asset publicado, lido da GitHub; e o `scripts/app_version.sql`, que é uma
      fotografia e fica desatualizado entre releases, só escreve o hash quando
      a versão avança — o hash que a release gravou não se substitui por uma
      foto. Os PATCH filtram por `version_code=lte.N`, para que um run antigo
      não rebaixe o ponteiro. O `verificar-nuvem.sh` compara o hash da nuvem
      com o digest publicado e avisa quando divergem, e o `verificar-sql.mjs`
      prova as três cenas contra um Postgres a sério (hash não substituído na
      mesma versão, versão a avançar, versão a não rebaixar).

- [x] **87. 🧨 As RPCs só chegam à nuvem coladas à mão** — o processo era o que
      ficava, e a ideia sugeria o caminho errado. DDL não passa pelo PostgREST:
      a `service_role` salta a RLS das linhas e continua a ser um cliente REST,
      portanto `./scripts/publicar-rls.sh` com a `service_role` nunca podia
      funcionar. O que corre DDL é a Management API
      (`POST /v1/projects/<ref>/database/query`, com um personal access token da
      conta) ou o `psql` a falar com o Postgres — que é o que o SQL Editor faz.

      **Feito a 2026-10-05**, com dois scripts e um workflow:
      - `scripts/publicar-sql.sh <ficheiro.sql>` — aplica pela Management API
        (ou `psql`, com `SUPABASE_DB_URL`), e **sai com erro** em vez de fingir
        que publicou quando não há chave. O `psql` vai com `ON_ERROR_STOP=1`
        porque sem isso devolve 0 depois de uma frase falhar — que é
        precisamente como se aplica metade de um ficheiro sem dar por isso.
      - `scripts/verificar-nuvem.sh` — o outro meio, e o mais barato: as seis
        tabelas, as três RPCs e a coluna `apk_sha256`, cada uma por uma chamada
        REST com a anon key (que é pública no `cloud.ts`, portanto não é
        segredo e o workflow não precisa de nenhum). Um 200 prova que o objeto
        existe *e* que o `anon` o pode usar. Sai com 1 em `--strict`.
      - `scripts/verificar-sql.mjs` — a metade local, e a que impede a próxima
        vez: corre cada `.sql` **duas vezes** contra um Postgres a sério
        (PGlite, o motor em WASM, 26 MB de devDependency) e depois pergunta ao
        catálogo se as tabelas, as funções — com o nome dos argumentos, que é
        como o PostgREST casa — e a coluna do hash existem. Está no `pretest`,
        portanto corre em cada `npm test` e em cada build do CI. Foi ele que
        apanhou o `melting scope` no minuto a seguir a ser escrito, e apanha-o
        em segundos contra os onze dias que ele lá ficou.
      - `.github/workflows/verificar-nuvem.yml` — repete a verificação em cada
        commit que toque em `scripts/**` ou no `web/live.html`, e põe o resultado
        no resumo do run. Fica num workflow à parte para não gastar sete minutos
        de APK num commit que só mexe em SQL, e para uma falha de rede não
        partir uma release. O job acaba a verde com `::warning::`: um X
        vermelho em todos os pushes até alguém aplicar o SQL treina o olho a
        ignorá-lo.

      **E ao construí-lo, apareceram as duas coisas que ele tinha de apanhar.**
      O `rls.sql` tinha ` melting scope` dentro de um `create table` e
      `oria persistente da assistente` solto no meio de um cabeçalho — o
      ficheiro **nunca correu**, e estava assim desde 2026-09-25 (commits
      `bde86c7` e `01e2a39`). E a `get_live_status` **não existe na nuvem**:
      o `POST /rest/v1/rpc/get_live_status` responde `PGRST202`, com
      `get_live_position` e `get_live_track` a responder 200. Ou seja, o #86
      estava marcado como feito com a RPC escrita no `live_rls.sql` e o
      `resolveEnd()` no `live.html` — e o `resolveEnd()` faz
      `.catch(function () { ended(); })`, ou seja, o 404 da RPC ausente
      escrevia **"🛑 encerrado pela pessoa"** num prazo que só cumpriu. Era a
      mentira que o #86 existia para acabar, outra vez, por causa de um
      ficheiro que ninguém confirmou ter corrido.

      **Fechado em 2026-10-05.** O secret `SUPABASE_ACCESS_TOKEN` existe (um
      token *scoped*, `sbp_fc…`, só deste projecto e com escrita na base de
      dados — um "classic" aparece como Legacy e leva o poder da conta toda,
      fatura incluída), e o workflow aplica os cinco ficheiros sozinho em cada
      commit que os toque. A `get_live_status` está na nuvem: a chamada de
      teste devolve 200 e o `--strict` passa. Já não há nada para colar no SQL
      Editor. Sem o secret, o workflow saltaria a aplicação com um
      `::warning::` que diz o que ficou por aplicar.

      Aplicar na nuvem foi o que apanhou o que o `pretest` não apanha: o
      `rls.sql` e o `app_version.sql` declaravam `version_name` e `update_url`
      como nullable, e na nuvem são NOT NULL — o `insert` de seeding morria com
      23502. O PGlite monta o schema com os mesmos ficheiros, portanto só
      prova que são coerentes consigo próprios; quem prova que batem certo com
      a nuvem é correr lá. Os ficheiros é que se ajustaram. E o primeiro run
     Automation apanhou o workflow ao contrário: `bash -e` com `pipefail` fazia
      o passo de verificação dar vermelho quando a nuvem estava bem.

      De passagem, o login anónimo está ligado (o passo de painel que o #95
      deixou escrito): o `--auth` do verificador confirma, e cada chamada cria
      um utilizador anónimo novo, por isso é opt-in.
- [x] **88. 🧪 Testes do serviço nativo** — o `compileDebugKotlin` garante que
      compila, não que `pushLivePosition` faz o upsert certo nem que
      `START_REDELIVER_INTENT` traz o Intent de volta.
      **Fechado em 2026-10-05** com `__tests__/liveNativeContract.test.ts`
      (15 testes). Não são testes do `Service` — isso exigiria um emulador, e o
      dono trabalha num celular — mas dos contratos de que o `Service` depende,
      que é onde a falha é silenciosa: `pushLivePosition` e `pushLivePoint`
      devolvem só um booleano e não lançam, portanto um payload com uma coluna
      errada dá 400 do PostgREST, o `post()` escreve um `Log.w` e o link congela
      a meio de uma emergência. O que se compara, extraindo as duas pontas dos
      ficheiros reais (nada reescrito à mão, que seria uma terceira cópia a
      divergir em silêncio, como o #89 descreve):

      - as chaves do `payload`/`pointPayload` têm de existir como colunas de
        `live_shares`/`live_points`, e tudo o que é `not null` sem `default` tem
        de ser mandado — `latitude`/`longitude` à força, por terem `default 0`;
      - as seis credenciais que `writeTo` grava no Intent são as mesmas seis
        que `readLiveSession` busca, o prazo é lido com `getLongExtra` (e não
        `getStringExtra`, que daria `null` e um serviço que não sobe), e o
        serviço devolve `START_REDELIVER_INTENT` e não `START_STICKY`;
      - as chaves que `liveTracking.ts` manda no `config` são as mesmas que
        `liveSessionConfig` lê do `ReadableMap`, e o `NativeTrackingConfig` que
        as documenta diz as mesmas que o objecto monta.

      Cada passo da extracção falha com uma mensagem a dizer que já não
      acompanha o ficheiro, em vez de devolver vazio e passar a testar o nada.

      **Dez mutações aplicadas ao fonte de propósito, dez derrubaram a suíte** —
      coluna renomeada no payload, `expires_at` removido do `pointPayload`,
      `anonKey` deixado de ler, `getLongExtra` trocado, `expires_at` tornado
      nullable no SQL, `expiresAt` fora do config, `accessToken: null`,
      `url: null`, guarda-corpo movido para depois do objecto, e `accessToken`
      passado a chamar `getCloudAccessToken()` sem o `.catch`. A sétima
      mutação — `accessToken: null` — é a que interessou: **não caía**, porque o
      teste comparava só nomes de chaves. É o modo de falha mais caro dos dois
      (`getString` → `?: ""` → `isUsable()` falso → `stopSelf`, e o link
      parado sem mensagem), pelo que o teste passou a comparar também os
      valores e de onde vêm.
- [x] **89. 🧭 Dois rumos para a mesma linha** — `resolveLiveHeading` do JS e o do
      Kotlin concordam por construção agora, mas nada impede que o próximo que
      mexer num mexa só num. Vale um teste de paridade sobre os dois.
      **Fechado em 2026-10-04** com `__tests__/liveHeadingParity.test.ts`, que
      translitera as duas funções do `LiveTrackingSession.kt` para JavaScript e
      corre ambas sobre o mesmo fixture — escrever o Kotlin à mão no teste seria
      uma terceira cópia, que divergiria sem ninguém ver. O teste apanhou logo
      quatro divergências, todas no ramo do GPS: o JS publicava o bearing como
      vinha, e o Kotlin normaliza e trata os negativos como sentinel, portanto em
      360° escrevia "360°" no viewer e num `-1` publicava um rumo que é o
      oposto do que o serviço publicava no fix seguinte. O JS passou a ter as
      duas regras do Kotlin (`>= 0` e normalizar). Cada passo da transliteração
      é conferido: se o Kotlin mudar de forma, o teste fica vermelho a pedir
      atenção em vez de comparar duas coisas sem relação.

## ✅ Feitos (v7.28 · code 159)
- [x] **90. 🗺️ Mapa novo, sem rede** — não havia forma nenhuma de ver onde se
      está. Entrou um modo "📍 Onde estou" (`MiniMapView`) com três níveis de
      ampliação (400/150/50 m), e a página `web/live.html` ganhou um mini-mapa
      para quem recebe o link do rastreio. Sem tiles e sem pedidos: a projeção é
      uma função pura das coordenadas (`utils/trackProjection.ts`), o que faz o
      desenho funcionar offline por construção. A janela segue a pessoa em vez de
      se ajustar ao percurso, e o breadcrumb só aceita um ponto novo depois de
      5 m — sem isso um GPS parado a oscilar um metro desenhava um trançado.
      Fecha a ideia #48 pela parte que é geolocalização sem base cartográfica.
- [x] **91. 🐛 A nuvem nunca chegou a ligar no telemóvel** — o `createClient` do
      `supabase-js` atirava "Invalid supabaseUrl: Provided URL is malformed."
      porque o Hermes não regista um `URL` global, e a excepção era engolida
      pelo `try/catch` de `cloud.ts`. O `client` ficava `null` e o sintoma era
      "Supabase não configurado" — que manda culpar o projeto e as credenciais.
      Agora a razão verdadeira chega ao diálogo. Este bug arrastava a memória da
      assistente, a procura de novidades e o rastreio ao vivo, e durante várias
      versões ninguém viu nada: o Node tem `URL`, portanto a suite de testes
      nunca o apanhou. O polyfill (`react-native-url-polyfill/auto`) tem de ser o
      primeiro import de `index.js`, e a ordem é verificada por teste — se alguém
      mexer, o aparelho volta a falhar em silêncio.

### Dívidas que ficaram do mesmo commit
- [x] **93. 🗺️ Sem base cartográfica** — ✅ documentado: o mapa mostra a sua
      posição, o rumo, o círculo de precisão e a escala, mas não ruas nem nomes
      de rua. É uma decisão (zero pedidos, zero tiles, funciona sem rede), não um
      esquecimento. Fica escrito para o próximo não tratar a ausência como bug:
      no cabeçalho do `MiniMapView.tsx` (com a intenção explícita) e no texto de
      ecrã `map_offline` ("Não mostra ruas: mostra você"). Sem alteração de
      comportamento.
- [x] **94. 🧪 Um bug que só os stubs apanharam** — o `svgNode` do `live.html`
      fazia `setAttribute.apply(node, [[...], [...]])`, e o `apply` com uma
      lista de pares punha o primeiro par como nome e o segundo como valor: o
      `fill` do traço saía `fill,none` e o caminho desenhava-se preenchido a
      preto, sem o traço azul. O `setAttribute` do browser erraria o mesmo,
      portanto isto nunca tinha sido visto em nenhum browser — o `document`
      falso do `liveViewer.test.js` foi que devolveu o erro.
      **Corrigido** — `web/live.html:404` passa a correr o `for` par a par, com o
      porquê no comentário. A linha continuava por fazer desde a v7.28.

## ✅ Feitos (v7.29 · code 160)
- [x] **95. 📡 O login anónimo dizia "sem user id na resposta"** — o
      `ensureCloudUser` destruturava só o `{ data }` de `signInAnonymously()` e
      descartava o `error`, por isso a razão verdadeira nunca chegava ao ecrã. O
      servidor respondia `422 anonymous_provider_disabled` ("Anonymous sign-ins
      are disabled") porque a entrada anónima estava desligada no projeto
      Supabase, e o alerta mandava procurar um defeito no parsing da resposta.
      Agora o `error` é lido e a frase do servidor aparece no diálogo. É o mesmo
      padrão do #91: a causa existe, só não estava a ser mostrada. Em paralelo,
      ligar "Anonymous sign-ins" no painel do Supabase é o que faz o rastreio
      ao vivo arrancar sem novo APK.


## ✅ Feitos (v7.30 · code 161)
- [x] **96. ⏱ O rastreio ao vivo durava sempre 30 minutos** — `startLiveShare(30)`
      estava com o número escrito à mão no `EmergencyModal`, e o mesmo 30
      aparecia também no rótulo do botão e na mensagem que se envia no
      WhatsApp. Quem traceja uma trilha longa ficava a repetir o link a cada
      meia hora; num recado rápido, pelo contrário, a posição continuava exposta
      muito depois de já não ser preciso. Agora há quatro opções (15 min, 30
      min, 1 h, 2 h) num seletor acima do botão, com a escolha memorizada — num
      SOS, escolher minutos com o dedo é mais um passo entre a decisão e o link
      sair. O texto partilhado deixou de ter a duração escrita dentro e passou
      a ser preenchido com a escolha, para não voltar a mentir quando a opção
      muda.


## ✅ Feitos (v7.31 · code 162)
- [x] **92. 📜 O trajecto do viewer vivia só na página** — `live_shares` é um
      `upsert` por token: uma linha, um ponto, sem histórico. O que a página
      desenhava era o que ela tinha visto desde que abriu, e confessava isso por
      baixo do mapa; quem abrisse o link vinte minutos depois do início via só
      uma recta do ponto actual, sem o caminho andado. Agora há uma segunda
      tabela, `live_points`, onde cada fix é uma linha nova em vez de uma
      sobrescrita: `live_shares` continua a ser a "posição agora" e a fonte da
      verdade sobre se a sessão está viva, `live_points` é a memória do percurso.
      O viewer lê o trajecto por uma RPC que devolve só o que apareceu depois do
      último ponto (`id > after`), pelo `id` e não pelo relógio — o `id` é denso
      e monotono, portanto "depois do ponto N" não tem buracos nem empates, ao
      passo que `recorded_at` pode vir repetido (o serviço e o JS gravam no mesmo
      segundo) e faria o viewer saltar pontos ou repetir o último. O preço é o
      ponto gravado depois da posição e nunca antes: publicar um ponto de uma
      sessão que não arrancou deixaria um trajecto no servidor sem linha que o
      justificasse, e perder um troço do caminho é melhor do que perder o link.
      O Android grava pela mesma via do `pushLivePosition` de sempre, e o mesmo
      filtro de 5 m da janela evita o trançado com o GPS parado a oscilar.
      O `scripts/live_points.sql` foi aplicado no SQL Editor (verificado a
      2026-10-04: a `get_live_track` responde), portanto a tabela e a RPC já
      estão na nuvem — o que resta é o processo do #87, que agora tem mais um
      ficheiro na fila.


## ✅ Feitos (v7.32 · code 163)
- [x] **89. 🧭 Dois rumos para a mesma linha** — fechado; ver a nota acima, onde
      ficou. Resumo: `__tests__/liveHeadingParity.test.ts` translitera as duas
      funções do `LiveTrackingSession.kt` e apanhou quatro divergências no ramo
      do GPS (360, 725, -1 e -90), porque o JS publicava o bearing como vinha e
      o Kotlin normaliza e trata os negativos como sentinel do `hasBearing()`.
      A agulha saltava no instante em que o serviço assumia.
- [x] **41. 📷 O texto da Visão prometia uma pinça que não existe** — o
      `wn_campro_desc` do build 142 diz "use pinça ou os botões ×1–×6" nos três
      idiomas, e não há pinça: o `CameraARView` só tem os botões e o
      `react-native-gesture-handler` nunca chegou a ser dependência. Toda a
      gente que actualizou desde a 7.11 leu uma promessa falsa. Passou a dizer
      o que existe. A #41 fica aberta pelo que falta (o gesto), que é
      dependência nativa nova — mas já não é falsa.
- [x] **55. ⏱️ Tirar o "SEM SINAL" piscando** — teste de campo verificado em
      2026-10-04 no aparelho: com a tela travada o `● AO VIVO` aguentou. Fica a
      nota onde está, com o porquê de só o campo fechar esta uma.
- [x] **55b. 💀 Processo morto ≠ timer estrangulado** — o código fechou na
      v7.27 (o serviço passou a ser dono do push). O teste de campo de
      2026-10-04 foi feito com a paragem forçada a partir das definições, e o
      `● SEM SINAL` que apareceu está certo: essa paragem põe o pacote em
      estado *stopped* e nenhum serviço se levanta até alguém abrir o app. O
      caminho que falta é o do sistema a matar o processo por memória
      (`adb shell kill -9`, não `force-stop`), que é o que o
      `START_REDELIVER_INTENT` deve suster — está anotado na nota do item.
      **Script de campo criado**: `scripts/testar-55b.sh` mata o processo via
      `kill -9` (sem `force-stop`), espera 15 s e confirma se o sistema
      reergueu o serviço; o critério de sucesso final é o viewer continuar em
      `● AO VIVO`. Falta correr o script com um aparelho e rastreio ativo para
      fechar a dívida.
- [x] **Limpeza de marcas erradas** — #94, #53 e #32 estavam por fazer com o
      código no sítio há várias versões: o `svgNode` do `live.html` tem o `for`
      correcto desde a v7.28, o `changelogBetween` existe desde a v7.27 e os
      mils estão na `CompassScreen` desde a v7.23. Uma lista de dívidas em que
      metade já não é dívida é pior do que nenhuma: faz o próximo duvidar das
      que são.

## ✅ Feitos (code 187)
- [x] **41. 🤏 Pinça na Visão** — o gesto de zoom por pinça entrou no
      `CameraARView` pela via nativa do vision-camera 5.2.3
      (`enableNativeZoomGesture`), sem instalar `react-native-gesture-handler`.
      A trava era o prop `zoom` (numérico) não poder coexistir com o gesto — o
      zoom passou a ser imperativo (`cameraRef.controller.setZoom`) nos botões
      ×1–×6, e o rótulo lê o zoom real do controller a cada 300 ms, portanto
      acompanha também o que o pinch moveu. O `wn_campro_desc` voltou a dizer
      "pinça ou botões" nos três idiomas — agora sem mentir.

## Ideias novas (06/10/2026, 8ª leva)
Saem do trabalho da retenção de 90 dias (`deleteExpired*`), da revisão do
pipeline de crashes e de uma passagem pela lista para apanhar o que já estava
feito por engano por marcar. Não repetem as 46 linhas que continuam abertas —
a nota de cada uma diz o que a distingue da ideia vizinha.

### Risco / processo
- [x] **97. 🔄 Verificador de produção agendado** — o `verificar-crashes.mjs` já
      apanhou coisas, mas corre "quando se mexe em `crashes.sql` ou `cloud.ts`",
      ou seja, corre quando alguém se lembra. Um workflow semanal (cron) com o
      mesmo caminho — sessão anónima, insert, leitura, delete, limpeza do prazo,
      e limpeza total no fim — faria uma regressão de RLS ou uma coluna em
      falta aparecer numa segunda-feira e não quando o utilizador der por ela.
      É o mesmo argumento do `verificar-nuvem.yml`, que já existe e prova que o
      formato funciona; a diferença é que este escreve, portanto tem de garantir
      que não deixa lixo (já garante: o último passo conta os tokens
      `verificacao-%` e falha se sobrar algum).

      **Fechado em 06/10/2026** com `.github/workflows/verificar-crashes.yml`:
      `schedule` (segunda às 4h17 **de Brasília** — escrito `17 7 * * 1`,
      porque o `cron` do Actions é UTC; a mesma hora da purga comentada no
      `crashes.sql`), `push` pelos caminhos do crash (`crashes.sql`,
      `live_points.sql`, o script, o `cloud.ts` e o próprio workflow) e
      `workflow_dispatch`. Sem segredo nenhum — a URL e a anon key são do
      `cloud.ts`. Três decisões: **fala a vermelho**, ao contrário do schema,
      que avisa com `::warning::` (lá um X persistente treinava o olho;
      aqui uma falha é acção); o `-e` do shell default do GitHub matava o
      passo no primeiro exit 1 e levava o resumo do run consigo, portanto o
      código sai por `|| status=$?` e volta a sair no fim; e o `npm ci` com
      cache, porque o script só precisa do `@supabase/supabase-js`, mas o
      `postinstall` do `patch-package` quer os devDependencies.
- [x] **98. 🧹 Linhas sem dono** — feito. O `scripts/limpar-orfaos.mjs` apaga, com a
      `service_role`, as linhas com `expires_at` vencido de quem já não tem sessão
      nenhuma (conta apagada, sessão que morreu sem nunca mais abrir a app) — o
      caso que a limpeza do lado do utilizador (`deleteExpired*`) não alcança,
      porque o `auth.uid()` do DELETE já não é o dela. Lista branca de três
      tabelas (`crashes`, `live_points`, `live_shares`), cada uma com o seu corte
      escrito à mão; `live_shares` fica 90 dias além do prazo, que é o que
      permite ao viewer dizer "expirou" em vez de "encerrado". Corre de madrugada
      pelo `.github/workflows/limpar-orfaos.yml` (4h17 de Brasília, a mesma hora
      da purga comentada no `crashes.sql`) e, a cada commit que toque no script,
      corre em modo `--apenas-contar` — conta sem escrever. As `notes`, `tracks`
      e `virgin_memory` continuam fora: não expiram, e o órfão delas é a conta
      apagada sem apagar dados, que é a #101.

### Produto
- [x] **99. 🩺 Estado da nuvem em Configurações** — feito (`bb41d67`). Um painel com o que o
      código já sabe e hoje ninguém lê: se o cliente está ligado e com que
      razão não está (`clientError`, que o #91 passou a mostrar mas só quando
      algo rebenta), a última falha gravada pelo `noteCloudError` (que
      `takeCloudError` entrega e depois limpa — logo, desaparece), a fila de
      crashes por enviar e a última sincronização. Não é diagnóstico de
      sensores (a #64 é isso): é a resposta a "está a chegar à nuvem, ou não?".
      Baseia-se no #91 e no #95, que ambos acabaram por mostrar a causa ao
      utilizador — mas só no momento do erro.
- [x] **100. 🗂️ Histórico de partilhas** — feito (v7.40). `fetchLiveShareRow` lê uma sessão
      pelo token, e só a que estava viva; não havia ecrã que dissesse "ontem
      mandei um link às 21h04 que durou 30 min". Dois lados:
      **guardar** — parar deixou de apagar a linha e passa a escrever
      `stopped_at` (`markLiveShareStopped`), com o DELETE como reserva quando a
      marca não pegou: apagar era apagar a prova de que a sessão existiu. A RPC
      `get_live_position` e `get_live_track` passam a esconder as paradas
      (`stopped_at is null`), o `get_live_status` passa a devolver a coluna
      `stopped`, e o `web/live.html` distingue "a pessoa parou" de "expirou"
      mesmo com o prazo ainda por vencer. O trajecto dos pontos sai em
      `markLiveShareStopped`, como saía quando o Parar apagava tudo.
      **mostrar** — `ShareHistorySection` em Configurações, um toque a mais
      depois da secção da nuvem: lista as sessões do próprio (a RLS não deixa
      outras) por início, duração e estado, só com os carimbos de tempo — a
      coordenada de uma sessão que acabou não volta a entrar no aparelho. A
      lógica de estado fica em puro em `src/utils/shareHistory.ts` (parada
      ganha a expirada: dizer "expirou" a uma sessão que a pessoa parou seria
      mentir sobre a decisão dela).
- [x] **101. 🚪 Apagar a minha conta e os dados** — feito (v7.41). Um botão
      em Configurações (secção "Conta") com confirmação a dizer o que se perde,
      porque as tabelas já tinham política de DELETE com `user_id = auth.uid()`
      (`tracks`, `notes`, `virgin_memory`, `crashes`, `live_points`,
      `live_shares`) — o caminho existia e era só do utilizador; faltava o
      botão. Duas metades: **na base** (`scripts/account_delete.sql`), a RPC
      `delete_my_account()` com `SECURITY DEFINER` apaga as linhas das seis
      tabelas e a conta em `auth.users` numa transação; apagar o utilizador não
      é REST, o cliente do Supabase não se remove a si próprio, e a RLS por si
      só não alcançava `auth` — por isso a função corre com os poderes de quem
      a criou e confia só no `auth.uid()` do JWT (sem sessão, a anon key
      sozinha devolve `false` e não toca em nada). **no cliente**
      (`deleteMyAccount`) chama a RPC e faz `signOut` a seguir, e limpa o id em
      memória para a sincronização seguinte começar com conta nova. É também a
      resposta ao problema que o repositório tem mesmo: cada execução do
      `verificar-crashes.mjs` e cada aparelho novo criam uma conta anónima, e a
      única forma de a tirar era o Table Editor.
- [x] **102. 🔗 Anónimo com conta real** — feito (v7.42). O `ensureCloudUser` cria uma
      sessão anónima e é o único caminho: perder o telemóvel é perder a nuvem
      toda (notas, trilhas, memória da assistente), porque o `auth.uid()` novo
      não lê as linhas do antigo. Um email com link mágico (o Supabase já
      traz `signInWithOtp`) ligaria a identidade a algo que sobrevive ao
      aparelho. **A parte difícil está escrita aqui para não se descobrir a
      meio**: migrar as linhas do utilizador anónimo para o novo exigiria
      mudar o `user_id` deles, e a própria RLS que os protege impede o cliente
      de o fazer — é trabalho para uma função com `security definer` ou para o
      `service_role`, com o risco que isso traz. Fica a ideia com o travão à
      vista.
      **A metade difícil caiu sozinha**: o Supabase converte o anónimo com o
      `updateUser({ email })` sobre a sessão anónima — o GoTrue manda um link de
      confirmação e, ao ser clicado, associa a identidade do email **ao mesmo
      `auth.uid()`**. As linhas não mudam de dono, a RLS não é contornada, e não
      há `security definer` nem `service_role` para migrar nada. No ecrã
      (Configurações → Conta), uma linha mostra o que a conta é agora — anónima,
      ou o email confirmado — e "Ligar a um email" abre o pedido que chama o
      `linkEmail` (sessão assegurada, endereço limpo e em minúsculas, e o motivo
      do GoTrue quando recusa). O campo de senha é opcional: vazio, volta-se a
      entrar pelo link/OTP do email; preenchido, o `updateUser({ email, password })`
      grava também `signInWithPassword` para entrar de qualquer aparelho — sempre
      no mesmo `auth.uid()`. **Exige uma vez**, fora do SQL, que o projecto
      tenha `enable_manual_linking` ligado (Dashboard do Supabase → Authentication,
      ou `PATCH /v1/projects/{ref}/config/auth` pela Management API); com ele
      desligado, o GoTrue responde "manual linking is disabled" e o motivo chega
      ao ecrã.
- [x] **103. 🔋 Quem vê o link precisa de saber que a bateria vai** — feito
      (v7.43). O percentual nasce no lado que já faz o push: o `LiveFix` do
      Kotlin ganhou `batteryLevel`, lido a cada fix do
      `BatteryManager.BATTERY_PROPERTY_CAPACITY` (sem receiver: o `getIntProperty`
      devolve a % batendo em 0-100 na hora), e os dois payloads —
      `live_shares` e `live_points` — passam a mandar `battery_level`. Nas
      tabelas, a coluna `integer` nula (criada por `alter table if not exists`,
      como o `stopped_at`) e a `get_live_position` devolve-a ao viewer. No
      `web/live.html`, uma linha `🔋 64%` aparece por baixo dos metadados, a
      laranja (`--warn`) abaixo de 20% — e é aí que a ideia responde ao
      "`SEM SINAL` para sempre, sem explicação": com a bateria perto de morrer,
      o aviso de sinal perdido passa a dizer "pode ser a bateria a morrer —
      liga para a pessoa", em vez de culpar o sinal ou a tela. O primeiro fix
      da sessão ainda é enviado pelo JS (que não tem leitura de bateria) e
      chega com o campo vazio; o serviço assume do segundo em diante e a % em
      `live_shares` sobe num push. No iOS não há serviço nativo, o push fica
      no JS e o viewer simplesmente esconde a linha.
 - [x] **104. 🌩️ Alarme de queda rápida da pressão** — feito. O problema não era
      a regra, era onde é que o histórico vivia: o `BarometerPanel` é que o
      guardava, e por isso ele só existia no modo Completo com os painéis à vista
      — o oposto do caso de uso (a tenda, à noite). A coleta saiu para o
      `pressureHistoryService` (estado de módulo, uma série e uma persistência no
      mesmo `@bussola/baroHistory`), alimentado pelo `CompassScreen`, que já
      observa o barómetro em qualquer modo; o painel passou a ser só um assinante.
      `fastPressureDrop` é pura e testável sem sensor: dispara numa queda de ~4 hPa
      em 3 h **ou** de 2 hPa em 1 h (a janela curta apanha o caso abrupto que a
      média de 3 h diluía). Ao disparar, mostra uma notificação num canal próprio
      (`aviso-pressao`) — distinto dos alertas civis — e não repete enquanto a
      série continuar a disparar. Sem barômetro (como no aparelho do dono) o painel
      já dizia "indisponível"; o alarme simplesmente nunca dispara, sem erro.
      12 testes em `pressureAlarm.test.ts` (regra, janelas, futuro/relógio torto,
      throttle e assinatura da série).
- [x] **105. 🧭 Partilhar a posição a partir do widget** — ✅ feito: o widget do
      rumo tem um botão. Com o rastreio a correr, o botão **pára o serviço
      sem abrir a app** (o mesmo `ACTION_STOP` da notificação, via
      `PendingIntent.getService`) e o estado do rastreio é escrito nas
      preferências do widget pelo `WidgetBridge` — o serviço também grava
      "parado" quando acaba, para o botão não ficar a mentir. Sem sessão a
      correr, o botão abre a app no ecra de emergência pelo atalho
      `bussola://sos` (intent-filter no manifesto + `Linking` no JS), que é
      onde a sessão e o link de partilha são criados: as credenciais vivem no
      JavaScript e um link novo não se inventa num botão do widget.

- [x] **107. 🚨 Modo de assalto (SOS discreto)** — ✅ feito na v7.77 (code 208).
      O que faltava ao SOS era a discrição: o beacon abria a app de SMS com o
      aviso escrito, e quem estivesse a ser assaltado tinha de tocar em
      "enviar" com o ecrã à vista de toda a gente.
      Agora o ecrã de emergência tem **um botão só**: conta 5 segundos (toca
      para cancelar) e depois manda o aviso ao contacto guardado **por SMS em
      silêncio** — módulo novo `SosSender` (Kotlin, `SmsManager`), com a
      permissão `SEND_SMS` pedida antes, em Definições > SOS. Sem a
      permissão, o app cai no caminho antigo (o compositor de SMS), em vez de
      não avisar.
      O aviso leva o **link do rastreio ao vivo**: quem recebe o SMS passa a
      ver por onde a pessoa vai, e não só onde ela estava. O rastreio
      arranca em silêncio (sem o menu de partilha do sistema) e, se não
      arrancar, o aviso sai na mesma com a posição.
      E há a **tile "🚨 Assalto"** nas Definições Rápidas: abre o ecrã de
      emergência pelo atalho `bussola://sos` — o mesmo do botão do widget —
      para se chegar lá a partir do painel de atalhos, **sem desbloquear o
      telemóvel**.
      O que fica de fora: não há gravação de áudio nem de vídeo (exige
      permissões e é ilegal em muitos países sem aviso), e o SMS continua a
      precisar de rede da operadora — sem rede, nem o link do rastreio
      chega ao contacto.
      **Feito na v7.78 (code 209)**: a tile deixou de abrir a app. Tocar
      nela com o telemóvel bloqueado arranca o `SosAlertService` — um serviço
      de foreground com **10 s** de contagem (notificação silenciosa com o
      botão "Cancelar" e o subtítulo no tile) e, no fim, o SMS sai sozinho,
      com a última posição e a bateria, sem o ecrã acender. Para isso o
      nativo precisa do que só a app sabe: o contacto de emergência e a
      última posição são copiados para o `SosPrefs` (o `SosSender` ganhou
      `cacheContact`/`cacheFix`/`cacheBattery`).
      A contagem é **mais longa do que a do botão dentro da app (5 s)** de
      propósito: aqui o toque acidental no bolso é provável e ninguém vê a
      contagem com o ecrã apagado — por isso o cancelamento está sempre à
      vista, na notificação. Sem contacto guardado, a tile abre a app no
      ecrã de emergência (é lá que o contacto se guarda).
      **Feito na v7.79 (code 210)**: o aviso nativo deixou de ser um ponto.
      O JavaScript guarda agora no telemóvel o **refresh token** da nuvem (o
      access token expira em uma hora; o aviso pode ser disparado dias
      depois), o URL, a anon key e a página do rastreio — tudo o que o nativo
      precisa para criar a sessão sozinho: o `SosCloud` renova o token, cria
      a linha em `live_shares`, arranca o `LiveTrackingService` e devolve o
      link, que vai no SMS. Se a rede falhar, o aviso sai na mesma, só sem o
      link. E dois toques seguidos na tile já não mandam dois avisos (o
      segundo toque é ignorado enquanto há uma contagem em curso).

## Ideias novas (13/11/2026, 9ª leva — outras ideias e melhorias)

Saiam de uma leitura do código depois de o APK publicado ter deixado de se
substituir (o `fix:` do `--clobber`). São ideias **novas** — nenhuma repete o
que está nas levas anteriores — e estão ordenadas por impacto sobre o
esforço. As cinco primeiras são bugs que afectam o uso real (o SOS, o
rastreio, a atualização) e cabem num commit cada um; as de processo protegem
a publicação, que é onde a app se estragou da última vez; as de produto são
as que devolvem utilidade ao ar livre.

**Actualizado em 03/12/2026**: a leva inteira entrou no commit `a2c016c`
(v7.81, code 212) sem que as caixas fossem marcadas. Dezasseis das 21 estão
feitas — a nota de cada uma diz onde. Continuam abertas a #113 (os bytes das
fotos não vão para a nuvem), a #118 (a acessibilidade em geral), a #123 (a
API depreciada no Kotlin), a #114 (a reescrita integral do AsyncStorage) e a
#120 (as promessas penduradas).

### Risco / processo
- [x] **108. 🧭 O rumo do rastreio morre nos aparelhos sem sensor de rotação** —
      o `LiveTrackingModule.kt:283` descarta qualquer evento que não seja
      `TYPE_ROTATION_VECTOR`, mas o `startCompass` (`:274-277`) regista o
      listener no `TYPE_GEOMAGNETIC_ROTATION_VECTOR` quando é esse o único
      sensor disponível — ou seja, regista um sensor cujos eventos deita
      fora. O sintoma é o pior possível: nesses aparelhos o link mostra só o
      bearing do GPS, ou nada, e perde exactamente o caso de uso que o
      comentário do próprio código diz querer cobrir (aparelho no bolso, sem
      movimento, sem `bearing`). A correcção é aceitar os dois tipos; o que
      pesa é que isto vive em Kotlin, sem teste nenhum (ver #119).

      **Feito no commit `a2c016c` (v7.81, code 212)**: o `onSensorChanged`
      aceita os dois tipos de sensor. E o teste de contrato que faltava
      existe: `__tests__/agentA-nativeContracts.test.ts` fixa que o
      `startCompass` regista também o sensor geomagnético, que o
      `onSensorChanged` aceita os dois tipos de evento e que o filtro
      exclui os outros sem deitar fora o geomagnético.

- [x] **109. ⏱️ A contagem do SOS não é idempotente** — o `onStartCommand` do
      `SosAlertService.kt:60-70` repõe `remaining = 10` e faz
      `postDelayed(tick)` sem `removeCallbacks(tick)`; a limpeza só existe no
      `onDestroy` (`:74`). Se o serviço for arrancado duas vezes (reentrega
      do intent pelo sistema, ou a tile e a app ao mesmo tempo), ficam duas
      cadeias de ticks a decrementar o mesmo contador — e o SMS sai antes dos
      10 s, que é o oposto da promessa feita ao utilizador. Um
      `removeCallbacks(tick)` antes de repor o contador resolve.

      **Feito no commit `a2c016c`**: o `removeCallbacks(tick)` entrou antes
      de repor a contagem, e o `__tests__/agentA-nativeContracts.test.ts`
      fixa que os ticks anteriores são cancelados e que a promessa de 10 s
      se mantém.

- [x] **110. 🌐 O "verificar atualização" pode ficar pendurado** — o `fetch`
      do release em `src/services/versionService.ts:87` não tem
      `AbortController`, ao contrário do `alertsService.ts:48-63` e do
      `geocodingService.ts:11-39`. Em rede morta (floresta, montanha, plano
      sem dados) o modal não reage: o utilizador fica sem feedback e sem
      atualização, e não sabe se a app está a trabalhar ou pendurada.

      **Feito no commit `a2c016c`**: o `versionService.ts` passou a ter
      `AbortController` com timeout, e o `__tests__/agentA-versionTimeout.test.ts`
      fixa que o pedido aborta em vez de ficar pendurado.

- [x] **111. 🔐 A release pode limpar um hash bom na nuvem** — no
      `.github/workflows/publicar-supabase.yml:66`, quando o digest não vem,
      o PATCH leva `"apk_sha256":null`; o workflow da build, em vez disso,
      omite o campo. Numa linha que já está na mesma versão, escrever `null`
      **limpa** o hash que o build tinha gravado, e a segunda fonte de hash
      desaparece sem ninguém dar por isso. A regra que já vale para o
      `app_version.sql` (o hash só se escreve quando a versão avança) vale
      para aqui.

      **Feito no commit `a2c016c`**: quando não há digest, o workflow omite
      `apk_sha256` e avisa com `::warning::` — a mesma regra do
      `app_version.sql`. A guarda do `version_code=lte` continua a impedir
      que o caminho rebaixe o ponteiro.

- [x] **112. 📍 "Localização aproximada" conta como permissão negada** — o
      `src/services/locationService.ts:12-33` só pede
      `ACCESS_FINE_LOCATION`; em Android 12+ quem escolhe "localização
      aproximada" fica com permissão negada e a app degrada sem explicar
      porquê. O mesmo ficheiro tem o diálogo em português fixo, num app que
      promete EN e ES.

      **Feito no commit `a2c016c`**: o `locationService.ts` pede
      `ACCESS_COARSE_LOCATION` em conjunto com a fina (e o
      `AndroidManifest.xml` declara a permissão), e o diálogo do
      `PermissionsAndroid.request` passou a ser traduzido — o tradutor sai
      do idioma guardado, com o português como recurso. O
      `__tests__/agentA-locationPermissions.test.ts` fixa a paridade.

- [x] **113. 🖼️ As fotos das notas vivem no cache do Android** — o
      `PhotoModule.kt:65` grava em `cacheDir/photos`, e é esse caminho que
      fica guardado e sincronizado (`notesService.ts:13`,
      `trackService.ts:25`). O sistema pode limpar o cache quando falta
      espaço (a foto deixa de abrir e a caderneta fica com o ícone partido) e,
      depois de um restauro noutro aparelho, o caminho não existe — os bytes
      nunca vão na nuvem. `filesDir` resolve o primeiro; o segundo é um
      problema de formato, não de caminho.

      **Feito na v7.89 (code 220, commit `673029a`)**: a primeira metade já
      vinha do commit `a2c016c` (`filesDir/photos`, caminhos antigos e novos
      aceites). A outra metade fechou-se com a tabela `photos` no Supabase
      (`scripts/photos.sql`, `scripts/schema/000002_photos.sql`, PK composta
      `(user_id, id)`, RLS por dono), o módulo nativo `PhotoModule.kt` com
      `readPhoto`/`writePhoto`/`photoExists`, e o `photoSyncService.ts` que
      sobe os bytes quando a nota ainda não tem `photoRef` e desce a foto
      (gravando-a em `filesDir/photos` e actualizando o `photoPath`) quando
      existe `photoRef` mas o ficheiro local falta. `photoPath` deixou de
      sincronizar; o que viaja é o `photoRef`. Sync best-effort, sem partir
      as notas se uma foto falhar. O `__tests__/photoSync.test.ts` fixa as
      decisões de upload/download e `__tests__/agentC-nativeContract.test.ts`
      a paridade do contrato nativo.

- [ ] **114. 💾 AsyncStorage como base de dados, com reescrita integral** —
      o `trackService.ts:110-115` reserializa e reescreve a lista **completa**
      de trilhas a cada ponto gravado, e o mesmo padrão está no
      `waypointsService.ts:15-44` e no `notesService.ts:18-52`. O custo
      cresce com o histórico (JSON de vários MB a passar pela bridge) e uma
      escrita interrompida perde todas as trilhas de uma vez — ao passo que a
      app já impõe tetos noutros sítios (`whereaboutsService.ts:31,34`).

- [x] **115. 🔀 Builds paralelos disputam a mesma release e a mesma linha** —
      o `.github/workflows/build-apk.yml` não tem bloco `concurrency:` (só o
      `pages.yml:17` tem), e os passos de publicação mexem no asset móvel
      `bussola-apk` e na linha única `app_version`. Dois pushes seguidos
      publicam em paralelo: o título da release, o asset e o ponteiro da nuvem
      podem ficar misturados. O filtro `version_code=lte` protege o
      rebaixamento do ponteiro, não o asset.

      **Feito no commit `a2c016c`**: o `build-apk.yml` passou a ter
      `concurrency: group: build-apk-${{ github.ref }}` com
      `cancel-in-progress: false` — dois pushes já não publicam em paralelo
      sobre o mesmo asset e a mesma linha.

- [x] **116. 🔑 Dois nomes de secret para a mesma coisa** — o workflow da
      build usa `secrets.SUPABASE_URL` (`:217`) e os outros dois usam
      `secrets.SUPABASE_PROJECT_URL` (`publicar-supabase.yml:22`,
      `verificar-nuvem.yml:93`). Hoje existem os dois, mas são dois segredos
      para a mesma coisa: rodar um deixa metade a trabalhar, e a falha só
      aparece no momento da publicação, quando o APK já está no ar.

      **Feito no commit `a2c016c`**: os quatro workflows leem
      `secrets.SUPABASE_PROJECT_URL || secrets.SUPABASE_URL` — o nome
      canónico primeiro, o antigo em alternativa, e nenhum workflow fica
      dependente de um só.

- [x] **117. 🗃️ O schema de produção só vive em ficheiros `.sql` do repo** —
      o `scripts/verificar-sql.mjs:9-26` valida os SQL em PGlite (via
      `pretest`), e o `app_version.sql` é gerado por script — mas não há
      migrações numeradas nem dump versionado da base. Qualquer `ALTER` feito
      à mão na consola do Supabase perde-se no próximo deploy, e a segurança
      da app depende de uma RLS que ninguém versiona. É o mesmo problema que
      o #87 resolveu para as RPCs, do outro lado.

      **Feito no commit `a2c016c`**: entrou o `scripts/schema/000001_base.sql`
      (o dump versionado da base), com o `scripts/verificar-schema.mjs` a
      prová-lo e o `scripts/verificar-sql.mjs` a confirmar que as migrações
      não entram na lista de SQL aplicados na nuvem. O
      `__tests__/sqlWiring.test.ts` fixa a paridade entre os três sítios.

- [x] **118. ♿ Acessibilidade quase inexistente** — ✅ feito na v7.83: todos os
      `Pressable`/`Touchable` sem texto visível em `src` passaram a ter
      `accessibilityRole="button"`, um `accessibilityLabel` traduzido e, quando
      são interruptores ou opções, `accessibilityState`. Foram 46 controlos
      icon-only/emoji sem nome, incluindo o cabeçalho, o SOS, a caderneta, os
      modos de sensor, as tabelas de Configurações e todos os diálogos. As 40
      traduções novas existem em pt/en/es. O teste `__tests__/accessibility.test.ts`
      percorre o AST de todos os `.tsx` e falha se voltar a aparecer um botão
      sem nome ou sem papel; não há ficheiros excluídos da verificação.

      **Papéis corrigidos na mesma v7.83**: um interruptor é `switch` e uma
      opção de um grupo é `radio` — o leitor de ecrã passa a anunciar o estado
      ("ligado/desligado", "opção escolhida") em vez de um botão qualquer. O
      teste de acessibilidade aceitou os papéis válidos e continua a falhar se
      um control ficar sem nome ou sem papel.

- [x] **119. 🧪 O código nativo crítico não tem testes** — o CI corre
      eslint, typecheck e jest (`build-apk.yml:75-79`), mas o build usa
      `-x lint -x test` (`:100`), e não há suíte para o `LiveTrackingModule`,
      o `GeofenceModule`, o `PhotoModule` nem o `SosAlertService`. Os bugs
      #108, #109, #113 e #123 vivem todos em Kotlin sem rede de segurança:
      um teste de paridade simples (aceitar os dois tipos de sensor) apanhava
      o #108.

      **Feito no commit `a2c016c`**: entram duas suítes de contrato que leem
      os ficheiros Kotlin reais (nada reescrito à mão, que seria uma terceira
      cópia a divergir em silêncio) — `__tests__/agentA-nativeContracts.test.ts`
      e `__tests__/agentC-nativeContract.test.ts`. Cobrem o sensor
      geomagnético (#108), a contagem do SOS (#109), a câmara em `filesDir`
      (#113), a geofence com intenção imutável e `removeProximityAlert` (#123),
      o `FileProvider` e o `SEND_SMS`. São contratos, não testes do `Service`
      a correr — isso exigiria emulador, e o dono trabalha num celular — mas
      apanham a classe de bug que esta lista descreve: o Kotlin a divergir
      do JavaScript sem ninguém ver.

- [x] **120. 🧷 29 promessas "penduradas" e o `strict` desligado** — a regra
      `no-floating-promises` está desligada no `.eslintrc.js:5-9` para calar
      os avisos que o próprio ficheiro admite, e o `tsconfig.json` não liga
      `strict` (`locationService.ts:67` e `battery.ts:28` precisam de `any`
      por causa disso). Falhas de rede e de IO ficam invisíveis — no pior
      caso, guardar o contacto de emergência ou enviar a posição falha sem o
      utilizador saber.

      **Feito na v7.83 + v7.88 (code 219, commit `1dc3501`)**: o `strict` já
      vinha ligado pela configuração base do React Native e os dois `any`
      citados foram eliminados; `no-floating-promises` passou a usar os tipos
      do projeto e está ativa como erro, com as chamadas deliberadamente em
      segundo plano marcadas com `void`, e o `geofenceService.ts` envolve o
      pedido nativo num prazo. A outra metade fechou-se com o
      `src/services/appError.ts`: `logError` (fila curta de diagnóstico, nunca
      lança) para trabalho de fundo, `reportActionError` (regista **e** mostra
      um diálogo traduzido) para acções disparadas pelo utilizador, e as
      chaves `err_*` nos três idiomas. Os chamadores críticos em
      `useWaypoints.ts`, `FieldNotesSheet.tsx`, `TrackView.tsx`,
      `SettingsModal.tsx` e `CompassScreen.tsx` passaram a usar a política
      comum. O `__tests__/appError.test.ts` fixa o contrato.

- [x] **121. 🎒 O backup valida o envelope, não o conteúdo** — o
      `backupService.ts:191` faz `parsed.data as Partial<BackupData>` sem
      validar item a item, e o `applyBackup` (`:244-261`) guarda trilhas sem
      verificar `points`. Um ficheiro adulterado (ou de uma geração futura
      com o mesmo `fileVersion`) grava estrutura inválida que rebenta mais
      tarde no `trackService.ts:59`, em `points.length` sobre `undefined`.

      **Feito no commit `a2c016c`**: o `backupService.ts` ganhou validadores
      item a item (`validateWaypoint`, `validatePoint`, `validatePoi`,
      `validateTrack`, `validateNote`) e o `validateBackupData` percorre as
      três coleções antes de deixar o backup passar. O
      `__tests__/agentC-backupValidation.test.ts` fixa os casos.

- [x] **122. 🤝 Conflitos de sincronização resolvidos em silêncio** — no
      `cloudSync.ts:42-49`, no empate ganha o local, sem registo e sem aviso
      ao utilizador. Com dois aparelhos (casa e carro), uma edição de
      waypoint ou de trilha desaparece sem que ninguém perceba porquê.

      **Feito no commit `a2c016c`**: o `cloudSync.ts` passou a decidir o
      vencedor por data de edição (`updatedAt`) e a devolver a lista de
      conflitos, que o painel de Configurações mostra — o conflito deixou de
      ser um empate silencioso. O `__tests__/agentC-cloudConflicts.test.ts`
      fixa as regras.

- [x] **123. 📍 Cercas que falham em silêncio, com API depreciada** — ✅ feito
      na v7.83: o `GeofenceModule.kt` deixou a API depreciada
      `LocationManager.addProximityAlert` e passou ao `GeofencingClient` do
      Google Play Services. A `PendingIntent` explícita é mutável (é o
      Play Services que injeta o `GeofencingEvent`), o registo exige
      localização precisa e em segundo plano, e os metadados de cada cerca só
      ficam gravados depois de o sistema aceitar o registo. O novo
      `syncGeofences` reconcilia o conjunto exato: remove cercas de pontos
      apagados ou substituídos por um backup e mantém, no máximo, as 100
      mais próximas. Um receptor de arranque volta a registar o conjunto
      depois de um reinício, e o erro `GEOFENCE_NOT_AVAILABLE` dispara a
      mesma recuperação. O ecrã de pontos passa a mostrar o estado real e explica
      cada falha — Play Services ausente, permissão, notificações bloqueadas,
      limite ou erro nativo — com ações para corrigir. Testes em
      `agentC-geofenceResult.test.ts`, `agentC-nativeContract.test.ts` e
      `waypointModal.test.tsx`; a suíte i18n fixa pt/en/es.

      **Endurecido na mesma v7.83 (auditoria do código novo)**: a sincronização
      passou a ser diferencial — só se regista no Android as cercas novas ou
      mudadas e só se remove as que ficaram sem ponto — e todas as operações
      com o Play Services passaram por uma fila de uma em uma, para a
      sincronização e a recuperação não se atropelarem. O código do erro do
      Android (`GEOFENCE_REQUEST_TOO_FREQUENT`, `GEOFENCE_NOT_AVAILABLE`,
      `GEOFENCE_INSUFFICIENT_LOCATION_PERMISSION`) chega ao JavaScript como
      palavra, e os pedidos respeitam um intervalo mínimo para o sistema não
      recusar. As coordenadas são validadas antes de mexer no registo. A
      localização em segundo plano passou a ser pedida dentro do app (com
      encaminhamento para as definições no Android 11+, onde não há diálogo) e
      o canal de notificações bloqueado deixou de passar por “ativo”. O texto
      deixou de prometer o que não acontece: “mais próximos” só aparece com
      posição, o aviso mostra “a ativar” enquanto corre e não diz “ativo em 0
      ponto(s)”, e o painel de falhas deixou de ser um bloco único que
      engolia os botões. Os controlos com estado passaram a ter o papel certo
      para o TalkBack (`switch`, `radio`).

      **Validação de campo ainda pendente**: Android 12+ exige que a
      `PendingIntent` mutável receba o evento real. O CI compila o Kotlin, mas
      só um aparelho com Play Services pode confirmar a entrada e a saída de
      uma cerca com o ecrã apagado.

### Produto
- [x] **124. 📥 Importar GPX/KML/GeoJSON** — só existe exportação
      (`src/utils/gpx.ts:13-42`, `trackLinkShare.ts:29-39`) e o ecrã
      "Importar" é a colagem do backup JSON (`ImportDialog.tsx:27`). Quem
      chega com trilhas do AllTrails, do Strava ou do Organic Maps não as
      pode trazer: a importação é o complemento natural de uma exportação que
      já está feita.

      **Feito no commit `a2c016c`**: o `src/utils/trackImport.ts` lê GPX,
      KML e GeoJSON, e o `ImportDialog.tsx` ganhou o caminho de importação de
      trilhas ao lado do backup JSON. O `__tests__/agentD-trackImport.test.ts`
      fixa os três formatos.

- [x] **125. 🧲 Declinação magnética válida fora do Brasil** — o
      `src/utils/declination.ts:19-43` tem 17 cidades brasileiras e o
      `:56` recusa sugestões acima de 600 km. Em Portugal e no resto da Europa
      a app devolve `null` e o utilizador tem de saber o valor à mão. A
      WMM/IGRF (ou uma tabela por país) alimenta o offset manual que já
      existe, e resolve a mesma coisa para quem viaja.

      **Feito no commit `a2c016c`**: o `declination.ts` ganhou a
      `GLOBAL_REFERENCE_POINTS` (36 cidades fora do Brasil — Lisboa, Porto,
      Madrid, Paris, Tóquio…) e o `suggestDeclination` deixa de recusar
      acima dos 600 km: quando o ponto brasileiro está longe, cai na tabela
      global em vez de devolver `null`. O `__tests__/agentD-declination.test.ts`
      fixa a queda.

- [x] **126. 🌧️ Avisos oficiais em Portugal** — o
      `src/services/alertsService.ts:294-304` combina Open-Meteo, USGS e
      INMET (Brasil). Quem caminha em Portugal não recebe vento extremo,
      chuva intensa nem cheias do IPMA — e a app já sabe notificar
      (`useWeatherAlerts.ts:93-99`). O IPMA tem feed público, como o INMET.

      **Feito no commit `a2c016c`**: o `alertsService.ts` passou a ler o
      feed público do IPMA (`api.ipma.pt/open-data/forecast/warnings`), com
      as áreas mapeadas para as coordenadas de quem está no sítio. O
      `__tests__/agentD-alertsIpma.test.ts` fixa o parser.

- [x] **127. ⛰️ Perfil de elevação da trilha** — as estatísticas já existem
      (`trackService.ts:28-35,49-93`) e o `TrendChart` (`TrendChart.tsx:12`)
      já é usado no vento, no EMF e no barómetro (`WindView.tsx:283`,
      `EmfReaderView.tsx:447`, `BarometerPanel.tsx:135`) — mas não na
      trilha. Ganho e perda de altura em números não dizem *onde* foi a
      subida; o perfil é a informação de quem planeia uma montanha.

      **Feito no commit `a2c016c`**: o `elevationProfile` entrou no
      `src/utils/gpx.ts` e a `TrackView` mostra o perfil com o `TrendChart`
      já existente — na gravação a sério e na trilha salva.

- [x] **128. 🗺️ Base cartográfica offline (opcional)** — o
      `MiniMapView.tsx:18-33` assume, por decisão registada, que não há base
      nem tiles. Sem linhas de nível, estradas ou caminhos o mapa não serve
      para planear a rota; importar um MBTiles/GeoJSON opcional, ligado ao
      GPX do #124, dá mapa sem depender da rede.

      **Feito no commit `a2c016c`**: a `MiniMapView` aceita um GeoJSON
      colado (linhas, estradas ou caminhos) e desenha-o por baixo do
      percurso, guardado em `@bussola/offline_basemap`. A app continua sem
      rede e sem tiles — a base é opcional e é do utilizador.

## Ideias novas (14/12/2026, 10ª leva — confiança, segurança e uso diário)

- [x] **129. 🧭 Mostrar a idade e a qualidade do fix GPS** — ✅ feito na
      v7.87 (code 218). O painel de localização ganhou duas células —
      "Idade do fix" (há 12 s / há 3 min, a andar sozinho de 5 em 5 s) e
      "Provedor do fix" (o que o sistema reporta, GPS ou rede) — e o fix
      antigo fica marcado em âmbar, no valor e no resumo colapsado. O limite
      é configurável em Definições > Utilização > Localização (1–60 min,
      padrão 2). A regra de segurança: **um fix velho não confirma a chegada
      a um waypoint** — o `useWaypoints` confere a idade do carimbo no
      momento exato da confirmação, porque a distância de um fix de dois
      minutos é a de outro lugar. Sem carimbo, a resposta honesta é "antigo".
      Regra pura em `src/utils/fixQuality.ts`.

- [x] **130. 🛟 Check-in de segurança com contacto de emergência** — a app
      lembra a cada X minutos que a pessoa confirme que está bem. Se não
      confirmar, toca um alarme local forte e só depois oferece enviar SMS ao
      contacto guardado. Deve ser opt-in, mostrar sempre o próximo prazo e
      nunca enviar um SOS automático sem consentimento explícito. O modo de
      assalto e o beacon já tratam de eventos; este trata do caminho normal.

      **Feito na v7.91 (code 222)**: nova opção "Check-in de segurança" na
      secção de SOS (`SosSection.tsx`), desligada por default, com intervalo
      de 15/30/60/120 min (`src/utils/checkIn.ts`) e o próximo prazo sempre
      visível no ecrã principal e nas Configurações. O prazo vive em
      `AsyncStorage` (`src/services/checkInService.ts`), para sobreviver a
      fechar a app: `waiting` → `confirm` (lembrete no prazo, 2 min de
      tolerância) → `alarm` (notificação de prioridade máxima com som,
      vibração longa e persistente + diálogo), e o alarme só dispara uma vez
      até confirmar ("Estou bem"). O SMS **nunca** sai automaticamente: só
      depois do alarme, e só se houver contacto guardado, se oferece abrir o
      ecrã de SOS, onde o envio continua a pedir consentimento explícito.
      Preferências em `preferencesService.ts`/`usePreferences.ts`, notificações
      em `notifications.ts`, orquestração em `useCheckIn.ts`, textos novos em
      pt/en/es e entrada `222` no `changelog.ts`; `__tests__/checkIn.test.ts`
      fixa as regras, a persistência e o contrato de consentimento.

- [x] **131. 🗂️ Grupos, busca e ações em massa para waypoints** — ✅ feito na
      v7.93 (code 224). O limite de 100 cercas torna a lista grande, mas hoje
      só existe “ativar”, “marcar” e “apagar” um ponto de cada vez. Agora há
      grupos à escolha da pessoa (casa, trabalho, hikes), busca por nome e
      ações em massa. As cercas do sistema continuam a respeitar o limite e a
      escolher os pontos mais próximos.

      **Como ficou**: grupo é um campo opcional do ponto
      (`Waypoint.group`, `waypointsService.ts`) — não há tabela de grupos:
      eles existem enquanto algum ponto os usa, renomear é mover e o último
      ponto que sai apaga o grupo. Regras puras em `utils/waypointGroups.ts`
      (normalização, busca sem acento/caixa, filtros). Ações em massa no
      `WaypointModal` (modo “Selecionar”: mover para grupo existente/novo ou
      sem grupo, apagar com confirmação de dois toques), com escrita única na
      lista (`setWaypointGroups`, `removeWaypoints` — uma lápide por id, como
      no apagador de um só). O grupo viaja na nuvem (`cloudSync.ts`: entra no
      payload só quando tem valor, igual ao `fence`, para não marcar ponto
      antigo como modificado) e a busca ignora acentos e caixa.

- [x] **132. 🔋 Modo bateria fraca** — abaixo de um limite
      configurável, oferecer um modo que reduz a frequência do GPS, desliga
      sons, EMF e AR e alonga o intervalo do widget. A app deve mostrar
      exatamente o que será desligado e restaurar tudo ao carregar, sem
      esconder a redução de frequência.

      **Feito na v7.97 (code 228)**: novo toggle "Modo bateria fraca" na
      secção de SOS (`SosSection.tsx`), desligado por default. Quando ligado:
      reduz a frequência do GPS via `relaxed: true` em `useLocation.ts`,
      silencia som via `setSoundMuted(true)` em `CompassScreen.tsx`, bloqueia
      seleção de modos EMF e AR e volta à bússola se estiver nesses modos.
      Preferência persistida em `preferencesService.ts` (`@bussola/lowPower`),
      passada por `usePreferences.ts`/`useLocation.ts`; textos novos em
      pt/en/es; entrada `228` no `changelog.ts`; `__tests__/lowPower.test.ts`
      fixa a persistência.

- [ ] **133. 🧭 Rota com vários waypoints** — selecionar dois ou mais pontos
  guardados, ordenar a visita e mostrar a distância total, o próximo
  segmento, o rumo e uma estimativa de chegada. A primeira versão pode
  usar segmentos em linha reta e distância de haversine, com uma nota
  explícita de que não é navegação com curvas; depois pode usar a trilha
  gravada ou uma base cartográfica offline quando existir.

## Ideias novas (18/12/2026, 11ª leva — trava do PIN, campo sem GPS e cache de alertas)

- [x] **134. 🔒 Limite de tentativas do PIN** — ✅ feito na v7.84 (code 215).
  Um PIN de 4 dígitos tem 10 000 combinações; sem limite, quem tem o
  telemóvel emprestado basta carregar números ao acaso. Agora, depois de
  5 PINs errados o ecrã bloqueia e a espera cresce a cada rodada: 30 s,
  1 min, 5 min e 15 min (o teto). O bloqueio sobrevive ao reinício do
  app, a biometria bem-sucedida zera a contagem, e mexer no relógio do
  telemóvel para trás dá a espera maior. Regra pura em
  `src/utils/pinAttempts.ts`, estado partilhado em
  `src/services/pinAttemptsService.ts`, ecrã em `src/components/LockScreen.tsx`.

- [x] **135. 🧭 Bússola sem GPS** — ✅ feito na v7.84 (code 215).
  Quando a permissão de localização é negada, o ecrã de bloqueio ganha o
  botão "Continuar sem GPS": um ecrã à parte (`CompassWithoutGps.tsx`) mostra
  o dial, o rumo em graus/mils e o ponto cardeal, tudo do magnetómetro e do
  acelerómetro, com a nota honesta do que fica de fora (distâncias, mapa,
  alertas e "onde estive") e um botão para pedir a permissão de novo.
  A versão completa — degradar a tela inteira — fica para depois.

- [x] **136. 📴 Cache offline dos alertas civis** — ✅ feito na v7.84
  (code 215). A última resposta válida (open-meteo, sismos, INMET e IPMA,
  mais a temperatura) fica guardada em `src/services/alertsCache.ts` com a
  hora da consulta e o local; serve até 6 h e só a menos de 50 km. Sem rede,
  `fetchCivilAlertsWithCache` devolve o cache com a fonte `cache`, o modal
  mostra "Sem rede — último resultado guardado" com a hora, e o cache nunca
  dispara notificação (só a rede notifica). Alertas expirados saem na hora
  (`pruneExpired`), e sismos caducam aos 24 h.

- [x] **137. 📍 Geocercas avançadas** — ✅ feito na v7.85 (code 216).
  Cada ponto guarda as suas regras da cerca (`fence` no `Waypoint`, viaja
  na nuvem no `data` jsonb e no backup): raio de 100–500 m em passos de
  50, aviso também ao sair, janela de horário (HH:MM–HH:MM, atravessa a
  meia-noite; vazia é 24 h) e texto próprio da notificação. O editor fica
  no ⚙ de cada linha no modal de pontos. O nativo trata da entrada e da
  saída (`GEOFENCE_TRANSITION_EXIT`), aplica a janela na hora do disparo
  (o Play Services não tem agendadores) e volta a registar a cerca quando
  muda o aviso de saída — as transições ficam no registo. Regras puras em
  `src/utils/geofence.ts`; o limite de 100 cercas mais próximas mantém-se.

- [x] **138. 🧾 Histórico de chegadas** — ✅ feito na v7.85 (code 216).
  O receptor nativo regista cada entrada/saída (só dentro da janela) com a
  hora, a precisão do último fix conhecido e a bateria da hora, num log em
  disco limitado aos 200 mais recentes — sobrevive à morte do processo,
  porque o aviso dispara com a app fechada. Leitura via
  `getGeofenceHistory`; o ecrã lista os 30 mais recentes no fim do modal
  de pontos. Serve para responder "quando cheguei mesmo?" e para perceber
  cercas que disparam no sítio errado.

- [x] **139. 🛡️ Central de privacidade** — uma tela que mostra o que a
  app guardou (waypoints, trilhas, notas, posição), que permissões usa
  em segundo plano e um botão para limpar tudo. Hoje essa informação
  está espalhada por várias telas.

  **Feito na v7.90 (code 221)**: nova secção `privacidade` em Configurações
  (`src/components/settings/PrivacySection.tsx`, registada em `sections.ts`
  e `SettingsModal.tsx`), com o retrato do que vive no aparelho (waypoints,
  trilhas, notas, fotos de notas e POIs, última posição e pontos de "Onde
  estive"), o inventário das permissões em segundo plano (localização,
  notificações, câmera, microfone) e o botão "Limpar dados locais" com
  confirmação que diz exactamente o que se perde. O `privacyService.ts`
  junta as contagens e a limpeza (incluindo os ficheiros em
  `filesDir/photos` via `PhotoModule.clearPhotos`, e caches de trilha,
  alertas, EMF, sensor e barómetro), sem tocar nas preferências, no PIN,
  na conta nem na nuvem — para isso continua a existir "Apagar conta"
  (#101). Textos novos em pt/en/es e no `changelog.ts` da v221;
  `__tests__/privacy.test.ts` e `__tests__/agentC-nativeContract.test.ts`
  fixam o contrato.

- [x] **140. 🔄 Importar waypoints** — ✅ feito na v7.86 (code 217),
  com o QR para depois. Pontos entram por **GeoJSON** (Point, MultiPoint,
  Feature, FeatureCollection, GeometryCollection — o nome vem de
  `properties.name/title`) ou por **lista JSON** directa, colados no
  📥 do modal de pontos ou no Importar das Definições, sempre em dois
  passos (colar → ver o que vem → adicionar). E entram por **ligação
  partilhada**: o 🔗 de cada ponto gera `bussola://wp?lat=..&lon=..&name=..`
  e quem receber com a app instalada é convidado a guardar (nada entra sem
  confirmação). Parser puro em `src/utils/waypointImport.ts`; o intent
  filter do Android está no manifest. **O QR fica para uma próxima**: o
  vision-camera 5 traz object output com `qr-code`, mas scanner de câmara
  não se verifica só de leitura nem se testa aqui — precisa de um ciclo
  dedicado no aparelho.

- [x] **141. 🧲 Qualidade do rumo** — ✅ feito na v7.86 (code 217).
  A app agora diz quando o número não vale: o `useSensors` guarda uma
  janela de 15 amostras do rumo e mede a **dispersão circular**; acima de
  12° (com pouco giro líquido — virar de propósito não é ruído) aparece
  "Rumo instável — pode ser interferência". A histerese (sai só abaixo de
  8°) evita o aviso a piscar. Além do ruído, o aviso de **calibração**:
  sem calibração gravada, ou com mais de 30 dias, a app diz porquê. A regra
  pura está em `src/utils/headingQuality.ts`; o aviso vive nos
  `issueWarnings` do ecrã principal e na bússola sem GPS.
