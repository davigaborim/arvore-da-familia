"""Testes de ferramentas/og.py (a imagem do link, img/og.jpg).

Da raiz do repositório:
    python -m unittest discover -s ferramentas/testes -v

A chave, o comentário do JPG e a decisão de refazer não precisam de
navegador. O teste que fotografa a capa de verdade só roda se houver Edge ou
Chrome e o Pillow, e leva uns dez segundos.
"""
from __future__ import annotations

import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "ferramentas"))
import og  # noqa: E402

try:
    from PIL import Image
except ImportError:  # pragma: no cover
    Image = None

STATS = {"antepassados": 525, "parentes": 19, "geracoes": 20,
         "elos": {"confirmado": 182, "provavel": 158, "hipotese": 195, "familia": 0}}


class Chave(unittest.TestCase):
    def test_chave_muda_com_numero_e_direcao(self):
        c = og.chave("b", STATS)
        self.assertEqual(c, "og1|b|525|19|20|182|158|195")
        outro = {**STATS, "elos": {**STATS["elos"], "provavel": 159}}
        self.assertNotEqual(og.chave("b", outro), c)
        self.assertNotEqual(og.chave("c", STATS), c)

    def test_direcao_da_pagina(self):
        self.assertEqual(og.direcao_de('<html lang="pt-BR" data-direcao="c">'), "c")
        self.assertEqual(og.direcao_de('<html lang="pt-BR">'), "base")


@unittest.skipIf(Image is None, "sem o Pillow")
class Atualizar(unittest.TestCase):
    def setUp(self):
        self.raiz = Path(tempfile.mkdtemp(prefix="og-"))
        self.addCleanup(shutil.rmtree, self.raiz, ignore_errors=True)
        (self.raiz / "js").mkdir()
        (self.raiz / "js" / "paginas.js").write_text("// site", encoding="utf-8")
        (self.raiz / "img").mkdir()
        (self.raiz / "index.html").write_text('<html lang="pt-BR" data-direcao="a"><head></head></html>', encoding="utf-8")

    def jpg(self, caminho: Path, comentario: str):
        caminho.parent.mkdir(parents=True, exist_ok=True)
        Image.new("RGB", (12, 6), "white").save(caminho, "JPEG", comment=comentario.encode("utf-8"))

    def test_comentario_ida_e_volta(self):
        self.jpg(self.raiz / "img" / "og.jpg", "og1|a|1|2|3|4|5|6")
        self.assertEqual(og.chave_atual(self.raiz / "img" / "og.jpg"), "og1|a|1|2|3|4|5|6")
        self.assertIsNone(og.chave_atual(self.raiz / "img" / "nao-existe.jpg"))

    def test_em_dia_nao_chama_navegador(self):
        self.jpg(self.raiz / "img" / "og.jpg", og.chave("a", STATS))
        with mock.patch.object(og, "fotografar") as foto, mock.patch.object(og, "achar_navegador") as nav:
            self.assertEqual(og.atualizar(self.raiz, STATS), [])
        foto.assert_not_called()
        nav.assert_not_called()

    def test_numero_velho_refaz(self):
        self.jpg(self.raiz / "img" / "og.jpg", og.chave("a", {**STATS, "antepassados": 500}))
        with mock.patch.object(og, "achar_navegador", return_value="edge"), \
                mock.patch.object(og, "fotografar", return_value=None) as foto:
            msgs = og.atualizar(self.raiz, STATS)
        foto.assert_called_once()
        self.assertEqual(foto.call_args.args[2], og.chave("a", STATS))
        self.assertEqual(msgs, ["Imagem de prévia refeita: img/og.jpg."])

    def test_previas_tambem(self):
        self.jpg(self.raiz / "img" / "og.jpg", og.chave("a", STATS))
        (self.raiz / "previa" / "b").mkdir(parents=True)
        (self.raiz / "previa" / "b" / "index.html").write_text('<html data-direcao="b"><head></head></html>', encoding="utf-8")
        with mock.patch.object(og, "achar_navegador", return_value="edge"), \
                mock.patch.object(og, "fotografar", return_value=None) as foto:
            og.atualizar(self.raiz, STATS)
        self.assertEqual([c.args[1] for c in foto.call_args_list], [self.raiz / "previa" / "b" / "og.jpg"])

    def test_sem_navegador_avisa_e_nao_mexe(self):
        self.jpg(self.raiz / "img" / "og.jpg", "velha")
        antes = (self.raiz / "img" / "og.jpg").read_bytes()
        with mock.patch.object(og, "achar_navegador", return_value=None):
            msgs = og.atualizar(self.raiz, STATS)
        self.assertEqual(len(msgs), 1)
        self.assertIn("não achei o Edge nem o Chrome", msgs[0])
        self.assertEqual((self.raiz / "img" / "og.jpg").read_bytes(), antes)

    def test_fora_do_site_nao_faz_nada(self):
        (self.raiz / "js" / "paginas.js").unlink()
        with mock.patch.object(og, "achar_navegador") as nav:
            self.assertEqual(og.atualizar(self.raiz, STATS), [])
        nav.assert_not_called()


@unittest.skipIf(Image is None or og.achar_navegador() is None, "sem o Pillow ou sem Edge/Chrome")
class FotografarDeVerdade(unittest.TestCase):
    def test_capa_vira_jpg_com_a_chave(self):
        raiz = Path(tempfile.mkdtemp(prefix="og-site-"))
        self.addCleanup(shutil.rmtree, raiz, ignore_errors=True)
        for pasta in ("css", "js", "dados", "img"):
            shutil.copytree(REPO / pasta, raiz / pasta)
        shutil.copy(REPO / "index.html", raiz / "index.html")
        (raiz / "img" / "og.jpg").unlink()
        stats = og.stats_do_site(raiz)
        msgs = og.atualizar(raiz, stats)
        self.assertEqual(msgs, ["Imagem de prévia refeita: img/og.jpg."], msgs)
        with Image.open(raiz / "img" / "og.jpg") as im:
            self.assertEqual(im.size, (1200, 630))
            # não saiu em branco: a capa tem o leque colorido
            self.assertGreater(len(im.convert("RGB").resize((60, 32)).getcolors(4000)), 50)
        self.assertEqual(og.chave_atual(raiz / "img" / "og.jpg"), og.chave(og.direcao_de(
            (raiz / "index.html").read_text(encoding="utf-8")), stats))
        self.assertFalse((raiz / "_og_temporario.html").exists())


if __name__ == "__main__":
    unittest.main()
