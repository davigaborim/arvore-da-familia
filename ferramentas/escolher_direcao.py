#!/usr/bin/env python3
"""Aplica ao site a direção visual escolhida entre as prévias A, B e C.

Uso, da raiz do repositório, na branch previa-visuais:
    python ferramentas/escolher_direcao.py b
    python ferramentas/escolher_direcao.py b --vault "C:/caminho/do/cofrinho"

Faz, nesta ordem:
  1. copia previa/<x>/estilo.css para css/direcao.css;
  2. leva para o index.html da raiz o data-direcao, as fontes, a cor da barra
     do navegador (theme-color) e a marca do topo da prévia, e liga o
     css/direcao.css depois do css/site.css;
  3. confere que a Árvore abre na Linha do tempo (js/paginas.js);
  4. passa as cores e as letras da direção para a 404.html;
  5. copia previa/<x>/og.jpg, a imagem do link no visual da direção, para
     img/og.jpg;
  6. tira do LEIA-ME o que só vale enquanto há prévias e registra a direção
     em "Decisões de visual";
  7. roda o gerador (ferramentas/gerar_dados.py), que também põe o ?v= do
     css/direcao.css no index.html e refaz o img/og.jpg se os números
     tiverem mudado desde a prévia;
  8. apaga a pasta previa/ e este comando, que só serve uma vez. Com
     --manter-previa, os dois ficam: as prévias continuam abrindo em
     previa/ e dá para rodar de novo com outra letra.

Tudo o que muda é calculado antes de gravar: se faltar alguma peça na prévia
ou no index.html, nada é escrito. Se o gerador parar, a pasta previa/ fica,
e dá para corrigir e rodar de novo.

Não faz commit nem push. Para desfazer antes do commit:
    git restore . && git clean -f css p
"""
from __future__ import annotations

import argparse
import re
import shutil
import subprocess
import sys
from datetime import date
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent

DIRECOES = {
    "a": {
        "nome": "Catálogo",
        "decisao": (
            "Referência: as páginas de ensaio da The Public Domain Review e o\n"
            "  *A Chart of Biography*, de Joseph Priestley (1765). Papel creme, tinta\n"
            "  preta e vermelho nos destaques; letras Libre Caslon Text e Source Sans 3.\n"
            "  Na linha do tempo, os anos correm na horizontal (na vertical em tela\n"
            "  estreita)."
        ),
    },
    "b": {
        "nome": "Atlas",
        "decisao": (
            "Referência: o *Atlas Maior*, de Joan Blaeu (Amsterdã, 1662 a 1665), e, no\n"
            "  modo escuro, o *Atlas Coelestis*, de Johann Gabriel Doppelmayr (1742).\n"
            "  Pergaminho e tinta sépia, azul-marinho e creme no modo escuro; letras IM\n"
            "  Fell English e EB Garamond. Na linha do tempo, os anos correm na\n"
            "  vertical, com o mais antigo em cima."
        ),
    },
    "c": {
        "nome": "Explorador",
        "decisao": (
            "Referência: o Gapminder Tools, de Hans Rosling. Fundo cinza-claro e\n"
            "  cores das quatro linhas dos avós testadas para daltonismo; letras IBM\n"
            "  Plex Sans e IBM Plex Mono; menu na lateral no computador. A linha do\n"
            "  tempo é feita de anéis, com Davi no centro, e as bolinhas podem ser\n"
            "  coloridas pela chance de ser antepassado."
        ),
    },
    "d": {
        "nome": "Álbum",
        "decisao": (
            "Referência: o deck de Copenhague (apresentacoes/copenhagen-26), aprovado\n"
            "  pelo Davi em 06/12/2026, que vem da identidade da Burger King de 2021.\n"
            "  Creme, marrom, vermelho, laranja e amarelo chapados; letras Bagel Fat One\n"
            "  nos títulos e Rubik no resto; moldura grossa, ondas no rodapé. A cor diz a\n"
            "  linha dos avós e a densidade da tinta diz a certeza. Na linha do tempo,\n"
            "  os anos correm na vertical, com o mais antigo em cima."
        ),
    },
    "e": {
        "nome": "Leque",
        "decisao": (
            "Referência: o aplicativo da árvore do FamilySearch (leque colorido pelas\n"
            "  linhas dos avós, caixas da esquerda para a direita), as caixas do WikiTree\n"
            "  e a primeira árvore feita no claude.ai em 24/12/2026, que o Davi achou mais\n"
            "  bonita. O site é a árvore: a capa abre no leque, o menu tem só Árvore,\n"
            "  Curiosidades e Pessoas, e o resto vira curiosidade. Faixa amarela de ipê,\n"
            "  tinta quase preta, letras Gabarito e Instrument Sans."
        ),
    },
}

ESTILO_404 = """<style>
body{{margin:0;min-height:100vh;display:grid;place-items:center;background:{papel};color:{tinta};font:18px/1.6 {f_texto};padding:24px}}
@media (prefers-color-scheme:dark){{body{{background:{papel_e};color:{tinta_e}}}a{{color:{link_e}!important}}}}
h1{{font:700 2.2rem/1.1 {f_titulo};margin:0 0 .4em}}a{{color:{link};font-weight:700}}
</style>"""


class Falha(Exception):
    """Peça que falta: nada foi gravado."""


def ler(p: Path) -> str:
    return p.read_text(encoding="utf-8")


def achar(rx: str, texto: str, onde: str, flags: int = 0) -> re.Match:
    m = re.search(rx, texto, flags)
    if not m:
        raise Falha(f"não achei {onde}")
    return m


def trocar_um(rx: str, novo, texto: str, onde: str, flags: int = 0) -> str:
    """Troca exatamente uma ocorrência; zero ou mais de uma é falha."""
    n = len(re.findall(rx, texto, flags))
    if n != 1:
        raise Falha(f"esperava 1 {onde}, achei {n}")
    return re.sub(rx, novo, texto, count=1, flags=flags)


def variaveis(css: str, seletor: str) -> dict[str, str]:
    """As --variáveis de um bloco `seletor { ... }` do CSS (o primeiro)."""
    m = achar(re.escape(seletor) + r"\s*\{([^}]*)\}", css, f"o bloco {seletor} no estilo.css")
    return {k: v.strip() for k, v in re.findall(r"--([\w-]+)\s*:\s*([^;]+);", m.group(1))}


def novo_index(h: str, pv: str, letra: str) -> str:
    fontes = achar(r'<link rel="stylesheet" href="https://fonts\.googleapis\.com/[^"]*">', pv,
                   "o link das fontes na prévia").group(0)
    tema = achar(r'<meta name="theme-color" content="[^"]*">', pv, "o theme-color na prévia").group(0)
    marca = achar(r'<a class="marca"[^>]*>\s*(<svg[\s\S]*?</svg>)', pv, "a marca do topo na prévia").group(1)

    html_tag = achar(r"<html\b([^>]*)>", h, "a tag <html> no index.html")
    attrs = re.sub(r'\s*data-direcao="[^"]*"', "", html_tag.group(1))
    h = h[:html_tag.start()] + f'<html{attrs} data-direcao="{letra}">' + h[html_tag.end():]
    h = trocar_um(r'<link rel="stylesheet" href="https://fonts\.googleapis\.com/[^"]*">',
                  lambda _m: fontes, h, "link de fontes no index.html")
    h = trocar_um(r'<meta name="theme-color" content="[^"]*">', lambda _m: tema, h, "theme-color no index.html")
    h = trocar_um(r'(<a class="marca"[^>]*>\s*)<svg[\s\S]*?</svg>', lambda m: m.group(1) + marca, h,
                  "marca do topo no index.html")
    # o menu próprio da direção (a E troca o menu inteiro); sem ele, o menu padrão volta
    h = re.sub(r'<script>window\.PAGINAS = [^<]*</script>\n', "", h)
    pag = re.search(r'window\.PAGINAS = [^<\n]*;', pv)
    if pag:
        h = trocar_um(r'(<script>\n  // tema antes de pintar)', lambda m: f"<script>{pag.group(0)}</script>\n" + m.group(1), h,
                      "o script do tema no index.html")
    if 'href="css/direcao.css' not in h:
        h = trocar_um(r'(<link rel="stylesheet" href="css/site\.css[^"]*">)',
                      lambda m: m.group(1) + '\n<link rel="stylesheet" href="css/direcao.css">', h,
                      "link do css/site.css no index.html")
    return h


def novo_404(h: str, css: str) -> str:
    claro, escuro = variaveis(css, ":root"), variaveis(css, ':root[data-tema="escuro"]')
    for k in ("papel", "tinta", "capa", "f-texto", "f-titulo"):
        if k not in claro:
            raise Falha(f"falta --{k} no :root do estilo.css")
    estilo = ESTILO_404.format(
        papel=claro["papel"], tinta=claro["tinta"], link=claro["capa"],
        f_texto=claro["f-texto"], f_titulo=claro["f-titulo"],
        papel_e=escuro.get("papel", claro["papel"]), tinta_e=escuro.get("tinta", claro["tinta"]),
        link_e=escuro.get("capa-2", escuro.get("tinta", claro["tinta"])))
    return trocar_um(r"<style>[\s\S]*?</style>", lambda _m: estilo, h, "bloco <style> na 404.html")


def novo_paginas(js: str) -> tuple[str, str]:
    """A Árvore sem desenho no endereço abre na Linha do tempo."""
    m = re.search(r'(\["tempo", "caixas", "familia", "leque"\]\.includes\(partes\[0\]\) \? partes\[0\] : (?:E \? "leque" : )?)"(\w+)"', js)
    if not m:
        return js, "AVISO: não achei em js/paginas.js a linha do desenho padrão da Árvore; confira à mão."
    if m.group(2) == "tempo":
        return js, "A Árvore já abria na Linha do tempo (js/paginas.js)."
    return js[:m.start()] + m.group(1) + '"tempo"' + js[m.end():], "A Árvore passou a abrir na Linha do tempo (js/paginas.js)."


def novo_leia_me(t: str, letra: str, hoje: date, manter_previa: bool = False) -> tuple[str, list[str]]:
    avisos = []
    if not manter_previa:
        t2 = re.sub(r"<!-- previa:inicio[\s\S]*?<!-- previa:fim -->\n?", "", t)
        if t2 == t:
            avisos.append("AVISO: o LEIA-ME não tinha o trecho das prévias marcado; ficou como estava.")
        t = t2
    d = DIRECOES[letra]
    bloco = (f"- Direção escolhida: **{letra.upper()}, {d['nome']}**, aplicada em "
             f"{hoje.strftime('%d/%m/%Y')}.\n  {d['decisao']}\n"
             "- O visual da direção fica em `css/direcao.css`, carregado depois do\n"
             "  `css/site.css` (o visual de base, verde, de livro de registro). O que ele\n"
             "  troca, como o formato do retrato, as cores do carimbo e as das linhas dos\n"
             "  avós, vale por cima do que está descrito abaixo.")
    if manter_previa:  # as marcas ficam, para a troca seguinte achar o trecho
        bloco = ("<!-- visual:inicio · ferramentas/escolher_direcao.py troca este trecho pela direção escolhida -->\n"
                 + bloco + "\n<!-- visual:fim -->")
    t2 = re.sub(r"<!-- visual:inicio[\s\S]*?<!-- visual:fim -->", lambda _m: bloco, t)
    if t2 == t:
        avisos.append("AVISO: o LEIA-ME não tinha o trecho do visual marcado; a direção não foi registrada lá.")
    t = t2
    if not manter_previa:
        linhas = [ln for ln in t.split("\n") if not ln.startswith(("previa/", "ferramentas/escolher_direcao.py"))]
        t = "\n".join(linhas)
    t = t.replace("css/site.css          todo o visual (claro e escuro)",
                  "css/site.css          visual de base (claro e escuro)")
    if "css/direcao.css " not in t:
        t = t.replace("css/site.css          visual de base (claro e escuro)\n",
                      "css/site.css          visual de base (claro e escuro)\n"
                      "css/direcao.css       visual da direção escolhida, carregado depois do site.css\n")
    if not manter_previa:
        t = t.replace(" (e nas prévias)", "")
    return t, avisos


def git_avisos(raiz: Path) -> list[str]:
    avisos = []
    try:
        ramo = subprocess.run(["git", "branch", "--show-current"], cwd=raiz, capture_output=True,
                              text=True, timeout=20).stdout.strip()
        sujos = subprocess.run(["git", "status", "--porcelain"], cwd=raiz, capture_output=True,
                               text=True, timeout=20).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return avisos
    if ramo and ramo != "previa-visuais":
        avisos.append(f"AVISO: a branch atual é {ramo}, não previa-visuais.")
    if sujos:
        n = len(sujos.splitlines())
        avisos.append(f"AVISO: já havia {n} arquivo(s) mudado(s) sem commit; o desfazer "
                      "(git restore) também os voltaria.")
    return avisos


def aplicar(raiz: Path, letra: str, gerar: bool = True, vault: Path | None = None,
            hoje: date | None = None, manter_previa: bool = False) -> list[str]:
    """Aplica a direção `letra` ao site em `raiz`. Devolve as mensagens."""
    letra = letra.lower()
    if letra not in DIRECOES:
        raise Falha(f"direção desconhecida: {letra!r} (use a, b, c, d ou e)")
    hoje = hoje or date.today()
    pasta = raiz / "previa" / letra
    if not (pasta / "estilo.css").is_file() or not (pasta / "index.html").is_file():
        raise Falha(f"não achei previa/{letra}/estilo.css e previa/{letra}/index.html. "
                    "A direção já foi aplicada? A pasta previa/ sai no fim do comando.")
    msgs = git_avisos(raiz)

    css = ler(pasta / "estilo.css")
    pv = ler(pasta / "index.html")
    css_novo = (f"/* Direção {letra.upper()} ({DIRECOES[letra]['nome']}), escolhida em {hoje.strftime('%d/%m/%Y')}: "
                f"cópia de previa/{letra}/estilo.css\n   feita por ferramentas/escolher_direcao.py. */\n\n"
                + css.replace("Carrega depois de ../../css/site.css", "Carrega depois de css/site.css"))

    # tudo calculado antes de gravar: se faltar uma peça, nada muda no disco
    novos: dict[Path, str] = {}
    novos[raiz / "index.html"] = novo_index(ler(raiz / "index.html"), pv, letra)
    if (raiz / "404.html").is_file():
        novos[raiz / "404.html"] = novo_404(ler(raiz / "404.html"), css)
    if (raiz / "js" / "paginas.js").is_file():
        js, msg = novo_paginas(ler(raiz / "js" / "paginas.js"))
        novos[raiz / "js" / "paginas.js"] = js
        msgs.append(msg)
    if (raiz / "LEIA-ME.md").is_file():
        leia, av = novo_leia_me(ler(raiz / "LEIA-ME.md"), letra, hoje, manter_previa)
        novos[raiz / "LEIA-ME.md"] = leia
        msgs += av
    novos[raiz / "css" / "direcao.css"] = css_novo

    (raiz / "css").mkdir(exist_ok=True)
    for arq, texto in novos.items():
        if not arq.is_file() or ler(arq) != texto:
            arq.write_text(texto, encoding="utf-8")
    # a imagem do link no visual da direção; o gerador a refaz se os números mudaram
    if (pasta / "og.jpg").is_file():
        (raiz / "img").mkdir(exist_ok=True)
        shutil.copyfile(pasta / "og.jpg", raiz / "img" / "og.jpg")
    else:
        msgs.append(f"AVISO: não há previa/{letra}/og.jpg; o gerador refaz img/og.jpg na direção nova.")

    if gerar:
        cmd = [sys.executable, str(raiz / "ferramentas" / "gerar_dados.py")]
        if vault:
            cmd += ["--vault", str(vault)]
        r = subprocess.run(cmd, cwd=raiz)
        if r.returncode != 0:
            raise Falha("o gerador parou (veja acima). A pasta previa/ ficou; corrija e rode de novo.")

    if manter_previa:
        msgs.append("As prévias ficaram em previa/ (--manter-previa).")
    else:
        shutil.rmtree(raiz / "previa")
        for arq in (raiz / "ferramentas" / "escolher_direcao.py",
                    raiz / "ferramentas" / "testes" / "test_escolher_direcao.py"):
            arq.unlink(missing_ok=True)
    msgs.append(f"Direção {letra.upper()} ({DIRECOES[letra]['nome']}) aplicada. Nada foi publicado.")
    return msgs


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("direcao", choices=["a", "b", "c", "d", "e", "A", "B", "C", "D", "E"], help="a (Catálogo), b (Atlas), c (Explorador), d (Álbum) ou e (Leque)")
    ap.add_argument("--vault", type=Path, help="pasta do cofrinho para o gerador (padrão: a do gerador)")
    ap.add_argument("--manter-previa", action="store_true",
                    help="não apaga previa/ nem este comando (as prévias seguem no ar)")
    a = ap.parse_args()
    letra = a.direcao.lower()
    try:
        msgs = aplicar(RAIZ, letra, vault=a.vault, manter_previa=a.manter_previa)
    except Falha as e:
        sys.exit(f"Parei: {e}")
    for m in msgs:
        print(m)
    nome = DIRECOES[letra]["nome"]
    print(f"""
Mudaram index.html, 404.html, img/og.jpg, js/paginas.js (se precisou), LEIA-ME.md,
css/direcao.css (novo), dados/arvore.js e p/ (gerador). Saíram previa/ e este comando.

Próximos passos:
  1. python -m http.server 8812 e abrir http://localhost:8812/ no computador e no celular
     (capa, Árvore, uma pessoa, busca)
  2. git add -A
     git commit -m "Visual: direção {letra.upper()} ({nome})"
  3. git checkout main
     git pull
     git merge previa-visuais
  4. git push

Para desfazer antes do commit: git restore . && git clean -f css p""")


if __name__ == "__main__":
    main()
