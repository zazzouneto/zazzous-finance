"""Lê os totais públicos do contador GoatCounter e grava-os em stats.json.
Só números agregados (visitas, ativações, aberturas); nenhum dado de clientes."""
import json, sys, urllib.request, urllib.parse, datetime, random

BASE = "https://zazzou.goatcounter.com/counter/"
CAMINHOS = ["/zazzous-finance/comprar.html", "/ativar", "token-ativado", "/zazzous-finance/manual.html",
            "/app", "clique-instalar", "app-instalado", "TOTAL"]
PERIODOS = {"hoje": datetime.date.today().isoformat(), "week": "week", "month": "month", "year": "year", "tudo": ""}

def conta(caminho, periodo):
    q = {"rnd": f"{random.random():.12f}"}
    if periodo: q["start"] = periodo
    url = BASE + urllib.parse.quote(caminho, safe="") + ".json?" + urllib.parse.urlencode(q)
    req = urllib.request.Request(url, headers={"User-Agent": "zazzous-finance-stats/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return int("".join(ch for ch in str(json.load(r).get("count", "0")) if ch.isdigit()) or 0)
    except urllib.error.HTTPError as e:
        if e.code == 404: return 0
        raise

def main(destino):
    try: antigo = json.load(open(destino, encoding="utf-8"))
    except Exception: antigo = {}
    dados, erros = {}, []
    for nome, per in PERIODOS.items():
        dados[nome] = {}
        for c in CAMINHOS:
            try: dados[nome][c] = conta(c, per)
            except Exception as e:
                erros.append(f"{c} {nome}: {e}")
                dados[nome][c] = antigo.get("periodos", {}).get(nome, {}).get(c, 0)
    for e in erros: print("aviso:", e, file=sys.stderr)
    if antigo.get("periodos") == dados and not erros: print("sem mudanças"); return
    novo = {"atualizado": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
            "erros": len(erros), "periodos": dados}
    json.dump(novo, open(destino, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("gravado", destino, "erros:", len(erros))

if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "stats.json")
