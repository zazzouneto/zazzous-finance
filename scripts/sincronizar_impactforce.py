"""Copia o app para o site da Impact Force (impactforce.pt/zazzousfinance).
Uso: python3 scripts/sincronizar_impactforce.py ../impact-force-site
O repositório zazzous-finance continua a ser a fonte; o site recebe uma cópia com os endereços novos."""
import shutil, sys, pathlib
ORIG = pathlib.Path(__file__).resolve().parent.parent
DEST = pathlib.Path(sys.argv[1]).resolve() / "zazzousfinance"
FICHEIROS = ["index.html", "app.js", "styles.css", "i18n.js", "service-worker.js", "manifest.json", "manual.html",
             "comprar.html", "privacidade.html", "termos.html", "tokens.json", "icon-192.png", "icon-512.png", "og.jpg", "og-comprar.jpg"]
TROCAS = [("https://zazzouneto.github.io/zazzous-finance/", "https://impactforce.pt/zazzousfinance/")]
DEST.mkdir(parents=True, exist_ok=True)
for f in FICHEIROS:
    o, d = ORIG / f, DEST / f
    if o.suffix in (".html", ".js", ".json", ".css"):
        t = o.read_text(encoding="utf-8")
        for a, b in TROCAS: t = t.replace(a, b)
        d.write_text(t, encoding="utf-8")
    else:
        shutil.copy2(o, d)
if (DEST / "manual").exists(): shutil.rmtree(DEST / "manual")
shutil.copytree(ORIG / "manual", DEST / "manual")
if not (DEST / "noticias.json").exists(): shutil.copy2(ORIG / "noticias.json", DEST / "noticias.json")
print("copiado para", DEST)
