#!/usr/bin/env bash
# ============================================================================
# DEMO 2 — Escalonamento de CPU: prioridade absoluta para o crítico
#
# Cenário reproduzido: uma tarefa "crítica" periódica (controle/telemetria,
# período de 10 ms com um pouco de trabalho de CPU por ciclo) disputando UM
# único core com um payload guloso (4 busy-loops), como no satélite em que
# tudo compete pelo mesmo silício.
#
# Três fases, todas presas ao mesmo core via taskset (cpuset em miniatura):
#   A) Crítica SOZINHA no core .............. linha de base (jitter mínimo)
#   B) Crítica + payload NA MESMA prioridade . o caos: jitter explode
#   C) Crítica + payload REBAIXADO ........... ordem restaurada
#      - preferencial: payload em cgroup com CPUWeight=1 (payload.slice)
#      - degradado:    payload em nice +19
#      - se permitido: crítica promovida a SCHED_FIFO (chrt -f 50)
#
# No satélite real (ver configs/ e seção 2.2 do documento): telemetria em
# SCHED_FIFO prio 80 + core 0 exclusivo via isolcpus + critical.slice
# CPUWeight=9000 vs payload.slice CPUWeight=100 e SCHED_IDLE.
# ============================================================================
set -u
cd "$(dirname "$0")"
. ./lib.sh

CORE=0
N_HOGS=4
WORK=$(mktemp -d "${TMPDIR:-/tmp}/gs-demo2.XXXXXX")
trap 'rm -rf "$WORK"; kill $(jobs -p) 2>/dev/null; wait 2>/dev/null' EXIT

# Tarefa crítica: a cada 10 ms acorda e executa uma fatia fixa de trabalho.
# Mede quanto cada ciclo atrasou além do período nominal (jitter).
medir_jitter() { # $1 = segundos de medição, $2 = "rt" p/ rodar em SCHED_FIFO
    local wrapper=(taskset -c "$CORE")
    [ "${2:-}" = rt ] && wrapper=(taskset -c "$CORE" chrt -f 50)
    "${wrapper[@]}" python3 - "$1" <<'PY'
import sys, time
dur = float(sys.argv[1])
PERIOD = 0.010
work = 0
deadline = time.monotonic()
lates = []
fim = time.monotonic() + dur
while time.monotonic() < fim:
    deadline += PERIOD
    # fatia de trabalho de CPU (~1-2 ms): laço de controle não é só sleep
    for _ in range(20000):
        work += 1
    resto = deadline - time.monotonic()
    if resto > 0:
        time.sleep(resto)
    lates.append(max(0.0, time.monotonic() - deadline))
lates.sort()
n = len(lates)
p99 = lates[int(n * 0.99) - 1] if n else 0.0
print(f"{n};{max(lates)*1000:.1f};{p99*1000:.1f}")
PY
}

hogs_start() { # $1 = "igual" | "nice" | "cgroup"
    for _ in $(seq "$N_HOGS"); do
        case "$1" in
            igual) taskset -c "$CORE" python3 -c 'while True: pass' & ;;
            nice)  taskset -c "$CORE" nice -n 19 python3 -c 'while True: pass' & ;;
            cgroup) systemd-run --user --scope --quiet -p CPUWeight=1 \
                      -- taskset -c "$CORE" python3 -c 'while True: pass' & ;;
        esac
    done
    sleep 0.3
}
hogs_stop() { kill $(jobs -p) 2>/dev/null; wait 2>/dev/null; sleep 0.2; }

relatorio() { # $1=rótulo $2=resultado(n;max;p99)
    IFS=';' read -r n mx p99 <<<"$2"
    printf '    %-38s ciclos=%-4s  atraso max=%6s ms   p99=%6s ms\n' "$1" "$n" "$mx" "$p99"
}

titulo "DEMO 2 — jitter da tarefa crítica (período 10 ms) no core $CORE"

nota "Fase A: tarefa crítica sozinha no core..."
A=$(medir_jitter 3)

nota "Fase B: + $N_HOGS busy-loops do 'payload' na MESMA prioridade..."
hogs_start igual
B=$(medir_jitter 3)
hogs_stop

if tem_systemd_run_user; then
    MODO="cgroup CPUWeight=1 (payload.slice)"
    nota "Fase C: payload confinado em scope com CPUWeight=1..."
    hogs_start cgroup
else
    MODO="nice +19 (modo degradado)"
    aviso "systemd-run --user indisponível; fase C usa nice +19."
    hogs_start nice
fi
# Bônus: tenta promover a crítica a SCHED_FIFO (no satélite ela roda assim).
if chrt -f 50 true 2>/dev/null; then
    nota "(privilégio RT disponível: crítica medida em SCHED_FIFO prio 50)"
    MODO="$MODO + crítica em SCHED_FIFO"
    C=$(medir_jitter 3 rt)
else
    C=$(medir_jitter 3)
fi
hogs_stop

titulo "Resultado"
relatorio "A) crítica sozinha (baseline)" "$A"
relatorio "B) + payload em prioridade IGUAL" "$B"
relatorio "C) + payload rebaixado [$MODO]" "$C"

B_P99=$(cut -d';' -f3 <<<"$B"); C_P99=$(cut -d';' -f3 <<<"$C")
echo
ok "Com o payload rebaixado, o p99 de atraso caiu de ${B_P99} ms para ${C_P99} ms."
nota "É o contrato do satélite: o payload usa 100% da CPU ociosa, mas cede"
nota "na hora em que o processo crítico precisa do core. Em produção a"
nota "garantia é ainda mais forte: SCHED_FIFO preempta imediatamente, sem"
nota "depender de pesos — chega a vez do crítico, ele roda. Ponto."
