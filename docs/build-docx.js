// Gera entrega/GS-OperatingSystems-OtimizacaoFronteiraFinal.docx
// a partir do conteúdo de docs/documento-tecnico.md (transcrito aqui).
// Uso: node docs/build-docx.js
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  Header, Footer, AlignmentType, LevelFormat, TableOfContents, HeadingLevel,
  BorderStyle, WidthType, ShadingType, PageNumber, PageBreak,
} = require(require("child_process").execSync("npm root -g").toString().trim() + "/docx");

// ---------- geometria (A4, margens 1") ----------
const PAGE = { width: 11906, height: 16838 };
const MARGIN = 1440;
const CONTENT = PAGE.width - 2 * MARGIN; // 9026 DXA

// ---------- helpers de texto ----------
const MONO = "Courier New";

// parser mínimo de **negrito**, *itálico* e `código`
function rich(text, base = {}) {
  const runs = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let last = 0, m;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) runs.push(new TextRun({ text: text.slice(last, m.index), ...base }));
    const tok = m[0];
    if (tok.startsWith("**")) runs.push(new TextRun({ text: tok.slice(2, -2), bold: true, ...base }));
    else if (tok.startsWith("`")) runs.push(new TextRun({ text: tok.slice(1, -1), font: MONO, size: 20, ...base }));
    else runs.push(new TextRun({ text: tok.slice(1, -1), italics: true, ...base }));
    last = m.index + tok.length;
  }
  if (last < text.length) runs.push(new TextRun({ text: text.slice(last), ...base }));
  return runs;
}

const p = (text, opts = {}) =>
  new Paragraph({ children: rich(text), spacing: { after: 160, line: 300 }, alignment: AlignmentType.JUSTIFIED, ...opts });
const h1 = (text) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: rich(text) });
const h2 = (text) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: rich(text) });
const h3 = (text) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: rich(text) });
const bullet = (text) =>
  new Paragraph({ numbering: { reference: "bullets", level: 0 }, children: rich(text), spacing: { after: 100, line: 300 }, alignment: AlignmentType.JUSTIFIED });
const num = (ref) => (text) =>
  new Paragraph({ numbering: { reference: ref, level: 0 }, children: rich(text), spacing: { after: 120, line: 300 }, alignment: AlignmentType.JUSTIFIED });

function codeBlock(lines, size = 18) {
  return lines.map((line, i) => new Paragraph({
    children: [new TextRun({ text: line || " ", font: MONO, size })],
    shading: { fill: "F2F2F2", type: ShadingType.CLEAR },
    spacing: { before: i === 0 ? 120 : 0, after: i === lines.length - 1 ? 200 : 0, line: 240 },
    indent: { left: 240, right: 240 },
  }));
}

// ---------- helper de tabela ----------
const BORDER = { style: BorderStyle.SINGLE, size: 1, color: "BBBBBB" };
const BORDERS = { top: BORDER, bottom: BORDER, left: BORDER, right: BORDER };

function cell(text, width, { header = false, fill } = {}) {
  return new TableCell({
    borders: BORDERS,
    width: { size: width, type: WidthType.DXA },
    shading: fill ? { fill, type: ShadingType.CLEAR } : undefined,
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    children: [new Paragraph({
      children: rich(text, header ? { bold: true } : {}).map(r => r),
      spacing: { after: 0, line: 260 },
    })],
  });
}

function table(headers, rows, widths) {
  const sum = widths.reduce((a, b) => a + b, 0);
  if (sum !== CONTENT) throw new Error(`larguras somam ${sum}, esperado ${CONTENT}`);
  return [
    new Table({
      width: { size: CONTENT, type: WidthType.DXA },
      columnWidths: widths,
      rows: [
        new TableRow({ tableHeader: true, children: headers.map((t, i) => cell(t, widths[i], { header: true, fill: "D9E8D4" })) }),
        ...rows.map(r => new TableRow({ children: r.map((t, i) => cell(t, widths[i])) })),
      ],
    }),
    new Paragraph({ children: [], spacing: { after: 120 } }),
  ];
}

// ---------- estilos ----------
const doc = new Document({
  creator: "Equipe Global Solution",
  title: "Otimização para a Fronteira Final — Estratégias de Operating Systems",
  styles: {
    default: { document: { run: { font: "Arial", size: 22 } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 32, bold: true, font: "Arial", color: "1F4E2C" },
        paragraph: { spacing: { before: 360, after: 240 }, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 26, bold: true, font: "Arial", color: "2E5E3E" },
        paragraph: { spacing: { before: 280, after: 180 }, outlineLevel: 1 } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 23, bold: true, font: "Arial" },
        paragraph: { spacing: { before: 220, after: 140 }, outlineLevel: 2 } },
    ],
  },
  numbering: {
    config: [
      { reference: "bullets", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] },
      { reference: "n13", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] },
      { reference: "n22", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] },
    ],
  },
  sections: [{
    properties: { page: { size: PAGE, margin: { top: MARGIN, right: MARGIN, bottom: MARGIN, left: MARGIN } } },
    headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: "Global Solution — Operating Systems", size: 18, color: "777777" })] })] }) },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Página ", size: 18, color: "777777" }), new TextRun({ children: [PageNumber.CURRENT], size: 18, color: "777777" })] })] }) },
    children: [
      // ---------------- capa ----------------
      new Paragraph({ spacing: { before: 3200, after: 200 }, alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: "Otimização para a Fronteira Final", bold: true, size: 48 })] }),
      new Paragraph({ spacing: { after: 200 }, alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: "Estratégias de Operating Systems para um CubeSat de Edge Computing Ambiental", size: 28, color: "444444" })] }),
      new Paragraph({ spacing: { after: 1600 }, alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: "Global Solution — Operating Systems", size: 24 }), new TextRun({ break: 1, text: "ODS 9: Indústria, Inovação e Infraestrutura", size: 24 })] }),
      new Paragraph({ spacing: { after: 120 }, alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: "Integrantes", bold: true, size: 24 })] }),
      ...[
        "Kaio Vinicius Meireles Alves — RM 553282",
        "Lucas Alves de Souza — RM 553956",
        "Guilherme Fernandes de Freitas — RM 554323",
        "João Pedro Chizzolini de Freitas — RM 553172",
      ].map(nome => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 },
        children: [new TextRun({ text: nome, size: 22 })] })),
      new Paragraph({ spacing: { before: 800 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Junho de 2026", size: 22, color: "666666" })] }),
      new Paragraph({ children: [new PageBreak()] }),

      // ---------------- sumário ----------------
      new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun("Sumário")] }),
      new TableOfContents("Sumário", { hyperlink: true, headingStyleRange: "1-2" }),
      new Paragraph({ children: [new PageBreak()] }),

      // ---------------- sumário executivo ----------------
      h1("Sumário Executivo"),
      p("Este documento propõe e **demonstra na prática** um conjunto de estratégias de otimização de sistema operacional para o computador de bordo (OBC) de um CubeSat de monitoramento ambiental com processamento de borda. O satélite executa inferência de machine learning sobre imagens multiespectrais ainda em órbita — transmitindo apenas resultados, não imagens brutas — sob restrições severas de energia, memória, processamento e banda, e sem possibilidade de intervenção física."),
      p("As três estratégias apresentadas (memória, CPU e I/O) seguem um único princípio de projeto: **o sistema deve degradar de forma previsível, nunca falhar de forma surpreendente**. Todas estão materializadas em arquivos de configuração reais (diretório `configs/` do repositório que acompanha este documento) e comprovadas por demonstrações executáveis (diretório `demo/`), cujos resultados medidos estão reproduzidos ao longo do texto."),
      p("Por fim, mostramos que a mesma imagem de sistema operacional, com os mesmos ajustes, resolve um problema concreto na Terra alinhado ao ODS 9: gateways de IoT para agricultura de precisão e monitoramento ambiental em áreas remotas sem energia nem conectividade confiáveis."),

      // ---------------- seção 1 ----------------
      h1("1. Definição do Cenário e Arquitetura"),
      h2("1.1 O cenário: constelação “Sentinela Verde”"),
      p("Uma constelação de CubeSats 6U em órbita baixa (LEO, ~550 km) dedicada ao monitoramento ambiental do território brasileiro: detecção precoce de queimadas, frentes de desmatamento e estresse hídrico em áreas agrícolas."),
      p("O diferencial é o **edge computing orbital**: em vez de transmitir gigabytes de imagens brutas por janelas de comunicação de poucos minutos por órbita, o satélite processa as imagens a bordo com um modelo de ML embarcado e transmite apenas alertas e metadados (coordenadas, classe do evento, confiança) — kilobytes em vez de gigabytes. Isso multiplica a utilidade de cada janela de contato e reduz drasticamente o custo de banda, mas transfere a pressão para o computador de bordo: ele passa a rodar, ao mesmo tempo, software crítico de voo e uma carga útil computacionalmente faminta."),
      p("É exatamente esse conflito — **processos críticos e processos gulosos disputando o mesmo hardware limitado, sem ninguém por perto para apertar reset** — que as estratégias deste documento resolvem."),

      h2("1.2 Arquitetura de hardware simulada"),
      p("Especificação realista, baseada em computadores de bordo comerciais para CubeSats:"),
      ...table(
        ["Componente", "Especificação", "Restrição que impõe"],
        [
          ["Processador", "SoC ARM Cortex-A53 quad-core @ 1,2 GHz", "Orçamento de potência de poucos watts; sem folga para desperdício de ciclos"],
          ["Memória", "1 GB LPDDR4 **com ECC**", "OOM é risco real com payload de ML; ECC mitiga bit-flips por radiação"],
          ["Armazenamento (sistema)", "NOR flash (bootloader + kernel A/B)", "Ciclos de escrita finitos; corrupção = perda da missão"],
          ["Armazenamento (dados)", "eMMC 32 GB industrial", "Wear-out por escrita; vulnerável a queda de energia durante gravação"],
          ["Energia", "Painéis solares + bateria; eclipses a cada órbita (~35 min de sombra a cada ~95 min)", "Queda/afundamento de tensão é evento esperado, não exceção"],
          ["Comunicação", "Banda S/X, janelas de 5–10 min por passagem", "Telemetria e resultados precisam estar íntegros e prontos quando a janela abre"],
          ["Confiabilidade", "Watchdog de hardware externo + MCU supervisor", "Recuperação deve ser autônoma; “reboot físico” não existe"],
        ],
        [1900, 3300, 3826]
      ),

      h2("1.3 Escolha e justificativa do sistema operacional base"),
      p("**Escolha: Linux embarcado customizado (Yocto Project) com o patch de tempo real PREEMPT_RT, em arquitetura híbrida com um microcontrolador supervisor rodando RTOS.**"),
      p("A decisão parte de uma análise honesta das alternativas:"),
      ...table(
        ["Critério", "RTOS puro (FreeRTOS/ RTEMS/Zephyr)", "Linux genérico", "Linux Yocto + PREEMPT_RT (escolhido)"],
        [
          ["Determinismo temporal", "Excelente (hard real-time)", "Insuficiente", "Bom (soft real-time, latências limitadas)"],
          ["Runtime de ML, filesystems robustos, rede TCP/IP completa", "Inviável/limitado", "Completo", "Completo"],
          ["Tamanho da imagem", "KBs–poucos MBs", "GBs", "Dezenas de MBs (imagem mínima sob medida)"],
          ["Tuning fino (cgroups, escalonadores, VM)", "Inexistente", "Completo", "Completo"],
          ["Ecossistema / custo de desenvolvimento", "Alto custo por componente", "Baixo", "Baixo"],
        ],
        [2526, 2200, 1800, 2500]
      ),
      p("Justificativa em três pontos:"),
      num("n13")("**A carga útil exige um SO rico.** Inferência de ML (runtime TensorFlow Lite), compressão de imagens, sistemas de arquivos com journaling e pilha de rede completa são inviáveis em um RTOS puro. O Yocto permite construir uma distribuição Linux **sob medida** — apenas os componentes necessários, imagem reproduzível bit a bit, superfície de ataque e consumo mínimos."),
      num("n13")("**PREEMPT_RT fecha a lacuna de determinismo.** O patch torna o kernel quase totalmente preemptível e transforma handlers de interrupção em threads escalonáveis. Com isso, as tarefas de voo (telemetria, controle de atitude) rodando em classes de tempo real obtêm latências máximas na casa de dezenas de microssegundos — suficiente para o laço de controle de atitude de um CubeSat (tipicamente 1–10 Hz)."),
      num("n13")("**O que é hard real-time de sobrevivência não fica no Linux.** Watchdog de hardware, sequenciamento de energia (EPS) e o modo de segurança residem em um microcontrolador supervisor com RTOS, fora do processador principal. Essa divisão é o estado da prática do setor: a SpaceX voa Linux nos Falcon 9 e Dragon, e o framework cFS da NASA roda sobre Linux e RTEMS. O Linux cuida do que exige riqueza de software; o MCU garante que, se tudo falhar, o satélite sobrevive para tentar de novo."),
      p("**Arquitetura de software resultante:**"),
      ...codeBlock([
        "┌─────────────────────────────────────────────────────────────┐",
        "│                  OBC — ARM Cortex-A53 (4 cores)             │",
        "│                Linux Yocto + PREEMPT_RT                     │",
        "│                                                             │",
        "│  core 0 (isolado)          cores 1–3                        │",
        "│  ┌──────────────────┐      ┌──────────────────────────────┐ │",
        "│  │ critical.slice   │      │ payload.slice                │ │",
        "│  │  telemetryd      │      │  edge-inference (ML)         │ │",
        "│  │  (SCHED_FIFO 80) │      │  compressão/indexação        │ │",
        "│  │  adcs-control    │      │  (SCHED_IDLE, CPUWeight=100) │ │",
        "│  │  watchdog-feeder │      │  MemoryMax=512M              │ │",
        "│  │  MemoryMin=192M  │      └──────────────────────────────┘ │",
        "│  └──────────────────┘                                       │",
        "├─────────────────────────────────────────────────────────────┤",
        "│  squashfs A/B (ro) │ overlay tmpfs │ ext4 data=journal      │",
        "│      NOR flash     │      RAM      │     eMMC /var/data     │",
        "└─────────────────────────────────────────────────────────────┘",
        "           ▲ alimenta                      ▲ supervisiona",
        "┌──────────┴──────────────────────────────┴──────────────────┐",
        "│   MCU supervisor (RTOS): watchdog de HW, EPS, safe mode     │",
        "└─────────────────────────────────────────────────────────────┘",
      ], 16),

      // ---------------- seção 2 ----------------
      h1("2. Estratégias de Tuning de Kernel e Gerenciamento de Recursos"),
      p("As três estratégias compartilham uma decisão arquitetural prévia: **todo processo do sistema é classificado em uma de duas castas**, implementadas como slices de cgroups v2 (`configs/systemd/critical.slice` e `configs/systemd/payload.slice`):"),
      bullet("**critical.slice** — telemetria/telecomando, controle de atitude, watchdog feeder. *Nunca* podem parar."),
      bullet("**payload.slice** — inferência de ML, compressão, indexação. Importantes, mas **100% sacrificáveis e reiniciáveis**: perder um frame de inferência não custa nada; perder o controle de atitude custa a missão."),
      p("Essa classificação é o que permite ao kernel tomar, sozinho e em milissegundos, as decisões certas de sacrifício que um operador humano tomaria — se houvesse um a bordo."),

      h2("2.1 Gerenciamento de Memória — sobreviver ao OOM sem reboot físico"),
      p("**O problema.** Com 1 GB de RAM e um payload de ML cujo consumo varia com o conteúdo das imagens, o esgotamento de memória não é hipótese, é rotina. O comportamento padrão do Linux é duplamente inaceitável aqui: o overcommit heurístico permite alocar mais memória do que existe, e quando a conta chega, o OOM killer escolhe uma vítima por heurística — podendo matar a telemetria para salvar o processo de ML."),
      p("**A estratégia** tem quatro camadas, da prevenção à recuperação (`configs/sysctl.d/99-orbital-memory.conf`):"),
      ...table(
        ["Camada", "Mecanismo", "Configuração", "Efeito"],
        [
          ["1. Falha previsível", "Desligar overcommit", "`vm.overcommit_memory=2`, `overcommit_ratio=80`", "`malloc()` que excederia a memória **falha na hora**, e o processo trata o erro — em vez de o sistema entrar em OOM minutos depois"],
          ["2. Válvula de escape sem tocar a flash", "Swap comprimido em RAM", "zram 256 MB (lz4) + `vm.swappiness=10`", "Picos transitórios do payload são absorvidos comprimindo páginas frias (~2–3×), sem nenhum ciclo de escrita na eMMC"],
          ["3. Confinamento", "cgroups v2", "payload: `MemoryHigh=384M` (freio suave), `MemoryMax=512M` (teto duro); críticos: `MemoryMin=192M` (reserva inviolável)", "O payload sente a pressão cedo e, no limite, o **OOM acontece dentro da caixa dele** — o kernel jamais reclama as páginas reservadas aos críticos"],
          ["4. Imunidade e última linha", "Blindagem dos críticos", "`OOMScoreAdjust=-1000` + `mlockall()` (telemetria); `+900` (payload); watchdog de HW", "O OOM killer é proibido de escolher um crítico e induzido a escolher o payload, que o systemd reinicia com backoff; se o kernel travar, o watchdog reinicia o OBC para a partição A/B íntegra"],
        ],
        [1500, 1700, 2700, 3126]
      ),
      p("**Evidência (demo/01-memoria.sh, executada neste projeto):** um hog de memória confinado a um scope com `MemoryMax=128M` foi morto pelo OOM killer **dentro do próprio cgroup** ao atingir o limite, enquanto o processo “crítico” simulado ao lado manteve seu heartbeat de 100 ms sem perder uma batida (maior intervalo observado durante o episódio de OOM: 125 ms):"),
      ...codeBlock([
        "hog alocou 112 MB...",
        "[OK] Hog morto pelo OOM killer DENTRO do cgroup (sinal 9 = SIGKILL).",
        "[OK] Telemetria simulada intacta durante o OOM: 28 batidas,",
        "     intervalo maximo 125 ms (nominal: 100 ms).",
      ]),

      h2("2.2 Escalonamento de Processos — prioridade absoluta, garantida por construção"),
      p("**O problema.** “Prioridade absoluta” não pode depender de boa vontade: com quatro busy-loops de inferência rodando, um escalonador justo (CFS/EEVDF, o padrão do Linux) dá ao processo de telemetria apenas a fração *justa* da CPU — e justiça é exatamente o que não queremos entre o suporte à vida da missão e a coleta de dados opcional."),
      p("**A estratégia** combina três mecanismos complementares (`configs/systemd/telemetry.service` e slices):"),
      num("n22")("**Classes de escalonamento distintas.** Os críticos rodam em `SCHED_FIFO` prioridade 80 — qualquer tarefa de tempo real **preempta imediatamente** toda a classe normal; entre os críticos, quem chega, roda até liberar. No kernel PREEMPT_RT, até os handlers de interrupção viram threads (prioridade padrão 50), de modo que a telemetria a prio 80 passa na frente do tratamento de interrupções comuns. O payload roda em `SCHED_IDLE`: só recebe CPU quando não há mais ninguém querendo."),
      num("n22")("**Isolamento espacial (cpusets).** O core 0 é reservado por linha de comando do kernel (`isolcpus=domain,managed_irq,0 irqaffinity=1-3`) e atribuído com exclusividade ao critical.slice (`AllowedCPUs=0`); o payload fica confinado aos cores 1–3 (`AllowedCPUs=1-3`). Os críticos não disputam *nem cache nem ciclos* com o ML — a interferência é eliminada por construção, não mitigada."),
      num("n22")("**Cintos de segurança.** `kernel.sched_rt_runtime_us=950000` garante que, se um processo RT entrar em busy-loop por bug, sobram 50 ms por segundo para o resto do sistema (incluindo o watchdog feeder). `CPUQuota=280%` no payload preserva margem térmica e de energia — CPU contínua a 100% estoura o orçamento de potência nos eclipses. E `CPUWeight=9000` vs `100` resolve a favor dos críticos qualquer disputa residual na classe normal."),
      p("**Evidência (demo/02-escalonamento.sh):** uma tarefa periódica de 10 ms disputando um único core com 4 busy-loops. Com todos na mesma prioridade, o atraso p99 da tarefa crítica chegou a **201,8 ms** — vinte períodos perdidos. Com os hogs rebaixados a `CPUWeight=1` (o mecanismo do payload.slice), o p99 caiu para **33,8 ms**, próximo da linha de base da máquina (18,1 ms):"),
      ...codeBlock([
        "A) crítica sozinha (baseline)        atraso max=  34.4 ms   p99=  18.1 ms",
        "B) + payload em prioridade IGUAL     atraso max= 203.7 ms   p99= 201.8 ms",
        "C) + payload rebaixado (CPUWeight=1) atraso max=  38.2 ms   p99=  33.8 ms",
      ], 16),
      p("No satélite, a garantia é ainda mais forte: `SCHED_FIFO` não divide tempo com a classe normal — preempta na hora, sem depender de pesos."),

      h2("2.3 I/O e Armazenamento — flash que dura e dados que sobrevivem à queda de energia"),
      p("**O problema.** Flash tem ciclos de escrita finitos (wear-out) e o satélite perde energia a cada eclipse com bateria degradada. Os dois riscos puxam em direções opostas: durabilidade pede escrever *imediatamente* (fsync), longevidade da flash pede escrever *o mínimo possível*. A estratégia resolve o conflito **separando o problema em camadas com requisitos diferentes**."),
      p("**Camada 1 — o sistema operacional não se escreve.** A raiz é uma imagem squashfs **somente-leitura** com duplicação A/B (`configs/fstab.example`): zero desgaste pelo SO, corrupção da raiz fisicamente impossível e atualização atômica (grava-se a imagem nova na partição inativa e troca-se o ponteiro do bootloader; três falhas de boot revertem automaticamente). Estado volátil (`/etc`, `/var/log`, `/tmp`) vive em overlayfs sobre tmpfs — o satélite acorda de cada reboot em estado conhecido."),
      p("**Camada 2 — dados de missão com integridade transacional.** A única partição gravável (`/var/data`, eMMC) usa ext4 com `data=journal`: dados *e* metadados passam pelo journal, então após qualquer queda de energia cada escrita está **completa ou ausente — nunca rasgada**. O custo (cada bloco escrito duas vezes) é aceito conscientemente: o gargalo desta partição é integridade, não vazão. `commit=5` limita a janela de perda do que não foi fsyncado; `noatime` elimina a escrita-fantasma que cada *leitura* geraria; `errors=remount-ro` congela o filesystem ao primeiro sinal de inconsistência em vez de continuar escrevendo sobre um sistema doente."),
      p("**Camada 3 — política de escrita por criticidade.** O tuning de writeback (`vm.dirty_bytes=32M`, `dirty_expire=5s`) limita, para *qualquer* processo, quanto dado pode existir só em RAM — encurtando a janela do que uma queda de energia leva embora. Sobre essa base, cada classe de dado paga apenas a durabilidade de que precisa: **telemetria** faz `fsync` por registro (perda zero, custo de wear aceito para kilobytes); **imagens do payload** acumulam em RAM e descem em lote (wear mínimo, perda de um lote é aceitável — a imagem seguinte chega em segundos). O `IOWeight` 10000 vs 100 garante que o dump de imagens nunca atrasa a gravação de telemetria."),
      p("**Evidência (demo/03-io.sh):** as três medições confirmam o desenho."),
      ...codeBlock([
        "[3A] 64 MB escritos sem fsync => Dirty: 3 MB -> 67 MB  (em RAM, perdíveis)",
        "     após sync                => Dirty: 0 MB           (duráveis na mídia)",
        "",
        "[3B] fsync a CADA registro:  11.143 ms   8.188 KB físicos  (amplificação 41,9x)",
        "     fsync em lote de 100:        81 ms    272 KB físicos  (amplificação  1,4x)",
        "     (mesmos 195 KB lógicos nos dois casos)",
        "",
        "[3C] gravador morto no meio do 8º registro: a recuperação por framing+CRC",
        "     validou 7 registros íntegros e descartou os 9 bytes rasgados do final.",
      ], 16),
      p("A medição 3B é o argumento central em números: a mesma carga lógica custou **30× mais bytes físicos e 137× mais tempo** no modo síncrono — wear que só se justifica para os dados que realmente não podem se perder. A 3C demonstra, em nível de aplicação, o mesmo contrato tudo-ou-nada que o `data=journal` dá em nível de bloco."),

      h2("2.4 Síntese: quem garante o quê"),
      ...table(
        ["Risco", "Mecanismo de SO", "Onde está"],
        [
          ["OOM mata processo crítico", "`overcommit=2`, `MemoryMin/Max`, `OOMScoreAdjust`, zram, mlockall", "sysctl.d/, slices, telemetry.service"],
          ["Payload rouba CPU do crítico", "`SCHED_FIFO` vs `SCHED_IDLE`, cpusets (core 0 isolado), `CPUWeight`, RT throttling", "telemetry.service, slices, cmdline do kernel"],
          ["Flash gasta / dados corrompem", "squashfs ro + A/B, overlay tmpfs, ext4 `data=journal`, `vm.dirty_*`, fsync por criticidade, `IOWeight`", "fstab.example, sysctl.d/"],
          ["Tudo acima falha", "systemd watchdog (15 s) por serviço → watchdog de HW → boot A/B com fallback", "telemetry.service, MCU supervisor"],
        ],
        [2300, 4200, 2526]
      ),

      // ---------------- seção 3 ----------------
      h1("3. Conexão com o ODS 9 e Impacto na Terra"),
      h2("3.1 O insight: o sertão e a órbita são o mesmo problema"),
      p("As restrições que moldaram cada decisão deste documento não são exclusivas do espaço:"),
      ...table(
        ["Restrição", "No CubeSat", "No campo remoto (Terra)"],
        [
          ["Energia escassa e intermitente", "Painel solar + eclipses", "Painel solar + noites/nublado, rede elétrica instável ou ausente"],
          ["Ninguém para apertar reset", "Órbita a 550 km", "Estação a 6 h de carro da cidade mais próxima"],
          ["Armazenamento frágil e barato", "eMMC industrial", "Cartão SD/eMMC de baixo custo"],
          ["Banda cara e intermitente", "Janelas de 5–10 min por órbita", "Link satelital/LoRa/4G rural, pago por MB"],
          ["Quedas de energia rotineiras", "Afundamento de tensão em eclipse", "Queda de rede, bateria descarregada"],
          ["Processos críticos vs secundários", "Telemetria vs inferência de ML", "Alarme de geada/incêndio vs análise histórica"],
        ],
        [2826, 2800, 3400]
      ),
      p("Um gateway de agricultura de precisão alimentado a painel solar no interior do Brasil é, em termos de engenharia de sistema operacional, **um CubeSat sem foguete**."),

      h2("3.2 A aplicação terrestre: gateway de borda para agricultura de precisão e monitoramento ambiental"),
      p("**A mesma imagem Yocto, com os mesmos arquivos de configuração deste repositório**, é reaproveitada em um gateway de campo (SoC ARM idêntico ou similar, ~US$ 50–80) que:"),
      bullet("coleta dados de sensores de solo, clima e armadilhas fotográficas (LoRa/Zigbee);"),
      bullet("roda inferência local — detecção de praga, geada, fogo, estresse hídrico — transmitindo só alertas e agregados pela conexão cara e intermitente (edge computing idêntico ao do satélite, pelo mesmo motivo: banda é o recurso mais caro);"),
      bullet("**sobrevive sozinho**: raiz read-only + A/B significa que queda de energia nunca corrompe o sistema e atualização remota nunca o “brica” (se a imagem nova falhar, volta sozinho para a anterior — essencial onde a visita técnica custa mais que o hardware); o confinamento por cgroups garante que o alarme de geada dispara mesmo com a análise de ML travada; a política de fsync por criticidade faz o cartão SD barato durar anos em vez de meses."),
      p("Cada linha de configuração mapeia diretamente: o `MemoryMax` que protegia a telemetria protege o alarme agrícola; o `data=journal` que protegia imagens multiespectrais protege o histórico de irrigação; o boot A/B que salvava a missão salva a safra."),

      h2("3.3 Alinhamento explícito com o ODS 9"),
      bullet("**Meta 9.1 (infraestrutura resiliente e de qualidade, com acesso equitativo):** o par satélite + gateway leva monitoramento e conectividade de dados exatamente às regiões sem infraestrutura — e a resiliência não vem de redundância cara, mas de *software*: as otimizações de SO deste documento são o que torna confiável um hardware barato."),
      bullet("**Meta 9.4 (modernizar a infraestrutura com eficiência de recursos):** edge computing corta a transmissão de dados em ordens de magnitude (kilobytes de alerta em vez de gigabytes de imagem), reduzindo custo de banda e consumo de energia por informação útil entregue."),
      bullet("**Metas 9.5 e 9.b (fortalecer pesquisa e capacidade tecnológica doméstica):** a cadeia proposta — Yocto, kernel Linux, cgroups — é 100% software livre: domínio tecnológico nacional sem royalties, replicável por universidades e startups brasileiras. O caminho espaço→campo é o mecanismo clássico de spin-off tecnológico, aqui com transferência literal (mesma imagem de SO)."),
      bullet("**Meta 9.c (acesso universal às TIC):** o gateway é também um ponto de acesso de dados em áreas sem cobertura, com o processamento local compensando a precariedade do link."),

      h2("3.4 Modelo de negócio em uma linha"),
      p("Constelação como serviço (alertas ambientais por assinatura para seguradoras agrícolas, cooperativas e órgãos públicos) + gateway de borda como produto, compartilhando **uma única base de software** — o custo de engenharia do segmento espacial é amortizado pelo volume do mercado terrestre, e cada melhoria em um lado beneficia o outro."),

      // ---------------- apêndices ----------------
      h1("Apêndice A — Artefatos do repositório"),
      ...table(
        ["Artefato", "Conteúdo"],
        [
          ["`configs/sysctl.d/99-orbital-memory.conf`", "Tuning de VM (overcommit, zram/swappiness, dirty_*), pânico e RT throttling — cada parâmetro comentado"],
          ["`configs/systemd/critical.slice`", "Reserva de memória, peso de CPU 9000, core 0 exclusivo, IOWeight máximo"],
          ["`configs/systemd/payload.slice`", "Tetos de memória, CPUWeight=100, cores 1–3, quota térmica, IOWeight mínimo"],
          ["`configs/systemd/telemetry.service`", "SCHED_FIFO 80, imunidade a OOM, mlock, watchdog de software"],
          ["`configs/systemd/payload-ml.service`", "SCHED_IDLE, OOMScoreAdjust=+900, restart com circuit breaker"],
          ["`configs/fstab.example`", "squashfs ro + A/B, overlays tmpfs, ext4 data=journal comentado"],
          ["`demo/run_demo.sh`", "Executa as 3 demonstrações (sem root; degrada graciosamente sem cgroups)"],
        ],
        [4200, 4826]
      ),

      h1("Apêndice B — Como reproduzir as evidências"),
      ...codeBlock(["cd demo && ./run_demo.sh"]),
      p("Requisitos: Linux com cgroups v2 e systemd (sessão de usuário) e python3. Nenhuma demo exige root nem altera configuração do sistema; sem cgroups delegados, os scripts caem em modo degradado (ulimit/nice) e avisam. Os números citados nas seções 2.1–2.3 foram obtidos em um Linux 6.17 x86-64 de 8 cores; os valores absolutos variam por máquina, mas as razões (confinamento do OOM, queda do p99, amplificação de escrita) se reproduzem."),
    ],
  }],
});

const out = path.join(__dirname, "..", "entrega", "GS-OperatingSystems-OtimizacaoFronteiraFinal.docx");
Packer.toBuffer(doc).then(buf => { fs.writeFileSync(out, buf); console.log("gerado:", out, buf.length, "bytes"); });
