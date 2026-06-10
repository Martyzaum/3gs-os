# Funções compartilhadas das demos (cores e cabeçalhos didáticos)
# shellcheck disable=SC2034

if [ -t 1 ]; then
    C_TITLE=$'\033[1;36m'; C_OK=$'\033[1;32m'; C_WARN=$'\033[1;33m'
    C_FAIL=$'\033[1;31m'; C_DIM=$'\033[2m'; C_RESET=$'\033[0m'
else
    C_TITLE=""; C_OK=""; C_WARN=""; C_FAIL=""; C_DIM=""; C_RESET=""
fi

titulo()  { printf '\n%s== %s ==%s\n' "$C_TITLE" "$*" "$C_RESET"; }
ok()      { printf '%s[OK]%s %s\n'   "$C_OK"   "$C_RESET" "$*"; }
aviso()   { printf '%s[!]%s %s\n'    "$C_WARN" "$C_RESET" "$*"; }
falha()   { printf '%s[X]%s %s\n'    "$C_FAIL" "$C_RESET" "$*"; }
nota()    { printf '%s    %s%s\n'    "$C_DIM"  "$*" "$C_RESET"; }

# Detecta se dá para criar scopes transientes com limites de memória/CPU
# (cgroups v2 delegados ao usuário via systemd). Sem isso, as demos caem
# para o modo degradado (ulimit/nice puro) com aviso.
tem_systemd_run_user() {
    systemd-run --user --scope -p MemoryMax=512M -- true >/dev/null 2>&1
}
