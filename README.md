# Otimização para a Fronteira Final

Global Solution — **Operating Systems** | ODS 9: Indústria, Inovação e Infraestrutura

Estratégias de otimização de sistema operacional para o computador de bordo de um
**CubeSat de monitoramento ambiental com edge computing** — e sua reaplicação direta
em gateways IoT para agricultura de precisão em áreas remotas da Terra.

## Integrantes

| Nome | RM |
|---|---|
| Kaio Vinicius Meireles Alves | 553282 |
| Lucas Alves de Souza | 553956 |
| Guilherme Fernandes de Freitas | 554323 |
| João Pedro Chizzolini de Freitas | 553172 |

## Entregáveis

| O quê | Onde |
|---|---|
| **Documento técnico (Word)** | [`entrega/GS-OperatingSystems-OtimizacaoFronteiraFinal.docx`](entrega/) |
| Documento técnico (fonte Markdown) | [`docs/documento-tecnico.md`](docs/documento-tecnico.md) |
| Configurações reais comentadas (sysctl, systemd, fstab) | [`configs/`](configs/) |
| Demonstrações executáveis das 3 estratégias | [`demo/`](demo/) |

## As três estratégias, em uma linha cada

1. **Memória** — overcommit desligado (falha previsível), zram em vez de swap na flash,
   confinamento por cgroups v2: o OOM acontece *dentro da caixa do payload*, nunca na telemetria.
2. **CPU** — `SCHED_FIFO` + core isolado para os críticos; payload em `SCHED_IDLE` nos
   demais cores: prioridade absoluta por construção, com RT throttling como cinto de segurança.
3. **I/O** — raiz squashfs read-only com boot A/B, dados em ext4 `data=journal`,
   política de fsync por criticidade: a flash dura e nenhuma escrita sobrevive pela metade.

## Rodando a demonstração

```bash
cd demo && ./run_demo.sh
```

Requisitos: Linux com cgroups v2 + systemd (sessão de usuário) e `python3`.
Não exige root e não altera nenhuma configuração do sistema — limites de memória e
pesos de CPU são aplicados em *scopes* transitórios de usuário (`systemd-run --user`);
sem esse suporte, as demos degradam para `ulimit`/`nice` e avisam.

Saída esperada (resumo):

- **Demo 1**: hog de memória com `MemoryMax=128M` morre por OOM *dentro do cgroup*;
  o heartbeat do processo crítico simulado segue intacto.
- **Demo 2**: o atraso p99 de uma tarefa periódica de 10 ms sob carga cai de ~200 ms
  (prioridade igual) para ~34 ms (payload rebaixado via `CPUWeight`).
- **Demo 3**: 64 MB "escritos" ficam em páginas sujas até o `sync`; fsync por registro
  custa ~42× de amplificação de escrita vs ~1,4× em lote; recuperação por framing+CRC
  descarta registro rasgado após morte do gravador.

## Nota sobre a linha de comando do kernel (produção)

Os cpusets dos slices assumem o core 0 isolado no boot:

```
isolcpus=domain,managed_irq,0 irqaffinity=1-3
```

E a zram (256 MB, lz4) é criada por `zram-generator` ou script de init — ver
comentários em [`configs/sysctl.d/99-orbital-memory.conf`](configs/sysctl.d/99-orbital-memory.conf).
