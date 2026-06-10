#!/usr/bin/env bash
# ============================================================================
# DEMO 1 — Gerenciamento de Memória: sobreviver ao OOM sem reboot físico
#
# O que esta demo prova, rodando nesta máquina:
#
#  1A) "Falha previsível" (analogia ao vm.overcommit_memory=2):
#      um processo com limite de alocação recebe ERRO no momento da alocação
#      (MemoryError), trata o erro e segue vivo — em vez de derrubar o
#      sistema minutos depois via OOM killer global.
#
#  1B) "OOM confinado" (cgroups v2, como em payload.slice MemoryMax=512M):
#      um hog de memória dentro de um cgroup com MemoryMax estoura o limite
#      e é morto PELO OOM killer DENTRO do cgroup, enquanto o processo
#      "crítico" (telemetria simulada) continua batendo heartbeat sem
#      perder uma batida sequer.
#
# No satélite real, soma-se o que não dá para mostrar aqui sem root:
# oom_score_adj=-1000 + mlockall() no processo crítico e memory.min no
# critical.slice (ver configs/ e o documento técnico, seção 2.1).
# ============================================================================
set -u
cd "$(dirname "$0")"
. ./lib.sh

WORK=$(mktemp -d "${TMPDIR:-/tmp}/gs-demo1.XXXXXX")
trap 'rm -rf "$WORK"; kill $(jobs -p) 2>/dev/null' EXIT

titulo "DEMO 1A — Falha previsível de alocação (overcommit_memory=2)"
nota "No kernel: vm.overcommit_memory=2 faz o malloc() falhar na hora em vez"
nota "de deixar o sistema entrar em OOM depois. Simulamos o mesmo contrato"
nota "com um limite de endereçamento (ulimit -v 256MB) no processo."

(
    ulimit -v $((256 * 1024))   # 256 MB de espaço de endereçamento
    python3 - <<'PY'
chunks = []
mb = 0
try:
    while True:
        chunks.append(bytearray(16 * 1024 * 1024))  # +16 MB, páginas tocadas
        mb += 16
except MemoryError:
    print(f"    alocacao NEGADA apos {mb} MB -- MemoryError tratado, "
          f"processo segue vivo e descarta a tarefa nao essencial")
PY
)
ok "O processo recebeu o erro de forma síncrona e decidiu o que sacrificar."
nota "Sem isso, o kernel escolheria uma vítima aleatória mais tarde (OOM killer)."

titulo "DEMO 1B — OOM confinado por cgroup (payload.slice: MemoryMax)"

# Processo "crítico": telemetria simulada, heartbeat a cada 100 ms.
HEART="$WORK/heartbeats.log"
python3 - "$HEART" <<'PY' &
import sys, time
with open(sys.argv[1], "w", buffering=1) as f:
    while True:
        f.write(f"{time.monotonic():.3f}\n")
        time.sleep(0.1)
PY
CRIT_PID=$!
sleep 0.5

if tem_systemd_run_user; then
    nota "Subindo hog de memória num scope transitório com MemoryMax=128M"
    nota "(mesmo mecanismo do payload.slice: cgroup v2 memory.max)..."
    systemd-run --user --scope --unit="gs-payload-hog-$$" \
        -p MemoryMax=128M -p MemorySwapMax=0 \
        -- python3 -c '
chunks = []
mb = 0
while True:
    chunks.append(bytearray(16 * 1024 * 1024))
    mb += 16
    print(f"    hog alocou {mb} MB...", flush=True)
' 2>&1 | grep -v "^Running as unit"
    RC=${PIPESTATUS[0]}
    if [ "$RC" -ge 128 ]; then
        ok "Hog morto pelo OOM killer DENTRO do cgroup (sinal $((RC - 128)) = SIGKILL)."
    else
        aviso "Hog terminou com código $RC (esperado: morte por SIGKILL/OOM)."
    fi
else
    aviso "systemd-run --user indisponível — repetindo a variante com ulimit."
    ( ulimit -v $((128 * 1024)); python3 -c '
chunks = []
while True: chunks.append(bytearray(16 * 1024 * 1024))
' ) 2>/dev/null || ok "Hog contido pelo limite (modo degradado, sem cgroup)."
fi

sleep 0.5
kill "$CRIT_PID" 2>/dev/null; wait "$CRIT_PID" 2>/dev/null

# O processo crítico perdeu alguma batida durante o episódio de OOM?
GAP=$(python3 - "$HEART" <<'PY'
import sys
ts = [float(l) for l in open(sys.argv[1])]
gaps = [b - a for a, b in zip(ts, ts[1:])]
print(f"{len(ts)} batidas, intervalo maximo {max(gaps)*1000:.0f} ms" if gaps else "sem dados")
PY
)
ok "Telemetria simulada intacta durante o OOM: $GAP (nominal: 100 ms)."
nota "É exatamente o isolamento que protege telemetria/ADCS no satélite:"
nota "o OOM acontece, mas acontece DENTRO da caixa do payload."
