#!/usr/bin/env bash
# ============================================================================
# run_demo.sh — executa as três demonstrações do protótipo em sequência
#
#   1. Gerenciamento de memória  (falha previsível + OOM confinado por cgroup)
#   2. Escalonamento de CPU      (jitter do crítico com/sem payload rebaixado)
#   3. I/O e armazenamento       (janela de perda, wear vs fsync, registro rasgado)
#
# Requisitos: Linux com cgroups v2 + systemd (sessão de usuário), python3.
# Sem systemd/cgroups delegados, as demos degradam para ulimit/nice e avisam.
# Nenhuma das demos exige root e nenhuma altera configuração do sistema.
# ============================================================================
set -u
cd "$(dirname "$0")"
. ./lib.sh

printf '%s' "$C_TITLE"
cat <<'BANNER'
============================================================================
 PROTÓTIPO — Otimização de SO para CubeSat de edge computing
 Global Solution: Otimização para a Fronteira Final (ODS 9)
============================================================================
BANNER
printf '%s' "$C_RESET"

nota "Ambiente: $(uname -sr), $(nproc) cores, $(awk '/MemTotal/{printf "%.1f GB RAM", $2/1048576}' /proc/meminfo)"
if tem_systemd_run_user; then
    ok "cgroups v2 delegados via systemd disponíveis: demos completas."
else
    aviso "Sem systemd-run de usuário: demos rodarão em modo degradado."
fi

FALHAS=0
for demo in 01-memoria.sh 02-escalonamento.sh 03-io.sh; do
    echo
    printf '%s――――――――――――――――――――――――――――――――――――――――――――――――――――――――――%s\n' "$C_DIM" "$C_RESET"
    if ! bash "$demo"; then
        falha "Demo $demo terminou com erro."
        FALHAS=$((FALHAS + 1))
    fi
done

echo
if [ "$FALHAS" -eq 0 ]; then
    ok "Todas as demonstrações concluídas. Detalhes: docs/documento-tecnico.md"
else
    falha "$FALHAS demo(s) com erro."
    exit 1
fi
