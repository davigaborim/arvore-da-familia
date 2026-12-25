"""Imagem de prévia por pessoa (og:image do link mandado no WhatsApp).

Desenha, sem serviço externo, um cartão de 600 x 315 com o nome, o
parentesco, as datas, a chance de ser antepassado e o caminho até Davi.
Chamado por gerar_dados.py com --cartoes. Grava img/p/<id>.png e só
reescreve o arquivo quando o desenho muda, para não pesar no git.
"""
from __future__ import annotations

import io
import re
from pathlib import Path

PESO = {"confirmado": 0.98, "provavel": 0.75, "hipotese": 0.45, "familia": 0.75}
L, A = 600, 315
FUNDO, TINTA, TINTA2, LINHA, ACESO = (246, 242, 234), (28, 25, 21), (93, 86, 76), (210, 202, 188), (179, 48, 28)

FONTES = {
    "titulo": ["C:/Windows/Fonts/georgiab.ttf", "/Library/Fonts/Georgia Bold.ttf",
               "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"],
    "texto": ["C:/Windows/Fonts/georgia.ttf", "/Library/Fonts/Georgia.ttf",
              "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"],
}


def _fonte(tipo: str, tam: int):
    from PIL import ImageFont
    for f in FONTES[tipo]:
        if Path(f).exists():
            return ImageFont.truetype(f, tam)
    return ImageFont.load_default(size=tam)


def _ano(s: str):
    m = re.search(r"entre (\d{4}) e (\d{4})", s or "")
    if m:
        return (int(m.group(1)) + int(m.group(2))) // 2
    m = re.search(r"\d{4}", s or "")
    return int(m.group(0)) if m else None


def _chance(P: dict, raiz: str):
    memo = {}

    def a(i):
        if i == raiz:
            return 1.0
        if i in memo:
            return memo[i]
        resto = 1.0
        for c in P[i].get("fi", []):
            pc = P.get(c)
            if not pc or "a" not in pc:
                continue
            if pc.get("pai") == i:
                q = PESO[pc.get("paiC") or "hipotese"]
            elif pc.get("mae") == i:
                q = PESO[pc.get("maeC") or "hipotese"]
            else:
                continue
            resto *= 1 - q * a(c)
        memo[i] = 1 - resto
        return memo[i]
    return a


def _pct(v: float) -> str:
    return "99%" if v >= 0.995 else "menos de 1%" if v < 0.01 else f"{round(v * 100)}%"


def _quebra(desenho, texto: str, fonte, larg: int, max_linhas: int) -> list[str]:
    palavras, linhas, atual = [], [], ""
    for w in texto.split():  # "o Velho", "a Moça": o artigo do epíteto não fica sozinho no fim da linha
        if palavras and palavras[-1] in ("o", "a") and len(palavras) > 1 and palavras[-2].endswith(","):
            palavras[-1] += " " + w
        else:
            palavras.append(w)
    for p in palavras:
        teste = (atual + " " + p).strip()
        if desenho.textlength(teste, font=fonte) <= larg:
            atual = teste
        else:
            linhas.append(atual)
            atual = p
    linhas.append(atual)
    if len(linhas) > max_linhas:
        linhas = linhas[:max_linhas]
        while desenho.textlength(linhas[-1] + "…", font=fonte) > larg and " " in linhas[-1]:
            linhas[-1] = linhas[-1].rsplit(" ", 1)[0]
        linhas[-1] += "…"
    return linhas


def parentesco(p: dict, raiz_nome: str, eh_raiz: bool) -> str:
    if eh_raiz:
        return "Ponto de partida da árvore"
    par = p.get("par", "")
    cap = par[:1].upper() + par[1:]
    if par.startswith("ancestral"):
        return f"{cap} de {raiz_nome}"
    g = p.get("g")
    if g is not None and g > 0:
        return f"{cap} de {raiz_nome}" + (f", {g} gerações acima" if g >= 2 else "")
    return cap


def cartao(pid: str, dados: dict) -> bytes:
    from PIL import Image, ImageDraw
    P, AH, raiz = dados["pessoas"], dados["ahnen"], dados["raiz"]
    p = P[pid]
    raiz_nome = P[raiz]["n"].split(" ")[0]
    img = Image.new("RGB", (L, A), FUNDO)
    d = ImageDraw.Draw(img)
    # moldura de catálogo: régua dupla em cima e embaixo
    d.rectangle([0, 0, L, 5], fill=TINTA)
    d.rectangle([0, A - 6, L, A], fill=TINTA)

    # o caminho até Davi, à direita: anos na vertical, uma coluna por linha
    linhas = []
    for n in sorted(p.get("a", [])):
        ids, k = [], n
        while k >= 1:
            ids.append(AH[str(k)])
            k >>= 1
        linhas.append(ids)
    x0, x1, y0, y1 = 420, 575, 44, A - 46
    if linhas and pid != raiz:
        nos = {}
        for c, ln in enumerate(linhas):
            for i in ln:
                nos.setdefault(i, []).append(c)
        anos = {i: _ano(P[i].get("nasc", "")) for i in nos}
        validos = [v for v in anos.values() if v]
        t0, t1 = (min(validos), max(validos)) if validos else (0, 1)
        ncol = len(linhas)
        larg = min(x1 - x0, 46 * (ncol - 1)) if ncol > 1 else 0
        meio = (x0 + x1) / 2

        def pos(i):
            t = anos[i] or t0
            x = meio + (sum(nos[i]) / len(nos[i]) - (ncol - 1) / 2) * (larg / max(1, ncol - 1))
            y = y0 + (t - t0) / max(1, t1 - t0) * (y1 - y0)
            return x, y
        for ln in linhas:
            pts = [pos(i) for i in ln]
            d.line(pts, fill=ACESO, width=3, joint="curve")
        for i in nos:
            x, y = pos(i)
            r = 7 if i in (pid, raiz) else 4
            d.ellipse([x - r, y - r, x + r, y + r], fill=TINTA if i == raiz else ACESO, outline=FUNDO, width=2)
        f = _fonte("texto", 15)
        xa, ya = pos(pid)
        xr, yr = pos(raiz)
        d.text((xa, ya - 12), str(anos[pid] or ""), font=f, fill=TINTA2, anchor="md")
        d.text((xr, yr + 12), raiz_nome, font=_fonte("titulo", 15), fill=TINTA, anchor="ma")
        larg_txt = 385
    else:
        larg_txt = L - 70

    # texto à esquerda
    x, y = 34, 34
    fn = _fonte("titulo", 34 if len(p["n"]) < 26 else 29)
    for ln in _quebra(d, p["n"], fn, larg_txt, 3):
        d.text((x, y), ln, font=fn, fill=TINTA)
        y += fn.size + 6
    y += 4
    f2 = _fonte("texto", 18)
    for ln in _quebra(d, parentesco(p, raiz_nome, pid == raiz), f2, larg_txt, 2):
        d.text((x, y), ln, font=f2, fill=TINTA2)
        y += 25
    datas = " a ".join(v for v in (p.get("nasc", ""), p.get("morte", "")) if v)
    lugar = p.get("lugar", "")
    for ln in _quebra(d, ", ".join(v for v in (datas, lugar) if v), f2, larg_txt, 2):
        d.text((x, y), ln, font=f2, fill=TINTA2)
        y += 25
    if "a" in p and pid != raiz:
        v = _chance(P, raiz)(pid)
        n = p["a"][0]
        palavra = "antepassada" if n > 1 and n % 2 == 1 else "antepassado"
        f3 = _fonte("titulo", 20)
        d.text((x, A - 70), f"Chance de ser {palavra} de {raiz_nome}: {_pct(v)}", font=f3, fill=ACESO)
    d.text((x, A - 38), "Árvore da família Gaborim Fernandes Pereira", font=_fonte("texto", 14), fill=TINTA2)

    # PNG com poucas cores: o cartão é chapado e fica leve
    buf = io.BytesIO()
    img.quantize(colors=32, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(buf, "PNG", compress_level=9)
    return buf.getvalue()


def gerar(dados: dict, pasta: Path) -> tuple[int, int, int]:
    """Grava os cartões; devolve (escritos, iguais, bytes no total)."""
    pasta.mkdir(parents=True, exist_ok=True)
    escritos = iguais = total = 0
    vivos = set()
    for pid in dados["pessoas"]:
        arq = pasta / f"{pid}.png"
        vivos.add(arq.name)
        novo = cartao(pid, dados)
        total += len(novo)
        if arq.exists() and arq.read_bytes() == novo:
            iguais += 1
            continue
        arq.write_bytes(novo)
        escritos += 1
    for velho in pasta.glob("*.png"):
        if velho.name not in vivos:
            velho.unlink()
    return escritos, iguais, total
