#!/usr/bin/env python3
"""Lê a árvore no vault e gera os dados do site.

Fonte da verdade: as fichas em Areas/Family-Tree-Davi/Pessoas/ e as notas
de texto da mesma pasta (história, chegada, dúvidas, fontes...).

Uso, da raiz do repositório:
    python ferramentas/gerar_dados.py                 # gera dados/arvore.js e p/*.html
    python ferramentas/gerar_dados.py --geocodificar  # também busca coordenadas dos lugares novos
    python ferramentas/gerar_dados.py --vault "C:/caminho/do/cofrinho"
    python ferramentas/gerar_dados.py --og            # refaz img/og.jpg mesmo sem mudança nos números

Sai:
    dados/arvore.js   os dados que o site lê (window.ARVORE = {...})
    dados/textos.js   os textos longos das páginas de texto, baixados sob demanda
    p/<id>.html       uma página curta por pessoa, para o link mandado no
                      WhatsApp mostrar nome e datas na prévia
    img/og.jpg        a imagem do link do site, refeita quando os números da
                      capa mudam (ferramentas/og.py; precisa do Edge ou do Chrome)
"""
from __future__ import annotations

import argparse
import html
import json
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
FERR = RAIZ / "ferramentas"
VAULT_PADRAO = RAIZ.parent.parent  # codigos/arvore-da-familia -> cofrinho
PASTA_ARVORE = Path("Areas") / "Family-Tree-Davi"

# --------------------------------------------------------------------------
# Privacidade: nada disto pode ir para o site.
# --------------------------------------------------------------------------
NUM = r"(?:n[º°o.]*\s*)?"  # "nº 123", "no. 123"
# Endereço: "Rua das Flores, 123", "Av. Paulista nº 1000" ou "Avenida Afonso
# Pena 1500". Sem vírgula e sem "nº", o número tem de vir logo depois do nome
# da rua, e o nome não pode passar por palavra de frase ("em", "quando",
# "desde"...): "morava na rua das Parreiras em 1911" é um ano, não um número.
_LOGRADOURO = r"\b(?:rua|avenida|av\.|alameda|travessa|praça|estrada|rodovia)\s+"
_FRASE = (r"em|no|na|nos|nas|onde|quando|que|desde|até|ate|entre|com|por|para|pelo|pela|ao|aos|à|às|"
          r"após|apos|ano|anos|era|foi|há|ha|depois|antes|cerca|volta|século|seculo|o|a|os|as|um|uma|"
          r"se|já|ja|e|ou|mas|nem|como|lá|la")
_PALAVRA = rf"(?!(?:{_FRASE})\b)[^\W\d_][\w'’-]*"
RX_ENDERECO = re.compile(
    rf"{_LOGRADOURO}[^,.;\n]{{2,60}},\s*{NUM}\d{{1,5}}\b"
    rf"|{_LOGRADOURO}[^,.;\n]{{2,60}}?\s+n(?:[º°]|o\.|\.)\s*\d{{1,5}}\b"
    rf"|{_LOGRADOURO}(?:(?:{_PALAVRA}|\d{{1,3}}º?)\s+){{0,7}}(?!d[aeo]s?\b){_PALAVRA}\s+\d{{1,5}}\b", re.I)
PROIBIDO = [
    ("CPF", re.compile(r"\b\d{3}\.\d{3}\.\d{3}-\d{2}\b|\bCPF\b\s*:?\s*" + NUM + r"\d[\d.\-/ ]*\d", re.I)),
    ("RG", re.compile(r"\bRG\b\s*" + NUM + r"[\d.\-xX]{5,}|\b\d{1,2}\.\d{3}\.\d{3}-[\dxX]\b", re.I)),
    ("CNH", re.compile(r"\b(CNH|carteira (nacional )?de (habilita[cç][aã]o|motorista))\b\s*:?\s*" + NUM + r"\d[\d .\-]{7,}", re.I)),
    ("título de eleitor", re.compile(r"\bt[ií]tulo (de )?eleitor(al)?\b\s*:?\s*" + NUM + r"\d[\d .\-]{7,}", re.I)),
    ("NIS/PIS", re.compile(r"\b(PIS|PASEP|NIS|NIT)\b(/\w+)?\s*:?\s*" + NUM + r"\d[\d .\-]{7,}|\b\d{3}\.\d{5}\.\d{2}-\d\b", re.I)),
    ("e-mail", re.compile(r"\b[\w.+-]+@[\w-]+\.[\w.]+\b")),
    ("telefone", re.compile(r"\(\d{2}\)\s?9?\d{4}[\s-]?\d{4}|\b9\d{4}-\d{4}\b|\+\d{2}\s?\(?\d{2}\)?\s?\d{4,5}[\s-]?\d{4}"
                             r"|\+\d{2,3}(?:[\s.-]?\d){8,12}\b")),
    ("CEP", re.compile(r"\b\d{5}-\d{3}\b")),
    ("endereço com número", RX_ENDERECO),
    ("passaporte", re.compile(r"\bpassaporte\b\s*(n[º°o.]*\s*)?[A-Z]{0,2}\d{5,}", re.I)),
]
AVISOS: list[str] = []

# Padrões que precisam de conferência além do regex (para não pegar ano nem
# número de assento): CPF sem pontuação, só se os dígitos verificadores
# baterem, e telefone sem parênteses ("67 3345-6789", "67 99999 9999").
RX_CPF_CRU = re.compile(r"(?<![\w/=.#-])\d{11}(?![\w/-])")
RX_FONE_CRU = re.compile(r"(?<![\w/=.#-])([1-9]\d)[\s.-]?((?:9\s?[6-9]\d{3})|[2-5]\d{3})[\s.-]?(\d{4})(?![\w/-])")


def cpf_valido(d: str) -> bool:
    if len(set(d)) == 1:
        return False
    for n in (9, 10):
        soma = sum(int(d[i]) * (n + 1 - i) for i in range(n))
        if (soma * 10 % 11) % 10 != int(d[n]):
            return False
    return True


def _parece_ano(v: str) -> bool:
    return v.isdigit() and 1500 <= int(v) <= 2099


def achados(texto: str) -> list[tuple[str, str]]:
    """Todos os dados proibidos de um texto: [(tipo, trecho)], o trecho mais longo primeiro."""
    out = [(nome, m.group(0)) for nome, rx in PROIBIDO for m in rx.finditer(texto)]
    out += [("CPF", m.group(0)) for m in RX_CPF_CRU.finditer(texto) if cpf_valido(m.group(0))]
    for m in RX_FONE_CRU.finditer(texto):
        b, c = m.group(2).replace(" ", ""), m.group(3)
        if _parece_ano(b) and _parece_ano(c):  # "12 1890-1895" é período, não telefone
            continue
        out.append(("telefone", m.group(0)))
    vistos, unicos = set(), []
    for nome, t in sorted(out, key=lambda x: -len(x[1])):
        if not any(t in v for v in vistos):
            vistos.add(t)
            unicos.append((nome, t))
    return unicos


def limpar_privado(texto: str, onde: str) -> str:
    if not texto:
        return texto
    for nome, trecho in achados(texto):
        AVISOS.append(f"{onde}: tirei {nome} -> {trecho!r}")
        texto = texto.replace(trecho, "[retirado]")
    return texto


# --------------------------------------------------------------------------
# Utilidades
# --------------------------------------------------------------------------
def sem_acento(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


def ler(p: Path) -> str:
    try:
        return p.read_text(encoding="utf-8-sig")
    except UnicodeDecodeError:
        # arquivo salvo em outra codificação (o Bloco de Notas antigo grava em ANSI)
        AVISOS.append(f"{p.name}: o arquivo não está em UTF-8; li como Windows-1252. Salve-o em UTF-8")
        return p.read_bytes().decode("cp1252", errors="replace")


def ler_nota(arq: Path) -> str:
    """Nota de texto da árvore; se faltar, avisa e devolve vazio em vez de parar."""
    if not arq.exists():
        AVISOS.append(f"faltou a nota {arq.name}; a parte do site que vem dela fica vazia")
        return ""
    return ler(arq)


def frontmatter(txt: str, onde: str = "") -> tuple[dict, str]:
    if not txt.startswith("---"):
        return {}, txt
    fim = txt.find("\n---", 3)
    if fim < 0:
        # sem o '---' de fechar: o bloco vai até a primeira linha em branco ou o primeiro título
        linhas = txt.split("\n")
        k = 1
        while k < len(linhas) and linhas[k].strip() and not linhas[k].startswith("#"):
            k += 1
        if onde:
            AVISOS.append(f"{onde}: o frontmatter não tem o '---' de fechar; li até a primeira linha em branco")
        bloco, corpo = "\n".join(linhas[1:k]), "\n".join(linhas[k:])
    else:
        bloco, corpo = txt[3:fim], txt[fim + 4:]
    dados = {}
    for linha in bloco.splitlines():
        m = re.match(r"^([A-Za-z_]+):\s*(.*)$", linha)
        if m:
            v = m.group(2).strip()
            if len(v) >= 2 and v[0] == v[-1] and v[0] in "\"'":
                v = v[1:-1]
            dados[m.group(1)] = v
    return dados, corpo.lstrip("\n")


def secoes(corpo: str) -> dict[str, str]:
    """Divide o corpo em {'_topo': ..., 'Família': ..., ...} pelos '## '."""
    partes = {"_topo": []}
    atual = "_topo"
    for linha in corpo.splitlines():
        m = re.match(r"^##\s+(.+?)\s*$", linha)
        if m and not linha.startswith("###"):
            atual = m.group(1)
            partes.setdefault(atual, [])  # seção repetida soma, em vez de apagar a primeira
            continue
        partes[atual].append(linha)
    return {k: "\n".join(v).strip() for k, v in partes.items()}


RX_ITEM = re.compile(r"^-\s+\*\*(.+?):\*\*\s*(.*)$")
RX_WIKI = re.compile(r"\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]")


def itens(bloco: str) -> list[tuple[str, str]]:
    out = []
    for linha in bloco.splitlines():
        m = RX_ITEM.match(linha.strip())
        if m:
            out.append((m.group(1), m.group(2).strip()))
    return out


def links(valor: str) -> list[tuple[str, str, str]]:
    """[(slug, nome, certeza-entre-parênteses)] de uma linha com wikilinks."""
    out = []
    for m in RX_WIKI.finditer(valor):
        resto = valor[m.end():]
        c = re.match(r"\s*\(([^)]*)\)", resto)
        out.append((m.group(1).strip(), (m.group(2) or m.group(1)).strip(), c.group(1) if c else ""))
    return out


def nivel(c: str) -> str:
    """Normaliza o grau de certeza: confirmado, familia, provavel, hipotese."""
    c = sem_acento((c or "").lower())
    if "hipotese" in c:
        return "hipotese"
    if "provav" in c:
        return "provavel"
    if "contado" in c or "memoria" in c:
        return "familia"
    if "familia" in c and "confirmado" in c:
        return "familia"
    if "confirmado" in c:
        return "confirmado"
    return ""


# --------------------------------------------------------------------------
# Markdown -> HTML (o pedaço que as notas usam)
# --------------------------------------------------------------------------
class MD:
    def __init__(self, pessoas: set[str], rotas: dict[str, str]):
        self.pessoas = pessoas
        self.rotas = rotas  # nota do vault -> rota do site

    def inline(self, t: str) -> str:
        guard = {}

        def guardar(s: str) -> str:
            k = f"\x00{len(guard)}\x00"
            guard[k] = s
            return k

        def wiki(m):
            alvo, rot = m.group(1).strip(), (m.group(2) or m.group(1)).strip()
            if alvo in self.pessoas:
                return guardar(f'<a href="#/pessoa/{html.escape(urllib.parse.quote(alvo))}">{html.escape(rot)}</a>')
            if alvo in self.rotas:
                return guardar(f'<a href="{self.rotas[alvo]}">{html.escape(rot)}</a>')
            return guardar(html.escape(rot))

        def link(m):
            rot, url = m.group(1), m.group(2)
            if not re.match(r"^https?://", url):
                return guardar(html.escape(rot))
            return guardar(f'<a href="{html.escape(url, quote=True)}" target="_blank" rel="noopener">{self.inline(rot)}</a>')

        t = RX_WIKI.sub(wiki, t)
        # o endereço pode ter um par de parênteses dentro: ".../NavigazioneGeneraleItaliana(NGI).html"
        t = re.sub(r"\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)", link, t)
        t = html.escape(t, quote=False)
        t = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)
        t = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<em>\1</em>", t)
        t = re.sub(r"(?<![\w])_(?!\s)(.+?)(?<!\s)_(?![\w])", r"<em>\1</em>", t)
        t = re.sub(r"`([^`]+)`", r"<code>\1</code>", t)
        for _ in range(3):
            for k, v in guard.items():
                t = t.replace(k, v)
        return t

    def bloco(self, md: str, nivel_h: int = 0) -> str:
        """Converte markdown em HTML. nivel_h desloca os títulos (## -> h{2+nivel_h})."""
        out, para, lista, tipo = [], [], [], None
        em_codigo = False

        def fecha_para():
            if para:
                out.append("<p>" + self.inline(" ".join(para)) + "</p>")
                para.clear()

        def fecha_lista():
            nonlocal tipo
            if lista:
                out.append(f"<{tipo}>" + "".join(f"<li>{self.inline(i)}</li>" for i in lista) + f"</{tipo}>")
                lista.clear()
            tipo = None

        for linha in md.splitlines():
            s = linha.strip()
            if s.startswith("```"):
                em_codigo = not em_codigo
                fecha_para(); fecha_lista()
                continue
            if em_codigo:
                continue
            if not s:
                fecha_para(); fecha_lista()
                continue
            m = re.match(r"^(#{1,6})\s+(.*)$", s)
            if m:
                fecha_para(); fecha_lista()
                n = min(6, len(m.group(1)) + nivel_h)
                ident = slug(m.group(2))
                out.append(f'<h{n} id="{ident}">{self.inline(m.group(2))}</h{n}>')
                continue
            m = re.match(r"^>\s*\[!(\w+)\]\s*(.*)$", s)
            if m:
                fecha_para(); fecha_lista()
                out.append(f'<p class="nota-{m.group(1).lower()}">{self.inline(m.group(2))}</p>')
                continue
            if s.startswith(">"):
                para.append(s.lstrip("> "))
                continue
            m = re.match(r"^[-*]\s+(.*)$", s)
            m2 = re.match(r"^\d+[.)]\s+(.*)$", s)
            if m or m2:
                fecha_para()
                novo = "ul" if m else "ol"
                if tipo and tipo != novo:
                    fecha_lista()
                tipo = novo
                lista.append((m or m2).group(1))
                continue
            if lista and linha.startswith(("  ", "\t")):
                lista[-1] += " " + s
                continue
            fecha_lista()
            para.append(s)
        fecha_para(); fecha_lista()
        return "\n".join(out)


def slug(t: str) -> str:
    t = sem_acento(RX_WIKI.sub(lambda m: m.group(2) or m.group(1), t)).lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")[:60]


# --------------------------------------------------------------------------
# Lugares
# --------------------------------------------------------------------------
UFS = {"AC": "Acre", "AL": "Alagoas", "AM": "Amazonas", "BA": "Bahia", "CE": "Ceará", "DF": "Distrito Federal",
       "ES": "Espírito Santo", "GO": "Goiás", "MA": "Maranhão", "MG": "Minas Gerais", "MS": "Mato Grosso do Sul",
       "MT": "Mato Grosso", "PA": "Pará", "PB": "Paraíba", "PE": "Pernambuco", "PI": "Piauí", "PR": "Paraná",
       "RJ": "Rio de Janeiro", "RN": "Rio Grande do Norte", "RO": "Rondônia", "RR": "Roraima",
       "RS": "Rio Grande do Sul", "SC": "Santa Catarina", "SE": "Sergipe", "SP": "São Paulo", "TO": "Tocantins"}
PAISES = ["Portugal", "Itália", "Espanha", "França", "Bélgica", "Holanda", "Países Baixos", "Alemanha",
          "Suíça", "Áustria", "Inglaterra", "Brasil", "Uruguai", "Argentina", "Marrocos", "Açores"]


def separa_lugar(txt: str) -> tuple[str, bool]:
    """'provavelmente X' -> ('X', True). Vazio quando o lugar é desconhecido."""
    t = (txt or "").strip().strip(",. ")
    if not t or "desconhecid" in t.lower():
        return "", False
    prov = False
    if t.lower().startswith("provavelmente "):
        t, prov = t[len("provavelmente "):], True
    return t, prov


REGIOES = {"Flandres": "Bélgica", "Bispado de São Paulo": "Brasil", "Sul de Minas Gerais": "Brasil"}


def pais_de(lugar: str) -> str:
    ult = lugar.split(",")[-1].strip()
    if ult in REGIOES:
        return REGIOES[ult]
    if ult in UFS or ult in UFS.values() or ult == "Brasil":
        return "Brasil"
    for p in PAISES:
        if ult == p or lugar.endswith(p):
            return "Portugal" if p == "Açores" else p
    return ult or "Sem país"


def consulta_geo(lugar: str) -> str:
    """Texto que vai para o geocodificador: primeira opção de 'A ou B, UF', UF por extenso."""
    partes = [p.strip() for p in lugar.split(",")]
    partes[0] = re.split(r"\s+ou\s+", partes[0])[0]
    if partes[-1] in UFS:
        partes[-1] = UFS[partes[-1]]
        partes.append("Brasil")
    return ", ".join(partes)


def geocodifica(cache: dict, lugares: set[str]) -> None:
    faltam = [l for l in sorted(lugares) if l not in cache]
    if not faltam:
        return
    print(f"Geocodificando {len(faltam)} lugares (1 por segundo)...")
    for i, l in enumerate(faltam, 1):
        q = consulta_geo(l)
        coord = None
        tentativas = [q]
        partes = q.split(", ")
        if len(partes) > 2:
            tentativas.append(", ".join(partes[1:]))  # sobe um nível se a aldeia não existir
        for t in tentativas:
            url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode(
                {"q": t, "format": "json", "limit": 1, "accept-language": "pt-BR"})
            req = urllib.request.Request(url, headers={"User-Agent": "arvore-da-familia-gerador/1.0"})
            try:
                with urllib.request.urlopen(req, timeout=20) as r:
                    res = json.load(r)
                if res:
                    coord = [round(float(res[0]["lat"]), 4), round(float(res[0]["lon"]), 4)]
                    if t != q:
                        coord.append("aproximado")
            except Exception as e:  # noqa: BLE001
                print("  erro em", t, e)
            time.sleep(1.1)
            if coord:
                break
        cache[l] = coord
        print(f"  [{i}/{len(faltam)}] {l} -> {coord}")


# --------------------------------------------------------------------------
# Leitura das fichas
# --------------------------------------------------------------------------
LADOS = {"1-Familia-proxima": "hoje", "2-Lado-do-pai": "pai", "3-Lado-da-mae": "mae"}


def nome_de_pasta(p: str, ramos_cfg: dict) -> str:
    if p in ramos_cfg:
        return ramos_cfg[p]["nome"]
    return p.replace("-", " ")


def ler_fichas(dir_pessoas: Path, ramos_cfg: dict) -> dict:
    pessoas = {}
    vistos = {}  # id em minúsculas -> caminho, para achar repetido (o Windows não distingue maiúscula)
    for arq in sorted(dir_pessoas.rglob("*.md")):
        rel = arq.relative_to(dir_pessoas).parts
        pid = arq.stem
        if pid.lower() in vistos:
            AVISOS.append(f"duas fichas com o mesmo nome de arquivo: {'/'.join(rel)} e {vistos[pid.lower()]}. "
                          "O id é o nome do arquivo; a segunda foi ignorada. Renomeie uma delas (com o ano no fim)")
            continue
        vistos[pid.lower()] = "/".join(rel)
        fm, corpo = frontmatter(ler(arq), "/".join(rel))
        sec = secoes(corpo)
        lado = LADOS.get(rel[0], "outro")
        ramo = rel[1] if len(rel) > 2 else (rel[0] if lado == "hoje" else "")
        if lado == "hoje":
            ramo = "1-Familia-proxima"
        p = {
            "id": pid,
            "nome": re.sub(r"\s*\((cerca de )?\d{3,4}\)$", "", fm.get("title", pid)),
            "titulo_ficha": fm.get("title", pid),
            "parentesco": fm.get("parentesco", ""),
            "geracao": int(fm["geracao"]) if fm.get("geracao", "").isdigit() else None,
            "nasc": fm.get("nascimento", ""),
            "morte": fm.get("morte", ""),
            "certeza_txt": fm.get("certeza", ""),
            "certeza": nivel(fm.get("certeza", "")),
            "lado": lado,
            "ramo": ramo,
            "pai": None, "mae": None, "pais": [],
            "conjuges": [], "filhos": [], "irmaos": [], "outros_filhos": [],
            "_sec": sec,
        }
        for rot, val in itens(sec.get("_topo", "")):
            r = sem_acento(rot.lower())
            if r == "nascimento":
                resto = val
                if p["nasc"] and resto.startswith(p["nasc"]):
                    resto = resto[len(p["nasc"]):]
                p["est"] = "estimativa" in resto[:30]
                resto = re.sub(r"^\s*\(estimativa\)|^\s*,\s*estimativa", "", resto).lstrip(", ")
                p["lugar"], p["lugar_prov"] = separa_lugar(resto)
            elif r == "morte":
                resto = val
                if p["morte"] and resto.startswith(p["morte"]):
                    resto = resto[len(p["morte"]):]
                p["lugar_morte"] = resto.lstrip(", ").strip()
            elif r == "outros lugares":
                p["outros_lugares"] = val
            elif r == "por que e lembrado":
                p["lembrado"] = val
            elif r == "certeza":
                p["certeza_txt"] = val or p["certeza_txt"]
        for rot, val in itens(sec.get("Família", "")):
            r = sem_acento(rot.lower())
            ls = links(val)
            if r == "pai" and ls:
                p["pai"] = {"id": ls[0][0], "c": nivel(ls[0][2]) or nivel(p["certeza_txt"]), "ct": ls[0][2]}
            elif r == "mae" and ls:
                p["mae"] = {"id": ls[0][0], "c": nivel(ls[0][2]) or nivel(p["certeza_txt"]), "ct": ls[0][2]}
            elif r == "pais":
                p["pais"] = [l[0] for l in ls]
            elif r in ("marido", "esposa", "casou com"):
                for l in ls:
                    p["conjuges"].append({"id": l[0], "rotulo": rot})
                if not ls and val and "não" not in val.lower():
                    p["conjuges"].append({"nome": limpar_privado(val, f"cônjuge de {pid}"), "rotulo": rot})
            elif r in ("filhos na arvore", "filhos"):
                p["filhos"] += [l[0] for l in ls]
            elif r == "irmaos":
                p["irmaos"] += [l[0] for l in ls]
            elif r == "outros filhos conhecidos":
                p["outros_filhos"] = [x.strip() for x in re.split(r",\s*(?![^()]*\))", val) if x.strip()]
        # elos da seção Certeza
        p["elos"] = {}
        for rot, val in itens(sec.get("Certeza", "")):
            m = RX_WIKI.search(rot)
            if rot.startswith("Elo com") and m:
                p["elos"][m.group(1)] = nivel(val)
            elif rot.startswith("Caminho"):
                p["caminho_md"] = limpar_privado(val, f"caminho de {pid}")
        # a peneira passa já na leitura: o lugar, por exemplo, vira também nome
        # de entrada em "lugares" e chave de ferramentas/lugares.json
        for k in ("nome", "titulo_ficha", "parentesco", "nasc", "morte", "certeza_txt", "lugar", "lugar_morte",
                  "outros_lugares", "lembrado"):
            if p.get(k):
                p[k] = limpar_privado(p[k], pid)
        p["outros_filhos"] = [limpar_privado(x, f"outros filhos de {pid}") for x in p["outros_filhos"]]
        pessoas[pid] = p
    return pessoas


def ler_vidas(arq: Path) -> tuple[dict, list]:
    """Títulos das histórias de 'A vida de cada um' e os grupos."""
    titulos, grupos = {}, []
    if not arq.exists():
        return titulos, grupos
    _, corpo = frontmatter(ler(arq))
    titulo = None
    for linha in corpo.splitlines():
        if linha.startswith("## "):
            grupos.append({"nome": linha[3:].strip(), "pessoas": []})
        elif linha.startswith("### "):
            titulo = linha[4:].strip()
        elif titulo and linha.startswith("[["):
            m = RX_WIKI.match(linha)
            if m:
                titulos[m.group(1)] = titulo
                if grupos:
                    grupos[-1]["pessoas"].append(m.group(1))
            titulo = None
    return titulos, grupos


# --------------------------------------------------------------------------
# Montagem
# --------------------------------------------------------------------------
def montar(vault: Path, geocodificar: bool) -> dict:
    base = vault / PASTA_ARVORE
    if not base.exists():
        sys.exit(f"Não achei a pasta da árvore em {base}. Use --vault.")
    ramos_cfg = json.loads(ler(FERR / "ramos.json"))
    pessoas = ler_fichas(base / "Pessoas", ramos_cfg)
    if not pessoas:
        sys.exit(f"Nenhuma ficha em {base / 'Pessoas'}. Confira o --vault.")
    ids = set(pessoas)

    rotas = {
        "Historia-da-Familia": "#/historia", "Chegada-da-Familia-ao-Brasil": "#/historia/chegada",
        "Vida-de-Cada-Um": "#/historia/vidas", "Pessoas-Conhecidas-da-Familia": "#/historia/nomes",
        "Duvidas-da-Arvore": "#/falta", "Fontes-da-Arvore": "#/fontes", "Arvore-Genealogica": "#/arvore",
    }
    md = MD(ids, rotas)

    # quem é a raiz (Davi)
    zeros = [k for k, v in pessoas.items() if v["geracao"] == 0]
    raiz = zeros[0] if zeros else next(iter(pessoas))
    if len(zeros) != 1:
        AVISOS.append(f"{'nenhuma ficha' if not zeros else str(len(zeros)) + ' fichas'} com 'geracao: 0'; "
                      f"a árvore parte de {raiz}")

    # pais vindos de "Pais:" (parentes de hoje)
    for p in pessoas.values():
        for pid in p["pais"]:
            if pid not in ids:
                continue
            ja = {x["id"] for x in (p["pai"], p["mae"]) if x}
            if pid in ja:
                continue
            alvo = "pai" if not p["pai"] and _parece_homem(pessoas[pid]) else ("mae" if not p["mae"] else "pai")
            if p[alvo] is None:
                p[alvo] = {"id": pid, "c": nivel(p["certeza_txt"]) or "familia", "ct": ""}

    # descarta elos para fichas que não existem
    for p in pessoas.values():
        for k in ("pai", "mae"):
            if p[k] and p[k]["id"] not in ids:
                AVISOS.append(f"{p['id']}: {k} aponta para ficha que não existe ({p[k]['id']})")
                p[k] = None
    quebra_ciclos(pessoas, raiz)

    # filhos e cônjuges nos dois sentidos
    for p in pessoas.values():
        for k in ("pai", "mae"):
            if p[k]:
                pai = pessoas[p[k]["id"]]
                if p["id"] not in pai["filhos"]:
                    pai["filhos"].append(p["id"])
        for c in p["conjuges"]:
            cid = c.get("id")
            if cid in ids and not any(x.get("id") == p["id"] for x in pessoas[cid]["conjuges"]):
                pessoas[cid]["conjuges"].append({"id": p["id"], "rotulo": "Casou com"})
    for p in pessoas.values():
        p["filhos"] = [f for f in dict.fromkeys(p["filhos"]) if f in ids]
        for f in p["filhos"]:
            q = pessoas[f]
            if p["id"] not in {x["id"] for x in (q["pai"], q["mae"]) if x}:
                AVISOS.append(f"{p['id']} lista {f} entre os filhos, mas a ficha de {f} não tem {p['id']} "
                              "como Pai ou Mãe; o elo de pai e mãe só vale quando está na ficha do filho")
        p["conjuges"] = [c for c in p["conjuges"] if c.get("id", "x") in ids or "nome" in c]
        # pai e mãe do mesmo filho viram cônjuges, se a ficha não disse
    for p in pessoas.values():
        if p["pai"] and p["mae"]:
            a, b = pessoas[p["pai"]["id"]], pessoas[p["mae"]["id"]]
            if not any(c.get("id") == b["id"] for c in a["conjuges"]):
                a["conjuges"].append({"id": b["id"], "rotulo": "Casou com"})
            if not any(c.get("id") == a["id"] for c in b["conjuges"]):
                b["conjuges"].append({"id": a["id"], "rotulo": "Casou com"})

    # irmãos: mesmos pais + os escritos na ficha
    for p in pessoas.values():
        s = set(p["irmaos"])
        for k in ("pai", "mae"):
            if p[k]:
                s |= set(pessoas[p[k]["id"]]["filhos"])
        s.discard(p["id"])
        p["irmaos"] = sorted((x for x in s if x in ids), key=lambda x: (_ano(pessoas[x]["nasc"]) or 9999, x))

    # numeração de antepassados (1 = raiz, 2n pai, 2n+1 mãe)
    ahnen = {}
    fila = [(1, raiz)]
    while fila:
        n, pid = fila.pop(0)
        ahnen[n] = pid
        p = pessoas[pid]
        if p["pai"]:
            fila.append((2 * n, p["pai"]["id"]))
        if p["mae"]:
            fila.append((2 * n + 1, p["mae"]["id"]))
    numeros = {}
    for n, pid in ahnen.items():
        numeros.setdefault(pid, []).append(n)

    titulos, grupos_vidas = ler_vidas(base / "Vida-de-Cada-Um.md")

    # fontes: lista única, cada pessoa aponta para índices
    fontes, idx_fonte = [], {}
    for p in pessoas.values():
        p["f"] = []
        for linha in p["_sec"].get("Fontes", "").splitlines():
            s = linha.strip()
            if not s.startswith("- "):
                continue
            s = limpar_privado(s[2:], f"fonte de {p['id']}")
            if s not in idx_fonte:
                idx_fonte[s] = len(fontes)
                fontes.append(md.inline(s))
            p["f"].append(idx_fonte[s])

    # lugares
    cache_geo_arq = FERR / "lugares.json"
    cache_geo = json.loads(ler(cache_geo_arq)) if cache_geo_arq.exists() else {}
    usados = {p.get("lugar") for p in pessoas.values() if p.get("lugar")}
    if geocodificar:
        geocodifica(cache_geo, usados)
        cache_geo_arq.write_text(json.dumps(dict(sorted(cache_geo.items())), ensure_ascii=False, indent=1),
                                 encoding="utf-8")

    lugares = {}
    for p in pessoas.values():
        l = p.get("lugar")
        if not l:
            continue
        g = lugares.setdefault(l, {"nome": l, "pais": pais_de(l), "geo": cache_geo.get(l), "pessoas": []})
        g["pessoas"].append(p["id"])

    # ramos
    ramos = []
    for pasta, cfg in ramos_cfg.items():
        membros = [p["id"] for p in pessoas.values() if p["ramo"] == pasta]
        if not membros:
            continue
        ramos.append({"id": slug(cfg["nome"]), "pasta": pasta, "nome": cfg["nome"], "lado": cfg.get("lado", ""),
                      "texto": cfg.get("texto", ""), "historia": cfg.get("historia", ""), "pessoas": membros})
    conhecidas = {r["pasta"] for r in ramos}
    for pasta in sorted({p["ramo"] for p in pessoas.values()} - conhecidas):
        membros = [p["id"] for p in pessoas.values() if p["ramo"] == pasta]
        lado = next((pessoas[m]["lado"] for m in membros), "")
        ramos.append({"id": slug(pasta), "pasta": pasta, "nome": nome_de_pasta(pasta, ramos_cfg), "lado": lado,
                      "texto": "", "historia": "", "pessoas": membros})
        AVISOS.append(f"ramo novo sem nome em ferramentas/ramos.json: {pasta}")

    # textos longos das notas
    def pagina(nome: str, nivel_h: int = 0) -> dict:
        txt = ler_nota(base / f"{nome}.md")
        if not txt:
            return {}
        fm, corpo = frontmatter(txt, f"{nome}.md")
        corpo = re.sub(r"^#\s+.*\n", "", corpo, count=1)
        corpo = limpar_privado(corpo, nome)
        return {"titulo": limpar_privado(fm.get("title", nome), nome), "html": md.bloco(corpo, nivel_h)}

    paginas = {
        "historia": pagina("Historia-da-Familia"),
        "chegada": pagina("Chegada-da-Familia-ao-Brasil"),
        "vidas": pagina("Vida-de-Cada-Um"),
        "nomes": pagina("Pessoas-Conhecidas-da-Familia"),
        "falta": pagina("Duvidas-da-Arvore"),
        "fontes": pagina("Fontes-da-Arvore"),
    }
    # história de cada ramo: a seção de mesmo nome em Historia-da-Familia
    _, hist = frontmatter(ler(base / "Historia-da-Familia.md")) if (base / "Historia-da-Familia.md").exists() else ({}, "")
    hsec = secoes(hist)
    for r in ramos:
        alvo = r.get("historia") or r["nome"]
        if alvo in hsec:
            r["historia_html"] = md.bloco(limpar_privado(hsec[alvo], f"história de {r['nome']}"))

    # chegadas (para a linha do tempo da página inicial)
    chegadas = []
    _, cheg = frontmatter(ler(base / "Chegada-da-Familia-ao-Brasil.md")) if (base / "Chegada-da-Familia-ao-Brasil.md").exists() else ({}, "")
    for nome_s, txt in secoes(cheg).items():
        m = re.match(r"^(.*?),\s*(em|entre|até)\s+(.*)$", nome_s)
        if not m:
            continue
        anos = [int(a) for a in re.findall(r"\d{4}", m.group(3))]
        quem = []
        for rot, val in itens(txt):
            if rot.startswith("Quem veio"):
                quem = [l[0] for l in links(val) if l[0] in ids]
        chegadas.append({"familias": limpar_privado(m.group(1), "chegada"),
                         "quando": limpar_privado(f"{m.group(2)} {m.group(3)}", "chegada"), "anos": anos,
                         "pessoas": quem, "ancora": slug(nome_s)})
    for gv in grupos_vidas:
        gv["nome"] = limpar_privado(gv["nome"], "Vida-de-Cada-Um")
    for r in ramos:
        for k in ("nome", "texto"):
            r[k] = limpar_privado(r[k], f"ramo {r['pasta']} (ferramentas/ramos.json)")

    # ids antigos que mudaram (ferramentas/apelidos.json): o link velho continua abrindo
    apelidos = {}
    arq_ap = FERR / "apelidos.json"
    if arq_ap.exists():
        brutos = {v: n for v, n in json.loads(ler(arq_ap)).items() if not v.startswith("_")}
        for velho, novo in brutos.items():
            # ficha renomeada duas vezes (A -> B e depois B -> C): A vai direto para C
            passou = {velho}
            while novo not in ids and novo in brutos and novo not in passou:
                passou.add(novo)
                novo = brutos[novo]
            if not re.fullmatch(r"[\w-][\w.-]*", velho):
                # o id antigo vira nome de arquivo em p/: "../index" escreveria fora da pasta
                AVISOS.append(f"apelidos.json: {velho!r} não serve de id (só letras, números, hífen e ponto); ignorado")
            elif novo not in ids:
                AVISOS.append(f"apelidos.json: {velho} aponta para {brutos[velho]}, que não existe")
            elif velho in ids:
                AVISOS.append(f"apelidos.json: {velho} voltou a existir como ficha; o apelido foi ignorado")
            else:
                apelidos[velho] = novo

    # fotos: quem teve a ficha renomeada segue pelo apelido; id que não existe avisa
    fotos_arq = RAIZ / "fotos" / "fotos.json"
    fotos = []
    for f in (json.loads(ler(fotos_arq)) if fotos_arq.exists() else []):
        quem = [apelidos.get(pid, pid) for pid in f.get("pessoas", [])]
        fora = [pid for pid in quem if pid not in ids]
        if fora:
            AVISOS.append(f"fotos.json: a foto {f.get('arquivo', '?')} cita {', '.join(fora)}, que não existe "
                          "(ficha renomeada? ponha em ferramentas/apelidos.json); a foto ficou fora do site")
            continue
        f["pessoas"] = quem
        if f.get("retrato"):
            f["retrato"] = apelidos.get(f["retrato"], f["retrato"])
        fotos.append(f)
    for f in fotos:
        for k in ("legenda", "credito", "ano"):
            if isinstance(f.get(k), str) and f[k]:
                f[k] = limpar_privado(str(f[k]), f"foto {f.get('arquivo', '?')} ({k})")

    # saída por pessoa
    saida = {}
    for p in pessoas.values():
        sec = p["_sec"]
        o = {"n": p["nome"], "t": p["titulo_ficha"]}
        for k_out, k_in in (("nasc", "nasc"), ("morte", "morte"), ("lugar", "lugar"), ("lm", "lugar_morte"),
                            ("ol", "outros_lugares"), ("par", "parentesco"), ("lem", "lembrado")):
            if p.get(k_in):
                o[k_out] = p[k_in]  # já passou pela peneira em ler_fichas
        if p.get("lugar_prov"):
            o["lp"] = 1
        if p.get("est"):
            o["est"] = 1
        if p["geracao"] is not None:
            o["g"] = p["geracao"]
        o["c"] = p["certeza"] or "hipotese"
        if p["certeza_txt"] and nivel(p["certeza_txt"]) in ("familia",):
            o["ct"] = p["certeza_txt"]
        for k in ("pai", "mae"):
            if p[k]:
                o[k] = p[k]["id"]
                o[k + "C"] = p[k]["c"] or "hipotese"
        if p["conjuges"]:
            o["cj"] = [[c.get("id", ""), c.get("nome", ""), c["rotulo"]] for c in p["conjuges"]]
        if p["filhos"]:
            o["fi"] = p["filhos"]
        if p["irmaos"]:
            o["ir"] = p["irmaos"]
        if p["outros_filhos"]:
            o["of"] = p["outros_filhos"]
        if sec.get("O que se sabe"):
            o["sabe"] = md.bloco(limpar_privado(sec["O que se sabe"], p["id"]))
        if sec.get("Como era a época"):
            o["epoca"] = md.bloco(limpar_privado(sec["Como era a época"], p["id"]))
        if p.get("caminho_md"):
            o["cam"] = md.inline(p["caminho_md"])
        if p["id"] in titulos:
            o["tt"] = limpar_privado(titulos[p["id"]], f"título da história de {p['id']}")
        if p["id"] in numeros:
            o["a"] = sorted(numeros[p["id"]])
        o["r"] = slug(ramos_cfg.get(p["ramo"], {}).get("nome", p["ramo"])) if p["ramo"] else ""
        o["l"] = p["lado"]
        o["f"] = p["f"]
        saida[p["id"]] = o

    # estatística dos elos filho -> pai/mãe
    contagem = {"confirmado": 0, "provavel": 0, "hipotese": 0, "familia": 0}
    for p in pessoas.values():
        for k in ("pai", "mae"):
            if p[k] and p["id"] in numeros:
                contagem[p[k]["c"] or "hipotese"] += 1
    anos = [_ano(p["nasc"]) for p in pessoas.values() if p["id"] in numeros and _ano(p["nasc"])]
    stats = {
        "antepassados": len(numeros) - 1,
        "parentes": sum(1 for p in pessoas.values() if p["id"] not in numeros),
        "geracoes": max(p["geracao"] or 0 for p in pessoas.values()),
        "elos": contagem,
        "mais_antigo": min(anos) if anos else None,
        "paises": sorted({g["pais"] for g in lugares.values()}),
    }

    return {
        "gerado": date.today().isoformat(),
        "raiz": raiz,
        "stats": stats,
        "pessoas": saida,
        "ahnen": {str(k): v for k, v in sorted(ahnen.items())},
        "ramos": ramos,
        "fontes": fontes,
        "lugares": sorted(lugares.values(), key=lambda g: (g["pais"], g["nome"])),
        "chegadas": chegadas,
        "vidas": grupos_vidas,
        "paginas": paginas,
        "fotos": fotos,
        "apelidos": apelidos,
    }


def quebra_ciclos(pessoas: dict, raiz: str) -> None:
    """Descarta o elo de pai ou mãe que faria alguém ser antepassado de si
    mesmo (erro de ficha: A é pai de B e B é pai de A). Sem isso a numeração
    de antepassados nunca termina e o gerador trava. A busca começa por Davi,
    então o elo descartado é o de cima, o que volta para baixo."""
    estado = {}  # 1 = no caminho atual, 2 = já visto por inteiro
    for inicio in [raiz] + sorted(pessoas):
        if inicio in estado:
            continue
        estado[inicio] = 1
        pilha = [(inicio, iter(("pai", "mae")))]
        while pilha:
            pid, ks = pilha[-1]
            k = next(ks, None)
            if k is None:
                estado[pid] = 2
                pilha.pop()
                continue
            elo = pessoas[pid][k]
            if not elo:
                continue
            alvo = elo["id"]
            if estado.get(alvo) == 1:
                AVISOS.append(f"{pid}: {k} ({alvo}) fecha um ciclo (a pessoa seria antepassada de si mesma); "
                              "o elo foi ignorado. Confira as duas fichas")
                pessoas[pid][k] = None
            elif alvo not in estado:
                estado[alvo] = 1
                pilha.append((alvo, iter(("pai", "mae"))))


def _ano(s: str):
    m = re.search(r"\d{4}", s or "")
    return int(m.group(0)) if m else None


def _parece_homem(p: dict) -> bool:
    par = sem_acento(p.get("parentesco", "").lower())
    return bool(re.match(r"^(pai|irmao|tio|avo\b|filho|primo|marido)", par)) or any(
        c["rotulo"] == "Esposa" for c in p["conjuges"])


# --------------------------------------------------------------------------
# Páginas curtas por pessoa (prévia no WhatsApp)
# --------------------------------------------------------------------------
def anos_txt(o: dict) -> str:
    a, b = o.get("nasc", ""), o.get("morte", "")
    if a and b:
        return f"{a} a {b}"
    return a or (f"morte {b}" if b else "")


def paginas_pessoa(dados: dict, site_url: str) -> int:
    """Grava p/<id>.html de cada pessoa e de cada apelido e apaga as que sobraram."""
    pasta = RAIZ / "p"
    pasta.mkdir(exist_ok=True)
    antes = {a.stem for a in pasta.glob("*.html")}
    textos = textos_paginas_pessoa(dados, site_url)
    for x in sorted(antes - set(textos)):
        AVISOS.append(f"o link p/{x}.html deixou de existir (ficha renomeada ou apagada?). Se foi renomeada, ponha em ferramentas/apelidos.json")
    sobram = antes - set(textos)
    minusc = {k.lower() for k in textos}
    # nome que só mudou de maiúscula sai antes: no Windows o arquivo novo herdaria o nome velho
    for x in sobram:
        if x.lower() in minusc:
            (pasta / f"{x}.html").unlink()
    # o resto é gravado antes de apagar: se algo parar no meio, p/ não fica vazia
    for pid, conteudo in textos.items():
        (pasta / f"{pid}.html").write_text(conteudo, encoding="utf-8")
    for x in sobram:
        if x.lower() not in minusc:
            (pasta / f"{x}.html").unlink()
    return len(textos)


def textos_paginas_pessoa(dados: dict, site_url: str) -> dict[str, str]:
    """{id: html} das páginas curtas, sem gravar nada."""
    retratos = {}
    for f in dados["fotos"]:
        for pid in f.get("pessoas", []):
            if f.get("retrato") == pid or pid not in retratos:
                retratos[pid] = f
    paginas = list(dados["pessoas"].items()) + [(v, dados["pessoas"][n]) for v, n in dados.get("apelidos", {}).items()]
    destino = {v: n for v, n in dados.get("apelidos", {}).items()}
    textos = {}
    for pid, o in paginas:
        desc = ", ".join(x for x in (anos_txt(o), o.get("lugar", "")) if x)
        if o.get("par"):
            desc = (o["par"][0].upper() + o["par"][1:] + ". " + desc).strip(". ")
        img = f"{site_url}img/og.jpg"
        alvo_id = destino.get(pid, pid)
        if (RAIZ / "img" / "p" / f"{alvo_id}.png").exists():
            img = f"{site_url}img/p/{urllib.parse.quote(alvo_id)}.png"
        if pid in retratos:
            img = f"{site_url}fotos/{urllib.parse.quote(retratos[pid]['arquivo'])}-retrato.jpg"
        img = html.escape(img)
        url_p = html.escape(f"{site_url}p/{urllib.parse.quote(pid)}.html")
        t = html.escape(o["n"])
        d = html.escape(desc)
        alvo_url = f"../#/pessoa/{urllib.parse.quote(destino.get(pid, pid))}"
        alvo = html.escape(alvo_url)
        textos[pid] = f"""<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="robots" content="noindex, nofollow">
<title>{t}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta property="og:type" content="profile">
<meta property="og:title" content="{t}">
<meta property="og:description" content="{d}">
<meta property="og:image" content="{img}">
<meta property="og:url" content="{url_p}">
<meta http-equiv="refresh" content="0; url={alvo}">
<link rel="canonical" href="{alvo}">
<script>location.replace({json.dumps(alvo_url)})</script>
</head><body><p><a href="{alvo}">{t}</a></p></body></html>
"""
    return textos


def versao_arquivos(versao_dados: str) -> None:
    """Põe no ?v= de cada <script> e <link> o resumo do próprio arquivo, no
    index.html e nas prévias. Assim o celular de quem já abriu o site baixa o
    JS e o CSS novos sem ninguém lembrar de subir o número à mão."""
    import hashlib
    paginas = [RAIZ / "index.html", *sorted((RAIZ / "previa").glob("*/index.html"))]
    for pag in paginas:
        h = pag.read_text(encoding="utf-8")

        def troca(m):
            attr, cam = m.group(1), m.group(2)
            arq = (pag.parent / cam).resolve()
            if cam.endswith("dados/arvore.js"):
                return f'{attr}="{cam}?v={versao_dados}"'
            if not arq.is_file():
                return m.group(0)
            # resumo com fim de linha LF, o que o git guarda: no Windows o arquivo
            # está com CRLF, no Linux com LF, e o ?v= mudaria só por isso
            v = hashlib.sha1(arq.read_bytes().replace(b"\r\n", b"\n")).hexdigest()[:8]
            return f'{attr}="{cam}?v={v}"'
        h2 = re.sub(r'(src|href)="((?:\.\./)*(?:js|css|dados)/[\w.-]+\.(?:js|css)|estilo\.css)(?:\?v=[^"]*)?"', troca, h)
        if h2 != h:
            pag.write_text(h2, encoding="utf-8")


def separar_textos(dados: dict) -> tuple[dict, str]:
    """Tira do núcleo (dados/arvore.js) os textos longos das páginas de texto
    (História, chegada, a vida de cada um, nomes, Fontes, O que falta), que
    vão para dados/textos.js e só são baixados quando uma dessas páginas
    abre. No núcleo ficam o título de cada página (para as abas), a lista
    curta da capa ("o que uma pessoa da família resolve") e o ?v= dos textos.
    Devolve o núcleo e o JSON dos textos."""
    import hashlib
    longos = dados.get("paginas", {})
    txt = json.dumps(longos, ensure_ascii=False, separators=(",", ":"))
    nucleo = dict(dados)
    nucleo["paginas"] = {k: ({"titulo": v["titulo"]} if v.get("titulo") else {}) for k, v in longos.items()}
    m = re.search(r'<h2 id="o-que-uma-pessoa-da-familia-resolve">[\s\S]*?(<ol>[\s\S]*?</ol>)',
                  (longos.get("falta") or {}).get("html", ""))
    nucleo["resolve_html"] = m.group(1) if m else ""
    nucleo["textos_v"] = hashlib.sha1(txt.encode("utf-8")).hexdigest()[:8]
    return nucleo, txt


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--vault", type=Path, default=VAULT_PADRAO, help="pasta do cofrinho (o vault)")
    ap.add_argument("--geocodificar", action="store_true", help="busca no OpenStreetMap as coordenadas que faltam")
    ap.add_argument("--cartoes", action="store_true", help="desenha a imagem de prévia de cada pessoa (img/p/<id>.png, precisa do Pillow)")
    ap.add_argument("--og", action="store_true", help="refaz img/og.jpg (e o das prévias) mesmo sem mudança nos números")
    ap.add_argument("--sem-og", action="store_true", help="não mexe em img/og.jpg")
    a = ap.parse_args()

    cfg = json.loads(ler(FERR / "config.json"))
    dados = montar(a.vault.resolve(), a.geocodificar)
    nucleo, txt_textos = separar_textos(dados)
    txt = json.dumps(nucleo, ensure_ascii=False, separators=(",", ":"))
    arvore_js = ("// Gerado por ferramentas/gerar_dados.py a partir do vault. Não editar à mão.\n"
                 f"window.ARVORE={txt};\n")
    textos_js = ("// Gerado por ferramentas/gerar_dados.py. Textos longos, baixados só nas páginas de texto.\n"
                 f"window.ARVORE_TEXTOS={txt_textos};\n")
    site_url = cfg["site_url"].rstrip("/") + "/"
    # a capa também precisa do endereço completo da imagem de prévia
    idx = RAIZ / "index.html"
    h = idx.read_text(encoding="utf-8")
    h2 = re.sub(r'(<meta property="og:image" content=")[^"]*(")', rf"\g<1>{site_url}img/og.jpg\g<2>", h)
    h2 = re.sub(r'(<meta property="og:url" content=")[^"]*(")', rf"\g<1>{site_url}\g<2>", h2)
    # versão dos dados no endereço do script, para o celular não ficar com a cópia velha
    import hashlib
    versao = hashlib.sha1(txt.encode("utf-8")).hexdigest()[:8]
    h2 = re.sub(r'src="dados/arvore\.js(\?v=[^"]*)?"', f'src="dados/arvore.js?v={versao}"', h2)

    # última peneira, ANTES de gravar: com dado proibido, nada é escrito e o
    # disco fica como estava (antes, o arquivo com o dado já estava gravado
    # quando o gerador parava, pronto para entrar no próximo commit). Pega
    # também campo novo que um dia entre no gerador sem passar por
    # limpar_privado. Os JSON de fotos/ e ferramentas/ entram porque o Pages
    # publica o repositório inteiro: uma legenda com telefone em fotos.json
    # ficaria aberta no link direto do arquivo, mesmo limpa no arvore.js.
    textos = {"dados/arvore.js": arvore_js, "dados/textos.js": textos_js, "index.html": h2}
    textos.update({f"p/{pid}.html": c for pid, c in textos_paginas_pessoa(dados, site_url).items()})
    for arq in [*sorted((RAIZ / "fotos").glob("*.json")), *sorted(FERR.glob("*.json"))]:
        nome_arq = arq.relative_to(RAIZ).as_posix() if arq.is_relative_to(RAIZ) else f"{arq.parent.name}/{arq.name}"
        textos[nome_arq] = arq.read_text(encoding="utf-8")
    vazou = []
    for nome_arq, conteudo in textos.items():
        for linha_n, linha in enumerate(conteudo.splitlines(), 1):
            for nome, trecho in achados(linha):
                vazou.append(f"{nome_arq}:{linha_n}: {nome} -> {trecho!r}")
    if vazou:
        for av in AVISOS:
            print("AVISO:", av)
        for v in vazou[:40]:
            print("DADO PROIBIDO:", v)
        sys.exit(f"Parei: {len(vazou)} dado(s) proibido(s) no que ia ser gravado. Nada foi escrito. "
                 "Corrija a ficha ou a peneira e rode de novo.")

    (RAIZ / "dados").mkdir(exist_ok=True)
    (RAIZ / "dados" / "arvore.js").write_text(arvore_js, encoding="utf-8")
    (RAIZ / "dados" / "textos.js").write_text(textos_js, encoding="utf-8")
    if a.cartoes:
        sys.path.insert(0, str(FERR))
        import cartoes
        esc_, igu, tot = cartoes.gerar(dados, RAIZ / "img" / "p")
        print(f"Cartões de prévia: {esc_} novos ou mudados, {igu} iguais, {tot / 1024 / 1024:.1f} MB no total em img/p/.")
    n = paginas_pessoa(dados, site_url)
    if h2 != h:
        idx.write_text(h2, encoding="utf-8")
    versao_arquivos(versao)

    # a imagem do link (img/og.jpg) acompanha os números da capa: só é
    # refeita quando eles ou a direção visual mudam (ferramentas/og.py)
    og_msgs = []
    if not a.sem_og:
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import og
        og_msgs = og.atualizar(RAIZ, dados["stats"], forcar=a.og)

    s = dados["stats"]
    sem_geo = sorted(g["nome"] for g in dados["lugares"] if not g["geo"])
    print(f"Pronto: {len(dados['pessoas'])} pessoas ({s['antepassados']} antepassados, {s['parentes']} parentes), "
          f"{len(dados['fontes'])} fontes, {len(dados['lugares'])} lugares, {len(dados['fotos'])} fotos, "
          f"{n} páginas em p/.")
    print(f"Elos: {s['elos']}")
    if sem_geo:
        print(f"{len(sem_geo)} lugares fora do mapa: {', '.join(sem_geo)}. Lugar novo: rode com --geocodificar. "
              "Para corrigir um ponto, edite ferramentas/lugares.json ([lat, lon] ou null).")
    for m in og_msgs:
        print(m)
    for av in AVISOS:
        print("AVISO:", av)


if __name__ == "__main__":
    main()
