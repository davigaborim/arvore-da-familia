#!/usr/bin/env python3
"""Põe uma foto no site e liga às pessoas que aparecem nela.

Uso, da raiz do repositório:
    python ferramentas/adicionar_foto.py FOTO.jpg --pessoa Marina-Gaborim-Moreira \\
        --legenda "Marina no casamento da filha" --ano 1998 --retrato --recorte 0.30,0.08,0.35,0.45

    python ferramentas/adicionar_foto.py FOTO.jpg --pessoa Abel-dos-Reis-Moreira,Marina-Gaborim-Moreira \\
        --legenda "Abel e Marina em Campo Grande" --ano "anos 1970"

    python ferramentas/adicionar_foto.py --remover Marina-Gaborim-Moreira-1

O id da pessoa é o nome do arquivo da ficha, sem o .md (está também no fim
do endereço da página dela: #/pessoa/<id>).

O que faz:
- gira a foto pela orientação da câmera e apaga os metadados (GPS, aparelho);
- grava três tamanhos em AVIF, WebP e JPG em fotos/: grande (até 1600 px),
  média (800 px de largura) e retrato (320 x 400, recortado para o oval);
- registra a foto em fotos/fotos.json, com legenda, ano, crédito e pessoas;
- roda o gerar_dados.py, para o site já mostrar a foto.

--recorte diz onde está o rosto para o retrato oval: x,y,largura,altura, em
frações da foto (0 a 1) ou em pixels. Sem ele, o retrato sai do centro, um
pouco para cima. A proporção é sempre acertada para 4:5.
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from datetime import date
from pathlib import Path

try:
    from PIL import Image, ImageOps
except ImportError:
    sys.exit("Falta o Pillow: python -m pip install pillow")

RAIZ = Path(__file__).resolve().parent.parent
FOTOS = RAIZ / "fotos"
REGISTRO = FOTOS / "fotos.json"
VAULT_PADRAO = RAIZ.parent.parent
PASTA_PESSOAS = Path("Areas") / "Family-Tree-Davi" / "Pessoas"
TIPOS = ("grande", "media", "retrato")


def ler_registro() -> list:
    return json.loads(REGISTRO.read_text(encoding="utf-8")) if REGISTRO.exists() else []


def gravar_registro(fotos: list) -> None:
    REGISTRO.write_text(json.dumps(fotos, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def salvar(img: Image.Image, base: Path) -> None:
    img = img.convert("RGB")
    # o JPG herda o comentário (COM) da foto original se ele ficar em img.info;
    # do original só fica o perfil de cor
    img.info = {k: v for k, v in img.info.items() if k == "icc_profile"}
    img.save(base.with_suffix(".avif"), "AVIF", quality=55, speed=6)
    img.save(base.with_suffix(".webp"), "WEBP", quality=78, method=6)
    img.save(base.with_suffix(".jpg"), "JPEG", quality=82, optimize=True, progressive=True)


def caixa_recorte(img: Image.Image, recorte: str | None) -> tuple[int, int, int, int]:
    W, H = img.size
    if recorte:
        v = [float(x) for x in recorte.split(",")]
        if len(v) != 4:
            sys.exit("--recorte precisa de quatro números: x,y,largura,altura")
        if all(0 <= x <= 1 for x in v):
            v = [v[0] * W, v[1] * H, v[2] * W, v[3] * H]
        x, y, w, h = v
    else:
        w = min(W, H * 4 / 5)
        h = w * 5 / 4
        x, y = (W - w) / 2, max(0, (H - h) * 0.35)
    # acerta para 4:5 sem sair da foto
    cx, cy = x + w / 2, y + h / 2
    if w / h > 4 / 5:
        h = w * 5 / 4
    else:
        w = h * 4 / 5
    if h > H:
        h, w = H, H * 4 / 5
    if w > W:
        w, h = W, W * 5 / 4
    x = min(max(0, cx - w / 2), W - w)
    y = min(max(0, cy - h / 2), H - h)
    return int(x), int(y), int(x + w), int(y + h)


def pessoas_validas(ids: list[str], vault: Path) -> None:
    pasta = vault / PASTA_PESSOAS
    existentes = {p.stem for p in pasta.rglob("*.md")}
    faltam = [i for i in ids if i not in existentes]
    if faltam:
        dicas = []
        for f in faltam:
            parecidos = [e for e in existentes if f.lower().split("-")[0] in e.lower()][:5]
            dicas.append(f"  {f}: não existe. Parecidos: {', '.join(parecidos) or 'nenhum'}")
        sys.exit("Pessoa não encontrada nas fichas:\n" + "\n".join(dicas))


def adicionar(a) -> None:
    ids = [x.strip() for x in ",".join(a.pessoa).split(",") if x.strip()]
    if not ids:
        sys.exit("Diga quem está na foto com --pessoa <id>.")
    pessoas_validas(ids, a.vault)
    origem = Path(a.imagem)
    if not origem.exists():
        sys.exit(f"Não achei a imagem {origem}")
    img = ImageOps.exif_transpose(Image.open(origem))
    if a.girar:
        img = img.rotate(-a.girar, expand=True)
    if img.mode not in ("RGB", "L"):
        fundo = Image.new("RGB", img.size, "white")
        fundo.paste(img, mask=img.convert("RGBA").split()[-1])
        img = fundo

    fotos = ler_registro()
    usados = {f["arquivo"] for f in fotos}
    n = 1
    while f"{ids[0]}-{n}" in usados:
        n += 1
    nome = f"{ids[0]}-{n}"
    FOTOS.mkdir(exist_ok=True)

    grande = img.copy()
    grande.thumbnail((1600, 1600), Image.LANCZOS)
    salvar(grande, FOTOS / f"{nome}-grande")
    media = img.copy()
    media.thumbnail((800, 1600), Image.LANCZOS)
    salvar(media, FOTOS / f"{nome}-media")
    retrato = img.crop(caixa_recorte(img, a.recorte)).resize((320, 400), Image.LANCZOS)
    salvar(retrato, FOTOS / f"{nome}-retrato")

    ja_tem = {f.get("retrato") for f in fotos}
    item = {
        "arquivo": nome,
        "pessoas": ids,
        "legenda": a.legenda or "",
        "ano": a.ano or "",
        "credito": a.credito or "",
        "grande": list(grande.size),
        "media": list(media.size),
        "adicionada": date.today().isoformat(),
    }
    if a.retrato or ids[0] not in ja_tem:
        if a.retrato:
            for f in fotos:
                if f.get("retrato") == ids[0]:
                    f.pop("retrato")
        item["retrato"] = ids[0]
    fotos.append(item)
    gravar_registro(fotos)
    peso = sum(p.stat().st_size for p in FOTOS.glob(f"{nome}-*"))
    print(f"Foto {nome} gravada ({peso // 1024} KB nos 9 arquivos), ligada a: {', '.join(ids)}.")


def remover(nome: str) -> None:
    fotos = ler_registro()
    novas = [f for f in fotos if f["arquivo"] != nome]
    if len(novas) == len(fotos):
        sys.exit(f"Não há foto chamada {nome} em fotos/fotos.json.")
    for p in FOTOS.glob(f"{nome}-*"):
        if re.match(rf"^{re.escape(nome)}-({'|'.join(TIPOS)})\.(avif|webp|jpg)$", p.name):
            p.unlink()
    gravar_registro(novas)
    print(f"Foto {nome} removida.")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("imagem", nargs="?", help="arquivo da foto (jpg, png, heic convertido, webp...)")
    ap.add_argument("--pessoa", action="append", default=[], help="id da ficha; repita ou separe por vírgula")
    ap.add_argument("--legenda", help="o que a foto mostra")
    ap.add_argument("--ano", help="ano ou época, como 1952 ou 'anos 1970'")
    ap.add_argument("--credito", help="de quem é a foto, se for o caso")
    ap.add_argument("--retrato", action="store_true", help="usar como retrato oval da primeira pessoa")
    ap.add_argument("--recorte", help="onde está o rosto: x,y,largura,altura (0 a 1 ou pixels)")
    ap.add_argument("--girar", type=float, default=0, help="graus no sentido do relógio")
    ap.add_argument("--remover", metavar="ARQUIVO", help="tira a foto do site (nome como em fotos.json)")
    ap.add_argument("--vault", type=Path, default=VAULT_PADRAO, help="pasta do cofrinho")
    ap.add_argument("--sem-gerar", action="store_true", help="não roda o gerar_dados.py no fim")
    a = ap.parse_args()
    if a.remover:
        remover(a.remover)
    elif a.imagem:
        adicionar(a)
    else:
        ap.print_help()
        return
    if not a.sem_gerar:
        subprocess.run([sys.executable, str(RAIZ / "ferramentas" / "gerar_dados.py"), "--vault", str(a.vault)], check=True)


if __name__ == "__main__":
    main()
