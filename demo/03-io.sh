#!/usr/bin/env bash
# ============================================================================
# DEMO 3 — I/O e Armazenamento: integridade em queda de energia × wear da flash
#
# Três evidências, medidas nesta máquina:
#
#  3A) A JANELA DE EXPOSIÇÃO: dados "escritos" pela aplicação ficam minutos
#      em RAM (páginas sujas / page cache) antes de chegar ao disco. Em
#      queda de energia, tudo isso evapora. Medimos o contador Dirty: do
#      kernel subindo ao escrever 64 MB sem fsync — e zerando após o fsync.
#      No satélite, vm.dirty_bytes=32M limita o pior caso (ver sysctl.d/).
#
#  3B) O PREÇO DA DURABILIDADE: fsync a cada registro garante zero perda,
#      mas multiplica os bytes fisicamente escritos (write amplification —
#      cada fsync força páginas + journal para a flash) e custa tempo.
#      Comparamos fsync-por-registro vs fsync-em-lote e medimos os bytes
#      reais (write_bytes em /proc/self/io). Conclusão do satélite:
#      política de fsync POR CRITICIDADE — telemetria síncrona, imagem em lote.
#
#  3C) RECUPERAÇÃO DE REGISTRO RASGADO: um gravador morto no MEIO de uma
#      escrita deixa um registro truncado. Com framing + CRC por registro
#      (mesmo princípio do journal do ext4 data=journal: tudo-ou-nada),
#      a recuperação descarta só o rabo rasgado e mantém o resto íntegro.
# ============================================================================
set -u
cd "$(dirname "$0")"
. ./lib.sh

# Precisa de um filesystem REAL (com writeback) — tmpfs não tem páginas sujas.
WORK="$(pwd)/.tmp-demo3"
mkdir -p "$WORK"
trap 'rm -rf "$WORK"' EXIT

dirty_kb() { awk '/^Dirty:/ {print $2}' /proc/meminfo; }

titulo "DEMO 3A — Janela de exposição: o que a queda de energia leva embora"
sync   # zera o passivo de páginas sujas de outros processos
sleep 1
D0=$(dirty_kb)
python3 - "$WORK/imagem.bin" <<'PY'
import sys
with open(sys.argv[1], "wb") as f:
    f.write(bytearray(64 * 1024 * 1024))   # 64 MB SEM fsync
PY
D1=$(dirty_kb)
nota "Dirty antes: $((D0 / 1024)) MB  ->  após escrever 64 MB sem fsync: $((D1 / 1024)) MB"
falha "Esses $(( (D1 - D0) / 1024 )) MB existem só na RAM: queda de energia agora = dados perdidos."
sync
D2=$(dirty_kb)
ok "Após fsync/sync: Dirty caiu para $((D2 / 1024)) MB — dados agora na mídia, duráveis."
nota "Tuning do satélite: vm.dirty_bytes=32M + dirty_expire=5s encurtam essa"
nota "janela para QUALQUER processo, mesmo os que esquecem o fsync."

titulo "DEMO 3B — Durabilidade × wear: fsync por registro vs em lote"
python3 - "$WORK" <<'PY'
import os, sys, time

REGISTROS, TAM, LOTE = 2000, 100, 100
work = sys.argv[1]

def grava(nome, cada):
    fd = os.open(os.path.join(work, nome), os.O_WRONLY | os.O_CREAT | os.O_TRUNC)
    t0 = time.monotonic()
    for i in range(REGISTROS):
        os.write(fd, b"R" * TAM)
        if (i + 1) % cada == 0:
            os.fsync(fd)
    os.fsync(fd); os.close(fd)
    return time.monotonic() - t0

def write_bytes():
    with open("/proc/self/io") as f:
        return int(next(l for l in f if l.startswith("write_bytes")).split()[1])

logico = REGISTROS * TAM
for nome, cada, rotulo in [("sync.log", 1, "fsync a CADA registro (telemetria)"),
                           ("lote.log", LOTE, f"fsync a cada {LOTE} (payload, lote)")]:
    wb0 = write_bytes(); dt = grava(nome, cada); wb = write_bytes() - wb0
    print(f"    {rotulo:38s} {dt*1000:7.0f} ms   {wb//1024:6d} KB fisicos "
          f"(amplificacao {wb/logico:4.1f}x sobre {logico//1024} KB logicos)")
PY
ok "Mesmos 195 KB lógicos; o modo síncrono multiplica escrita física e tempo."
nota "Flash tem ciclos de escrita finitos: amplificação = vida útil queimada."
nota "Por isso a política é POR CRITICIDADE: telemetria paga o preço do"
nota "fsync imediato; imagens do payload acumulam em RAM e descem em lote."

titulo "DEMO 3C — Registro rasgado: framing + CRC recuperam estado consistente"
python3 - "$WORK/telemetria.log" <<'PY'
import os, signal, struct, sys, time, zlib

log = sys.argv[1]

# --- gravador: registros [tamanho|payload|crc32]; morto no meio do 8o ---
pid = os.fork()
if pid == 0:
    fd = os.open(log, os.O_WRONLY | os.O_CREAT | os.O_TRUNC)
    for i in range(10):
        dado = f"T+{i:04d} bus=28.1V temp=-12C".encode()
        frame = struct.pack(">H", len(dado)) + dado + struct.pack(">I", zlib.crc32(dado))
        if i == 7:                       # "queda de energia" no meio do registro
            os.write(fd, frame[:9])      # só metade do frame chega
            os.fsync(fd)
            os._exit(0)
        os.write(fd, frame)
        os.fsync(fd)
    os._exit(0)
os.waitpid(pid, 0)

# --- recuperação no boot: varre e valida frame a frame ---
dados = open(log, "rb").read()
pos = integros = 0
while pos + 2 <= len(dados):
    (tam,) = struct.unpack_from(">H", dados, pos)
    fim = pos + 2 + tam + 4
    if fim > len(dados):
        break                            # frame truncado: rabo rasgado
    payload = dados[pos + 2 : pos + 2 + tam]
    (crc,) = struct.unpack_from(">I", dados, pos + 2 + tam)
    if crc != zlib.crc32(payload):
        break                            # corrompido: descarta daqui em diante
    integros += 1
    pos = fim
print(f"    arquivo tem {len(dados)} bytes; gravador morreu no meio do 8o registro")
print(f"    recuperacao validou {integros} registros integros e descartou "
      f"{len(dados) - pos} bytes rasgados no final")
PY
ok "Estado consistente após a 'queda': nenhum registro pela metade sobrevive."
nota "É o mesmo contrato que o ext4 data=journal dá em nível de BLOCO para"
nota "o filesystem inteiro: após o replay do journal, cada escrita está"
nota "completa ou ausente — nunca rasgada. (fstab.example, /var/data)"
