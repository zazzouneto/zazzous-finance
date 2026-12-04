// Copia o app web (pasta de cima) para www/ e liga os IDs do AdMob.
// Uso: node scripts/preparar-www.mjs            → prepara www/ (versão Google Play, com anúncios)
//      node scripts/preparar-www.mjs --pro      → prepara www/ da versão paga (Hotmart): sem anúncios, ativada por token
//      node scripts/preparar-www.mjs --manifest → põe o APPLICATION_ID do AdMob no AndroidManifest.xml
//                                                 e o applicationId certo (com --pro: ...zazzousfinance.pro)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(aqui, "..");          // app-android/
const web = path.resolve(raiz, "..");           // repositório do app web
const www = path.join(raiz, "www");
const cfg = JSON.parse(fs.readFileSync(path.join(raiz, "admob.config.json"), "utf8"));
const PRO = process.argv.includes("--pro");
const ID_BASE = "pt.impactforce.zazzousfinance";

if (process.argv.includes("--manifest")) {
  const mf = path.join(raiz, "android", "app", "src", "main", "AndroidManifest.xml");
  if (!fs.existsSync(mf)) { console.error("Ainda não existe a pasta android/. Corra primeiro: npx cap add android"); process.exit(1); }
  let x = fs.readFileSync(mf, "utf8");
  const meta = `<meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="${cfg.appId}"/>`;
  if (x.includes("com.google.android.gms.ads.APPLICATION_ID")) x = x.replace(/<meta-data android:name="com\.google\.android\.gms\.ads\.APPLICATION_ID"[^>]*\/>/, meta);
  else x = x.replace(/<application([^>]*)>/, (m) => `${m}\n        ${meta}`);
  fs.writeFileSync(mf, x);
  console.log("AndroidManifest.xml: APPLICATION_ID do AdMob =", cfg.appId);
  // A versão paga tem outro identificador, para poder estar instalada ao lado da versão da loja.
  const gradle = path.join(raiz, "android", "app", "build.gradle");
  const id = PRO ? ID_BASE + ".pro" : ID_BASE;
  let g = fs.readFileSync(gradle, "utf8");
  g = g.replace(/applicationId\s+"[^"]*"/, `applicationId "${id}"`);
  fs.writeFileSync(gradle, g);
  const strings = path.join(raiz, "android", "app", "src", "main", "res", "values", "strings.xml");
  if (fs.existsSync(strings)) {
    let t = fs.readFileSync(strings, "utf8");
    const nome = PRO ? "Zazzou's Finance Pro" : "Zazzou's Finance";
    t = t.replace(/(<string name="app_name">)[^<]*(<\/string>)/, `$1${nome.replace("'", "\\'")}$2`)
         .replace(/(<string name="title_activity_main">)[^<]*(<\/string>)/, `$1${nome.replace("'", "\\'")}$2`);
    fs.writeFileSync(strings, t);
  }
  console.log("Versão:", PRO ? "PAGA (Hotmart, sem anúncios)" : "Google Play (com anúncios)", "· applicationId =", id);
  process.exit(0);
}

const FICHEIROS = ["index.html", "app.js", "styles.css", "i18n.js", "manifest.json", "icon-192.png", "icon-512.png"];
fs.rmSync(www, { recursive: true, force: true });
fs.mkdirSync(www, { recursive: true });
for (const f of FICHEIROS) fs.copyFileSync(path.join(web, f), path.join(www, f));
// IDs do AdMob para o app (lidos em app.js como window.ZF_ADMOB)
fs.writeFileSync(path.join(www, "admob-config.js"),
  `window.ZF_ADMOB = ${JSON.stringify({ banner: cfg.banner, teste: !!cfg.teste })};\n` +
  (PRO ? `window.ZF_EDICAO = "pro";\n` : ""));
let html = fs.readFileSync(path.join(www, "index.html"), "utf8");
// No app não há service worker, link de compra nem redireção do endereço antigo.
html = html.replace(/<script>\s*\/\/ O app mudou para impactforce[\s\S]*?<\/script>/, "");
html = html.replace(/<script src="i18n\.js/, '<script src="admob-config.js"></script>\n  <script src="i18n.js');
fs.writeFileSync(path.join(www, "index.html"), html);
console.log("www/ pronto:", FICHEIROS.length + 1, "ficheiros", PRO ? "(versão PAGA, sem anúncios)" : cfg.teste ? "(anúncios de TESTE)" : "(anúncios reais)");
