"""Lê os totais públicos do contador GoatCounter e grava-os em stats.json.
Só números agregados (visitas, ativações, aberturas); nenhum dado de clientes."""
import json, sys, urllib.request, urllib.parse, datetime, random, time

BASE = "https://zazzou.goatcounter.com/counter/"
# Cada chave do painel soma o endereço antigo (github.io) e o novo (impactforce.pt/zazzousfinance).
CAMINHOS = {"/zazzous-finance/comprar.html": ["/zazzous-finance/comprar.html", "/zazzousfinance/comprar.html"],
            "/ativar": ["/ativar"], "token-ativado": ["token-ativado"],
            "/zazzous-finance/manual.html": ["/zazzous-finance/manual.html", "/zazzousfinance/manual.html"],
            "/app": ["/app"], "clique-instalar": ["clique-instalar"], "app-instalado": ["app-instalado"],
            "resumo-enviar": ["resumo-enviar"], "clique-hotmart": ["clique-hotmart"],
            "app-android": ["app-android"], "app-pro": ["app-pro"], "TOTAL": ["TOTAL"]}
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

def conta_dia(caminho, dia):
    # O GoatCounter não inclui o dia "end": pede-se de "dia" até ao dia seguinte.
    fim = (datetime.date.fromisoformat(dia) + datetime.timedelta(days=1)).isoformat()
    q = {"start": dia, "end": fim, "rnd": f"{random.random():.12f}"}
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
        for c, lista in CAMINHOS.items():
            try: dados[nome][c] = sum(conta(x, per) for x in lista)
            except Exception as e:
                erros.append(f"{c} {nome}: {e}")
                dados[nome][c] = antigo.get("periodos", {}).get(nome, {}).get(c, 0)
    # Série diária dos últimos 30 dias (desde o início do contador): pessoas que usaram o app, ativações e acessos.
    hoje = datetime.date.today(); diario = {}
    for i in range(29, -1, -1):
        d = hoje - datetime.timedelta(days=i)
        if d < datetime.date(2026, 11, 28): continue
        dia = d.isoformat()
        try:
            diario[dia] = {"app": conta_dia("/app", dia), "ativados": conta_dia("token-ativado", dia), "total": conta_dia("TOTAL", dia)}
        except Exception as e:
            erros.append(f"dia {dia}: {e}")
            if dia in antigo.get("diario", {}): diario[dia] = antigo["diario"][dia]
        time.sleep(0.3)
    dados_diario = diario
    for e in erros: print("aviso:", e, file=sys.stderr)
    if antigo.get("periodos") == dados and antigo.get("diario") == dados_diario and not erros: print("sem mudanças"); return
    novo = {"atualizado": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
            "erros": len(erros), "periodos": dados, "diario": dados_diario}
    json.dump(novo, open(destino, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("gravado", destino, "erros:", len(erros))

if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "stats.json")
