#!/usr/bin/env python3
"""Imagem de prévia do link (img/og.jpg, 1200 x 630) com os números atuais.

A imagem é a própria capa do site (título, resumo com os números, barra de
certeza e leque), fotografada pelo Edge ou pelo Chrome sem janela. Os números
vêm do dados/arvore.js, pelo mesmo JS da capa: nada fica escrito aqui.

O gerador (ferramentas/gerar_dados.py) chama atualizar() no fim de cada
rodada. Cada JPG guarda no comentário a chave do que mostra (direção visual e
números); só é refeito quando a chave muda ou com --og. Com a pasta previa/,
refaz também previa/<x>/og.jpg, que o escolher_direcao.py copia para img/.

À mão, da raiz do repositório:
    python ferramentas/og.py           # refaz o que estiver velho
    python ferramentas/og.py --forcar  # refaz tudo

Precisa do Pillow e do Edge ou do Chrome (ou do caminho em ARVORE_NAVEGADOR).
Sem eles, avisa e deixa a imagem como está.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

LARG, ALT = 1200, 630
VERSAO = "og1"  # mude para refazer todas as imagens depois de mexer no CSS abaixo

# Esconde o topo, o rodapé e o resto da capa, e põe o título à esquerda e o
# leque à direita em 1200 x 630, nas cores e nas letras de cada direção.
CSS_OG = f"""
html, body {{ width: {LARG}px !important; height: {ALT}px !important; overflow: hidden !important; }}
body {{ margin: 0 !important; padding: 0 !important; background: var(--papel) !important; }}
.pular, .topo, .rodape, .gaveta, .busca-cheia, #conteudo > :not(.abertura),
.abertura .busca, .abertura .acoes, .leque-casa .dica {{ display: none !important; }}
#conteudo {{ margin: 0 !important; padding: 0 !important; min-height: 0 !important; }}
.abertura {{ height: {ALT}px; box-sizing: border-box; display: flex; align-items: center;
  margin: 0 !important; padding: 0 !important; border: 0 !important; }}
.abertura .miolo {{ width: 100%; max-width: none !important; box-sizing: border-box; margin: 0 !important;
  padding: 0 56px !important; display: grid !important; grid-template-columns: 530px minmax(0, 1fr) !important;
  gap: 36px !important; align-items: center !important; justify-items: stretch !important; text-align: left !important; }}
.abertura .miolo > div:first-child {{ display: block !important; max-width: none !important; }}
.abertura h1 {{ font-size: 56px !important; line-height: 1.06 !important; margin: 0 0 22px !important; }}
.abertura .resumo {{ font-size: 22px !important; line-height: 1.45 !important; max-width: none !important; margin: 0 0 26px !important; }}
.abertura .prova {{ width: auto !important; }}
.abertura .legenda {{ justify-content: flex-start !important; }}
.abertura .legenda, .abertura .legenda * {{ font-size: 16px !important; }}
.leque-casa {{ width: auto !important; margin: 0 !important; }}
"""

CAMINHOS = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
]
NOMES = ["msedge", "microsoft-edge", "google-chrome", "chrome", "chromium", "chromium-browser"]


def achar_navegador() -> str | None:
    env = os.environ.get("ARVORE_NAVEGADOR")
    if env:
        return env if Path(env).is_file() else None
    for c in CAMINHOS:
        if Path(c).is_file():
            return c
    for n in NOMES:
        if shutil.which(n):
            return shutil.which(n)
    return None


def direcao_de(html: str) -> str:
    m = re.search(r'<html\b[^>]*\bdata-direcao="(\w+)"', html)
    return m.group(1) if m else "base"


def chave(direcao: str, stats: dict) -> str:
    """O que a imagem mostra: direção visual e os números da capa."""
    e = stats.get("elos", {})
    return (f"{VERSAO}|{direcao}|{stats.get('antepassados')}|{stats.get('parentes')}|{stats.get('geracoes')}"
            f"|{e.get('confirmado')}|{e.get('provavel')}|{e.get('hipotese')}")


def chave_atual(jpg: Path) -> str | None:
    if not jpg.is_file():
        return None
    try:
        from PIL import Image
        with Image.open(jpg) as im:
            c = im.info.get("comment")
    except Exception:
        return None
    return c.decode("utf-8", "replace") if isinstance(c, bytes) else c


def pares(raiz: Path) -> list[tuple[Path, Path]]:
    """(página fotografada, imagem gravada): a raiz e cada prévia."""
    lista = [(raiz / "index.html", raiz / "img" / "og.jpg")]
    lista += [(p, p.parent / "og.jpg") for p in sorted((raiz / "previa").glob("*/index.html"))]
    return [(p, j) for p, j in lista if p.is_file()]


def fotografar(pagina: Path, saida: Path, ch: str, navegador: str) -> str | None:
    """Fotografa a capa de `pagina` em `saida`. Devolve o erro ou None."""
    from PIL import Image
    html = pagina.read_text(encoding="utf-8")
    if "</head>" not in html:
        return "a página não tem </head>"
    html = html.replace("</head>", f"<style>{CSS_OG}</style>\n</head>", 1)
    # ao lado da página original, para os caminhos relativos (css/, js/, dados/) valerem
    temp = pagina.parent / "_og_temporario.html"
    perfil = Path(tempfile.mkdtemp(prefix="arvore-og-"))
    png = perfil / "og.png"
    try:
        temp.write_text(html, encoding="utf-8")
        cmd = [navegador, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
               "--no-default-browser-check", "--disable-extensions", "--mute-audio",
               f"--user-data-dir={perfil}", f"--window-size={LARG},{ALT}", "--force-device-scale-factor=1",
               "--virtual-time-budget=15000", f"--screenshot={png}", temp.resolve().as_uri() + "#/"]
        try:
            subprocess.run(cmd, capture_output=True, timeout=90)
        except (OSError, subprocess.SubprocessError) as e:
            return f"o navegador não abriu ({e})"
        if not png.is_file():
            return "o navegador não gravou a imagem"
        with Image.open(png) as im:
            im = im.convert("RGB")
            if im.size != (LARG, ALT):
                if im.width < LARG or im.height < ALT:
                    return f"a imagem saiu com {im.width} x {im.height}"
                im = im.crop((0, 0, LARG, ALT))
            saida.parent.mkdir(parents=True, exist_ok=True)
            im.save(saida, "JPEG", quality=86, optimize=True, progressive=True, comment=ch.encode("utf-8"))
        return None
    finally:
        temp.unlink(missing_ok=True)
        shutil.rmtree(perfil, ignore_errors=True)


def atualizar(raiz: Path, stats: dict, forcar: bool = False) -> list[str]:
    """Refaz as imagens de prévia cuja chave mudou. Devolve as mensagens."""
    if not (raiz / "js" / "paginas.js").is_file():
        return []  # não é o site inteiro (por exemplo, nos testes do gerador)
    velhas = []
    for pagina, jpg in pares(raiz):
        ch = chave(direcao_de(pagina.read_text(encoding="utf-8")), stats)
        if forcar or chave_atual(jpg) != ch:
            velhas.append((pagina, jpg, ch))
    if not velhas:
        return []
    nomes = ", ".join(j.relative_to(raiz).as_posix() for _, j, _ in velhas)
    try:
        import PIL  # noqa: F401
    except ImportError:
        return [f"AVISO: {nomes} não foi refeito (falta o Pillow: python -m pip install -U pillow)."]
    nav = achar_navegador()
    if not nav:
        return [f"AVISO: {nomes} não foi refeito: não achei o Edge nem o Chrome "
                "(ou ponha o caminho em ARVORE_NAVEGADOR)."]
    msgs = []
    for pagina, jpg, ch in velhas:
        erro = fotografar(pagina, jpg, ch, nav)
        rel = jpg.relative_to(raiz).as_posix()
        msgs.append(f"AVISO: {rel} não foi refeito: {erro}." if erro else f"Imagem de prévia refeita: {rel}.")
    return msgs


def stats_do_site(raiz: Path) -> dict:
    """Os números que estão no dados/arvore.js (para rodar este arquivo sozinho)."""
    txt = (raiz / "dados" / "arvore.js").read_text(encoding="utf-8")
    dados = json.loads(txt[txt.index("{"):txt.rindex("}") + 1])
    return dados["stats"]


if __name__ == "__main__":
    raiz = Path(__file__).resolve().parent.parent
    for m in atualizar(raiz, stats_do_site(raiz), forcar="--forcar" in sys.argv) or ["As imagens de prévia já estavam em dia."]:
        print(m)
