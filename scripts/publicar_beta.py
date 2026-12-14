#!/usr/bin/env python3
"""Copia a versão em desenvolvimento para impact-force-site/zazzousfinance-beta/ (versão de teste).
Os dados ficam numa chave própria do navegador (zazzoufinance_beta_v1): não mexe no app normal."""
import pathlib, re, shutil, sys
raiz = pathlib.Path(__file__).resolve().parent.parent
destino = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else raiz.parent / "impact-force-site") / "zazzousfinance-beta"
if destino.exists(): shutil.rmtree(destino)
destino.mkdir(parents=True)
for f in ["app.js", "styles.css", "i18n.js", "tokens.json", "icon-192.png", "icon-512.png", "manifest.json"]:
    shutil.copy2(raiz / f, destino / f)
html = (raiz / "index.html").read_text(encoding="utf-8")
html = re.sub(r'<script>[^<]*github\.io[^<]*</script>\s*', "", html, count=1)  # sem o redirecionamento do endereço antigo
html = html.replace("<head>", '<head>\n  <meta name="robots" content="noindex">', 1)
html = html.replace('<script src="i18n.js', '<script>window.ZF_BETA = true;</script>\n  <script src="i18n.js', 1)
html = html.replace("<title>", "<title>[TESTE] ", 1)
(destino / "index.html").write_text(html, encoding="utf-8")
print("Beta em", destino)
