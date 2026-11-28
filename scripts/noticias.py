#!/usr/bin/env python3
"""Recolhe os títulos das notícias de economia para o Zuli e grava noticias.json.
Só guarda título, link, fonte e data (nunca o texto das notícias). Corre no GitHub Actions."""
import json, sys, urllib.request, email.utils, datetime, html, re
import xml.etree.ElementTree as ET

FONTES = {
    "pt": {"nome": "Portugal", "feeds": [("Jornal de Negócios", "https://www.jornaldenegocios.pt/rss")]},
    "br": {"nome": "Brasil", "feeds": [("InfoMoney", "https://www.infomoney.com.br/economia/feed/"),
                                       ("InfoMoney", "https://www.infomoney.com.br/mercados/feed/"),
                                       ("InfoMoney", "https://www.infomoney.com.br/feed/")]},
}
MAX = 8
UA = "Mozilla/5.0 (ZazzousFinance noticias; +https://zazzouneto.github.io/zazzous-finance/)"

def ler(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/rss+xml, application/xml, text/xml"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.read()

def itens(xml_bytes, fonte):
    raiz = ET.fromstring(xml_bytes)
    out = []
    for it in raiz.iter("item"):
        t = html.unescape((it.findtext("title") or "").strip())
        l = (it.findtext("link") or "").strip()
        d = it.findtext("pubDate") or ""
        try: iso = email.utils.parsedate_to_datetime(d).astimezone(datetime.timezone.utc).isoformat()
        except Exception: iso = ""
        t = re.sub(r"\s+", " ", t)[:180]
        if t and l.startswith("https://"): out.append({"t": t, "l": l, "f": fonte, "d": iso})
    return out

def main(saida="noticias.json"):
    try: atual = json.load(open(saida))
    except Exception: atual = {"regioes": {}}
    res = {"atualizado": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"), "regioes": {}}
    for chave, cfg in FONTES.items():
        lista, vistos = [], set()
        for fonte, url in cfg["feeds"]:
            try:
                bruto = ler(url); achados = itens(bruto, fonte); lista += achados
                print(f"{url}: {len(achados)} itens ({len(bruto)} bytes, início: {bruto[:80]!r})")
            except Exception as e: print(f"aviso: {url}: {e}", file=sys.stderr)
        lista.sort(key=lambda x: x["d"], reverse=True)
        uniq = [x for x in lista if not (x["l"] in vistos or vistos.add(x["l"]))][:MAX]
        # se uma fonte falhar, mantém as notícias anteriores dessa região
        res["regioes"][chave] = {"nome": cfg["nome"], "itens": uniq or atual.get("regioes", {}).get(chave, {}).get("itens", [])}
    novo = {k: v["itens"] for k, v in res["regioes"].items()}
    velho = {k: v.get("itens") for k, v in atual.get("regioes", {}).items()}
    if novo == velho:
        print("sem novidades"); return
    json.dump(res, open(saida, "w"), ensure_ascii=False, indent=1)
    print("noticias.json atualizado:", {k: len(v) for k, v in novo.items()})

if __name__ == "__main__":
    main(*sys.argv[1:])
