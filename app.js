/* Finanças Família — controlo financeiro (vanilla JS).
   Dados: cópia local (localStorage) + sincronização na nuvem quando corre como página do claude.ai (capability db). */
"use strict";

// Versão de teste (impactforce.pt/zazzousfinance-beta/): dados guardados à parte, sem contador nem cache offline.
const BETA = window.ZF_BETA === true;
const STORE_KEY = BETA ? "zazzoufinance_beta_v1" : "zazzoufinance_v1";
const USER_KEY = "finance_user";
const SESSION_KEY = "finance_logged_in";
const MESES = window.ZF_MESES || ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
const MESES_CURTOS = window.ZF_MESES_CURTOS || ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
const CORES = ["--c1","--c2","--c3","--c4","--c5","--c6","--c7","--c8"].map(v => `var(${v})`);

const $ = (id) => document.getElementById(id);
// Aparência: cor (roxo, azul, vermelho, rosa, verde) + modo (claro/escuro). O antigo tema "escuro" era o verde escuro.
(function () {
  const d = document.documentElement; let t = d.dataset.tema, m = d.dataset.modo;
  try { t = t || localStorage.getItem("fin_tema") || "roxo"; m = m || localStorage.getItem("fin_modo") || ""; } catch (e) { t = t || "roxo"; }
  if (t === "escuro") { t = "verde"; m = "escuro"; }
  d.dataset.tema = t; d.dataset.modo = m || "claro";
})();
// Corre como página (artifact) do claude.ai? Aí há window.claude.use e a nuvem sincroniza entre aparelhos.
const NO_CLAUDE = typeof window.claude === "object" && typeof window.claude?.use === "function";
const LS = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} },
};
// Versão à venda: uma só moeda, escolhida no primeiro acesso.
/* App Android (Capacitor, distribuído na Google Play): grátis, sem token nem compras, com anúncios AdMob. */
const NATIVO = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());
const SITE = "https://impactforce.pt/zazzousfinance/";
if (NATIVO) document.documentElement.classList.add("app-nativo");
if (window.ZF_BETA === true) document.addEventListener("DOMContentLoaded", () => document.body.insertAdjacentHTML("afterbegin", `<div class="faixa-beta">Versão de teste 1.1 · os dados aqui ficam separados do app normal</div>`));
// Edição paga (APK vendido na Hotmart): sem anúncios e ativada por token, como no site.
const PRO = NATIVO && window.ZF_EDICAO === "pro";
const MOEDAS = { EUR: ["pt-PT", "Euro (€)"], BRL: ["pt-BR", "Real (R$)"], USD: ["pt-BR", "Dólar (US$)"], GBP: ["pt-PT", "Libra (£)"] };
let MOEDA = "EUR", eur = null;
function definirMoeda(m) { MOEDA = MOEDAS[m] ? m : "EUR"; eur = new Intl.NumberFormat(MOEDAS[MOEDA][0], { style: "currency", currency: MOEDA }); LS.set("zf_moeda", MOEDA); }
definirMoeda(LS.get("zf_moeda"));
const fmt = (v) => eur.format(v || 0);
// Símbolo da moeda escolhida (a versão à venda usa uma só moeda: nada de € fixo no ecrã).
const SIMB = () => ({ EUR: "€", BRL: "R$", USD: "US$", GBP: "£" })[MOEDA] || "€";
document.documentElement.classList.add("moeda-unica");
// Também por JS, para telemóveis cujo navegador não aplica a regra :has() do CSS.
document.addEventListener("DOMContentLoaded", esconderCambio);
function esconderCambio() {
  ["fx-pill", "f-moeda", "f-conv"].forEach(id => { const e = document.getElementById(id); if (e) e.hidden = true; });
  document.getElementById("m-moeda")?.closest("label")?.setAttribute("hidden", "");
  document.querySelector(".cambio-card-head")?.closest(".card")?.setAttribute("hidden", "");
  document.querySelectorAll(".euro-card").forEach(e => e.setAttribute("hidden", ""));
}
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const fmtBRL = (v) => brl.format(v || 0);
const fmtTaxa = (v) => "R$ " + Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const fmtMoeda = (v) => fmt(v);
const r2 = (v) => Math.round(v * 100) / 100;
const CAMBIO_API = "https://economia.awesomeapi.com.br/json/last/EUR-BRL";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/* ---------- Datas (como texto, sem problemas de fuso horário) ---------- */
function hojeISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const mesDe = (data) => data.slice(0, 7);
function somarMeses(ym, n) {
  let [y, m] = ym.split("-").map(Number);
  m += n; y += Math.floor((m - 1) / 12); m = ((m - 1) % 12 + 12) % 12 + 1;
  return `${y}-${String(m).padStart(2, "0")}`;
}
function somarMesesData(data, n) {
  const ym = somarMeses(mesDe(data), n);
  const [y, m] = ym.split("-").map(Number);
  const dia = Math.min(Number(data.slice(8, 10)), new Date(y, m, 0).getDate());
  return `${ym}-${String(dia).padStart(2, "0")}`;
}
const nomeMes = (ym) => { const [y, m] = ym.split("-").map(Number); return `${MESES[m - 1]} ${y}`; };
const fimDoMes = (ym) => { const [y, m] = ym.split("-").map(Number); return `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`; };
const dataCurta = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/* ---------- Estado ---------- */
function estadoVazio() {
  return { versao: 2, transacoes: [], orcamentos: [], metas: [], cartoes: [], gastosCartao: [], config: { saldoInicial: { valor: 0, data: "" }, cambio: { valor: 6, data: "", fonte: "" }, saldoReal: null, ultimoBackup: "" } };
}
function normalizarTransacao(t) {
  return {
    id: String(t.id ?? uid()),
    data: String(t.data),
    descricao: String(t.descricao ?? "").trim(),
    categoria: String(t.categoria ?? "Outros").trim() || "Outros",
    tipo: t.tipo === "receita" ? "receita" : "despesa",
    valor: Math.abs(Number(t.valor) || 0),
    valorBRL: t.valorBRL ? Math.abs(Number(t.valorBRL)) : null,
    vencimento: t.vencimento ? Number(t.vencimento) : null,
    serieId: t.serieId || null,
    nota: t.nota || "",
    origem: t.origem || "",
    pago: !!t.pago,
    pagoEm: t.pagoEm || "",
    valorPrevisto: t.valorPrevisto != null ? Number(t.valorPrevisto) : null,
    ...(t.cartaoId ? { cartaoId: String(t.cartaoId), faturaMes: String(t.faturaMes || "") } : {}),
    ...(t.quitadaAntecip ? { quitadaAntecip: true } : {}),
  };
}
function normalizarMeta(m) {
  return { id: String(m.id || uid()), nome: String(m.nome || "Meta"), moeda: m.moeda === "BRL" ? "BRL" : "EUR",
    alvo: Number(m.alvo) || 0, atual: Number(m.atual) || 0, prazo: m.prazo || "", nota: m.nota || "", vinculo: m.vinculo || "",
    tipo: m.tipo === "financiamento" ? "financiamento" : "meta",
    parcela: Number(m.parcela) || 0, taxa: Number(m.taxa) || 0, primeiraParcela: m.primeiraParcela || "", dataSaldo: m.dataSaldo || "",
    antecipacoes: Array.isArray(m.antecipacoes) ? m.antecipacoes.map(a => ({ id: String(a.id || uid()), data: String(a.data), valor: Number(a.valor) || 0, nota: a.nota || "", pago: !!a.pago })) : [] };
}
function carregar() {
  try {
    const raw = LS.get(STORE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      const base = estadoVazio();
      return { ...base, ...s, config: { ...base.config, ...(s.config || {}) }, transacoes: (s.transacoes || []).map(normalizarTransacao), metas: (s.metas || []).map(normalizarMeta), cartoes: s.cartoes || [], gastosCartao: s.gastosCartao || [] };
    }
    // migração da versão antiga (chave "transacoes")
    const antigas = JSON.parse(LS.get("transacoes") || "[]");
    const s = estadoVazio();
    s.transacoes = antigas.filter(t => t && t.data).map(normalizarTransacao);
    return s;
  } catch (e) {
    console.error(e);
    return estadoVazio();
  }
}
let state = carregar();
/* Versão de uma só moeda: os valores são sempre na moeda escolhida.
   Repara lançamentos e metas que ficaram em "reais convertidos para euros" (herdado da versão pessoal). */
function repararMoedaUnica() {
  let n = 0;
  (state.transacoes || []).forEach(t => { if (t.valorBRL) { t.valor = Number(t.valorBRL); t.valorBRL = null; n++; } });
  (state.metas || []).forEach(m => { if (m.moeda === "BRL") { m.moeda = "EUR"; n++; } });
  return n;
}
esconderCambio();
if (repararMoedaUnica()) { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {} }
function salvar() { LS.set(STORE_KEY, JSON.stringify(state)); agendarNuvem(); }

/* ---------- Nuvem (claude.ai): os mesmos dados no telemóvel e no computador ---------- */
// Documentos: fin/meta (metas, config, anos, rev), fin/tx-AAAA (lançamentos do ano), fin/painel (resumo para o e-mail diário), fin/cambio (escrito pela tarefa da manhã).
// Erros vão para a nuvem (fin/debug) para se poder diagnosticar sem acesso à consola.
function registarErro(onde, err) {
  try { console.error(onde, err); if (nuvem.db) nuvem.db.doc("fin/debug").set({ quando: new Date().toISOString(), onde, msg: String(err && err.message || err), stack: String(err && err.stack || "").slice(0, 1500), ua: navigator.userAgent }); } catch (e) {}
}
window.addEventListener("error", (e) => registarErro("window", e.error || e.message));
window.addEventListener("unhandledrejection", (e) => registarErro("promise", e.reason));
const nuvem = { db: null, rev: null, enviados: {}, gravando: false, pendente: false, timer: null, pronta: false, estado: "local" };
function setNuvem(estado, txt) {
  nuvem.estado = estado; const el = $("nuvem-pill"); if (!el) return;
  // Só aparece quando há problema com a nuvem; com tudo sincronizado fica escondido.
  el.hidden = !NO_CLAUDE || estado !== "off"; el.className = "nuvem-pill " + estado; el.textContent = txt;
}
function porAno(tx) { const m = {}; tx.forEach(t => { const a = t.data.slice(0, 4); (m[a] = m[a] || []).push(t); }); return m; }
function compacto(t) { const o = {}; for (const [k, v] of Object.entries(t)) if (v !== null && v !== "" && v !== false && v !== undefined) o[k] = v; return o; }
async function iniciarNuvem() {
  if (!NO_CLAUDE) return;
  setNuvem("sync", "☁️ a ligar…");
  let db = null;
  try { db = await window.claude.use("db"); } catch (e) { db = null; }
  if (!db) { setNuvem("off", "⚠️ só neste aparelho"); return; }
  nuvem.db = db;
  const timer = setTimeout(() => { if (!nuvem.pronta) setNuvem("off", "⚠️ sem ligação à nuvem"); }, 10000);
  db.doc("fin/meta").onSnapshot(async (snap) => {
    if (snap.metadata && snap.metadata.hasPendingWrites) return;
    clearTimeout(timer);
    const primeira = !nuvemVerificada;
    const fim = () => { if (primeira) { nuvemVerificada = true; atualizarLogin(); } };
    if (!snap.exists) {
      nuvem.pronta = true; fim();
      if (state.transacoes.length || state.metas.length) { setNuvem("sync", "☁️ a enviar…"); await enviarNuvem(true); }
      else setNuvem("ok", "☁️ nuvem vazia — importe os dados");
      return;
    }
    const meta = snap.data();
    if (meta.rev && meta.rev === nuvem.rev) { nuvem.pronta = true; setNuvem("ok", "☁️ sincronizado"); fim(); return; }
    await carregarDaNuvem(meta); fim();
  }, (err) => { clearTimeout(timer); setNuvem("off", "⚠️ nuvem indisponível"); console.warn("nuvem", err); nuvemVerificada = true; atualizarLogin(); });
  db.doc("fin/cambio-hist").onSnapshot((snap) => {
    if (!snap.exists) return;
    try { juntarHist(lerHist(snap.data())); renderEuro(); } catch (e) { registarErro("hist-snap", e); }
  }, (err) => registarErro("hist-sub", err));
  db.doc("fin/cambio").onSnapshot((snap) => {
    if (!snap.exists) return;
    const c = JSON.parse(JSON.stringify(snap.data())), v = Number(c.valor);
    if (v > 0 && Math.abs(v - cambio()) > 0.00005 && String(c.data || "") > String(state.config.cambio?.data || "")) {
      state.config.cambioAnterior = { ...state.config.cambio };
      state.config.cambio = { valor: v, data: c.data, fonte: c.fonte || "tarefa diária", pct: c.pct };
      try { registarCotacaoHist(v, c.data); } catch (e) { registarErro("hist-reg", e); }
      aplicarCambio(); salvar(); render();
    }
  }, () => {});
}
async function carregarDaNuvem(meta) {
  setNuvem("sync", "☁️ a receber…");
  try {
    meta = JSON.parse(JSON.stringify(meta)); // os dados da nuvem chegam congelados (só leitura): trabalhar numa cópia
    const anos = meta.anos || [];
    const docs = await Promise.all(anos.map(a => nuvem.db.doc("fin/tx-" + a).get()));
    const tx = []; nuvem.enviados = {};
    docs.forEach((d, i) => { const itens = JSON.parse(JSON.stringify((d.exists && d.data().itens) || [])); nuvem.enviados[anos[i]] = JSON.stringify(itens); itens.forEach(t => tx.push(normalizarTransacao(t))); });
    const base = estadoVazio();
    state = { ...base, versao: meta.versao || 2, transacoes: tx, metas: (meta.metas || []).map(normalizarMeta), orcamentos: meta.orcamentos || [], config: { ...base.config, ...(meta.config || {}) } };
    nuvem.rev = meta.rev; nuvem.pronta = true;
    LS.set(STORE_KEY, JSON.stringify(state));
    if (aplicarCambio()) agendarNuvem();
    render(); setNuvem("ok", "☁️ sincronizado");
  } catch (e) { console.warn(e); setNuvem("off", "⚠️ erro ao receber"); }
}
function agendarNuvem() {
  if (!nuvem.db || !nuvem.pronta) return;
  clearTimeout(nuvem.timer); setNuvem("sync", "☁️ a guardar…");
  nuvem.timer = setTimeout(() => enviarNuvem(false), 900);
}
async function enviarNuvem(forcar) {
  if (!nuvem.db) return;
  if (nuvem.gravando) { nuvem.pendente = true; return; }
  nuvem.gravando = true;
  try {
    const grupos = porAno(state.transacoes), anos = Object.keys(grupos).sort();
    for (const a of anos) {
      const itens = grupos[a].map(compacto), js = JSON.stringify(itens);
      if (forcar || nuvem.enviados[a] !== js) { await nuvem.db.doc("fin/tx-" + a).set({ itens }); nuvem.enviados[a] = js; }
    }
    for (const a of Object.keys(nuvem.enviados)) if (!grupos[a]) { await nuvem.db.doc("fin/tx-" + a).set({ itens: [] }); delete nuvem.enviados[a]; }
    const rev = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    nuvem.rev = rev;
    await nuvem.db.doc("fin/meta").set({ versao: state.versao || 2, metas: state.metas, orcamentos: state.orcamentos, config: state.config, anos, rev, atualizadoEm: new Date().toISOString() });
    try { await nuvem.db.doc("fin/painel").set(resumoNuvem()); } catch (e) { console.warn("painel", e); }
    nuvem.pronta = true; setNuvem("ok", "☁️ sincronizado");
  } catch (e) {
    console.warn("nuvem", e);
    setNuvem("off", e && e.code === "quota_exceeded" ? "⚠️ nuvem cheia" : "⚠️ não guardou na nuvem");
  } finally {
    nuvem.gravando = false;
    if (nuvem.pendente) { nuvem.pendente = false; enviarNuvem(false); }
  }
}
// Resumo pequeno para a tarefa da manhã (que corre sem abrir o app).
function resumoNuvem() {
  const hoje = hojeISO(), lim = somarDias(hoje, 60);
  const desde = state.config.saldoReal?.desde || `${mesDe(hoje)}-01`;
  const pend = state.transacoes.filter(t => !t.pago && t.data >= desde && dataVenc(t) <= lim)
    .map(t => ({ d: dataVenc(t), desc: t.descricao, v: t.valor, tipo: t.tipo, brl: t.valorBRL || null }))
    .sort((a, b) => a.d.localeCompare(b.d));
  let alertas = []; try { alertas = calcularInsights().ins.filter(i => i.tom === "alto" || i.tom === "medio").slice(0, 5).map(i => String(i.txt).replace(/<[^>]+>/g, "")); } catch (e) {}
  const metas = state.metas.filter(m => m.alvo > 0).map(m => { const p = progressoMeta(m); return { nome: m.nome, pct: Math.round(Math.max(0, Math.min(100, (p.atual / m.alvo) * 100))), fim: p.quitacao || null }; });
  return { geradoEm: new Date().toISOString(), saldoReal: state.config.saldoReal || null, cambio: state.config.cambio || null, pendentes: pend, alertas, metas, dicas: DICAS };
}

/* ---------- Câmbio EUR → BRL ---------- */
const cambio = () => Number(state.config.cambio?.valor) || 6;
const paraEUR = (valorBRL) => r2(valorBRL / cambio());
// Na versão à venda não há conversão: o câmbio do euro nunca altera valores.
// Recalcula em euros os lançamentos em reais do mês atual em diante (os passados ficam com a cotação da época).
function aplicarCambio() { return 0; }
function aplicarCambioAntigo() {
  const inicio = `${mesDe(hojeISO())}-01`;
  let n = 0;
  state.transacoes.forEach(t => {
    if (t.valorBRL && !t.pago && t.data >= inicio) { const v = paraEUR(t.valorBRL); if (v !== t.valor) { t.valor = v; n++; } }
  });
  return n;
}
async function atualizarCambio(manual = false) {
  if (document.documentElement.classList.contains("moeda-unica")) return;
  if (NO_CLAUDE) { if (manual) toast("A cotação é atualizada todas as manhãs pela tarefa diária. Pode pôr uma manual abaixo."); return; }
  try {
    const r = await fetch(CAMBIO_API, { cache: "no-store" });
    const j = await r.json();
    const v = Number(j?.EURBRL?.bid);
    if (!(v > 0)) throw new Error("resposta inválida");
    if (state.config.cambio?.valor && Math.round(v * 10000) / 10000 !== state.config.cambio.valor) state.config.cambioAnterior = { ...state.config.cambio };
    state.config.cambio = { valor: Math.round(v * 10000) / 10000, data: j.EURBRL.create_date || hojeISO(), fonte: "AwesomeAPI" };
    const n = aplicarCambio();
    salvar(); render();
    if (manual) toast(`Cotação atualizada: 1 € = ${fmtTaxa(state.config.cambio.valor)}${n ? ` · ${n} lançamento(s) recalculado(s)` : ""}`);
  } catch (e) {
    console.warn("Câmbio:", e);
    if (manual) toast("Não foi possível obter a cotação agora. Pode introduzir uma manualmente.");
  }
}

/* ---------- UI state ---------- */
let mesAtual = mesDe(hojeISO());
let viewAtual = "dashboard";
let editandoId = null;
let editandoMetaId = null;

function toast(msg) {
  const el = $("toast");
  el.textContent = msg; el.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (el.hidden = true), 2600);
}

/* ---------- Cálculos ---------- */
const doMes = (ym) => state.transacoes.filter(t => mesDe(t.data) === ym);
const soma = (lista, tipo) => lista.filter(t => !tipo || t.tipo === tipo).reduce((a, t) => a + t.valor, 0);
const sinal = (t) => (t.tipo === "receita" ? t.valor : -t.valor);
function categorias() {
  const set = new Set(state.transacoes.map(t => t.categoria));
  state.orcamentos.forEach(o => set.add(o.categoria));
  return [...set].sort((a, b) => a.localeCompare(b, "pt"));
}
function saldoAte(dataLimite) {
  const ini = state.config.saldoInicial || { valor: 0, data: "" };
  return (Number(ini.valor) || 0) + state.transacoes
    .filter(t => (!ini.data || t.data >= ini.data) && t.data <= dataLimite)
    .reduce((a, t) => a + sinal(t), 0);
}
// Data em que o lançamento é pago/recebido: o dia de vencimento dentro do mês do lançamento, ou a própria data.
function dataVenc(t) {
  if (!t.vencimento) return t.data;
  const ym = mesDe(t.data), [y, m] = ym.split("-").map(Number);
  return `${ym}-${String(Math.min(t.vencimento, new Date(y, m, 0).getDate())).padStart(2, "0")}`;
}
const temSaldoReal = () => !!(state.config.saldoReal && state.config.saldoReal.data);
// Saldo previsto numa data: saldo real + tudo o que ainda está pendente até essa data (inclui atrasados).
function saldoPrevisto(dataLimite) {
  if (!temSaldoReal()) return saldoAte(dataLimite);
  const sr = state.config.saldoReal;
  return (Number(sr.valor) || 0) + state.transacoes
    .filter(t => !t.pago && t.data >= (sr.desde || `${mesDe(hojeISO())}-01`) && dataVenc(t) <= dataLimite)
    .reduce((a, t) => a + sinal(t), 0);
}
function pendentesAte(dataLimite) {
  const desde = state.config.saldoReal?.desde || `${mesDe(hojeISO())}-01`;
  return state.transacoes.filter(t => !t.pago && t.data >= desde && dataVenc(t) <= dataLimite)
    .sort((a, b) => dataVenc(a).localeCompare(dataVenc(b)) || (a.tipo === "receita" ? -1 : 1));
}
function somarDias(data, n) {
  const d = new Date(Number(data.slice(0, 4)), Number(data.slice(5, 7)) - 1, Number(data.slice(8, 10)) + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/* ---------- Confirmar pagamentos / saldo real ---------- */
function abrirModal({ titulo, sub = "", campos, ok = "Confirmar", onOk }) {
  $("modal-titulo").textContent = titulo; $("modal-sub").textContent = sub;
  $("modal-campos").innerHTML = campos; $("modal-ok").textContent = ok;
  $("modal").hidden = false;
  posicionarModal();
  const f = $("modal-campos").querySelector("input"); if (f) setTimeout(() => f.focus(), 30);
  abrirModal._ok = onOk;
}
// No claude.ai a página pode ficar com a altura toda do conteúdo (sobretudo no telemóvel):
// um modal "fixo" aparecia no topo, fora da vista. Por isso abre junto de onde se tocou.
let ultimoToqueY = null;
document.addEventListener("pointerdown", (e) => { ultimoToqueY = e.pageY; }, true);
function posicionarModal() {
  const m = $("modal"), card = m.querySelector(".modal-card");
  if (!NO_CLAUDE) { m.style.cssText = ""; card.style.marginTop = ""; return; }
  const alturaDoc = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
  m.style.cssText = `position:absolute;top:0;left:0;right:0;bottom:auto;height:${alturaDoc}px;align-items:start;place-items:start center`;
  const h = card.offsetHeight || 320;
  const y = ultimoToqueY == null ? window.scrollY + 40 : ultimoToqueY - h / 2;
  card.style.marginTop = Math.max(8, Math.min(y, alturaDoc - h - 24)) + "px";
  try { card.scrollIntoView({ block: "nearest" }); } catch (e) {}
}
function fecharModal() { $("modal").hidden = true; abrirModal._ok = null; $("modal-cancelar").hidden = false; }

// confirm() não funciona dentro do claude.ai: pergunta num modal próprio.
function perguntar(texto, ok = "Sim", nao = "Cancelar") {
  return new Promise((res) => {
    let feito = false;
    abrirModal({ titulo: "Confirmar", sub: "", campos: `<p style="margin:0;white-space:pre-line">${esc(texto)}</p>`, ok, onOk: () => { feito = true; res(true); } });
    $("modal-cancelar").textContent = nao;
    const obs = new MutationObserver(() => { if ($("modal").hidden) { obs.disconnect(); $("modal-cancelar").textContent = "Cancelar"; if (!feito) res(false); } });
    obs.observe($("modal"), { attributes: true, attributeFilter: ["hidden"] });
  });
}

function confirmarTransacao(id) {
  const t = state.transacoes.find(x => x.id === id); if (!t) return;
  if (t.origem === "antecipacao") { desfazerAntecipacao(t); return; }
  if (t.quitadaAntecip) { toast("Esta fatura foi paga com antecipações. Para desfazer, remova a antecipação."); return; }
  if (t.pago) { // desfazer
    if (temSaldoReal()) state.config.saldoReal.valor = r2(state.config.saldoReal.valor - sinal(t));
    t.pago = false; t.pagoEm = "";
    if (t.valorPrevisto != null) { t.valor = t.valorPrevisto; t.valorPrevisto = null; }
    salvar(); render(); toast(`"${t.descricao}" voltou a pendente.`); return;
  }
  const rec = t.tipo === "receita";
  abrirModal({
    titulo: rec ? `Confirmar recebimento` : `Confirmar pagamento`,
    sub: `${t.descricao} · previsto ${fmt(t.valor)}${t.valorBRL ? ` (${fmtBRL(t.valorBRL)})` : ""} · vence ${dataCurta(dataVenc(t))}`,
    campos: `<label>Valor ${rec ? "recebido" : "pago"} (${SIMB()})<input type="number" step="0.01" min="0" id="mc-valor" value="${t.valor}" required></label>
             <label>Data<input type="date" id="mc-data" value="${hojeISO()}" required></label>
             ${temSaldoReal() ? `<p class="muted small">O saldo real vai ${rec ? "aumentar" : "diminuir"} este valor.</p>` : `<p class="muted small">Dica: defina o saldo real no Resumo para o app ir atualizando o saldo sozinho.</p>`}`,
    ok: rec ? "Recebido ✓" : "Pago ✓",
    onOk: () => {
      const v = r2(Number($("mc-valor").value));
      if (!(v >= 0)) return false;
      if (v !== t.valor) { t.valorPrevisto = t.valor; t.valor = v; }
      t.pago = true; t.pagoEm = $("mc-data").value || hojeISO();
      if (temSaldoReal()) state.config.saldoReal.valor = r2(state.config.saldoReal.valor + sinal(t));
      salvar(); render(); toast(`${rec ? "Recebimento" : "Pagamento"} confirmado: ${t.descricao} ${fmt(v)}.`);
    },
  });
}

function ajustarValor(id) {
  const t = state.transacoes.find(x => x.id === id); if (!t) return;
  const emBRL = !!t.valorBRL && !t.pago;
  // mesma série e mesmo dia do mês (ex.: o salário do dia 1 e o do dia 15 são séries paralelas)
  const prox = t.serieId ? state.transacoes.filter(x => x.serieId === t.serieId && x.data > t.data && !x.pago && x.data.slice(8) === t.data.slice(8)) : [];
  abrirModal({
    titulo: "Ajustar valor",
    sub: `${t.descricao} · ${dataCurta(dataVenc(t))}${t.pago ? " · já confirmado (o saldo real acompanha a diferença)" : ""}`,
    campos: `<label>Novo valor (${emBRL ? "R$" : SIMB()})<input type="number" step="0.01" min="0" id="ma-valor" value="${emBRL ? t.valorBRL : t.valor}" required></label>
      ${emBRL ? `<p class="muted small">≈ convertido ao câmbio de ${fmtTaxa(cambio())}</p>` : ""}
      ${prox.length ? `<label class="check"><input type="checkbox" id="ma-serie"> Aplicar também aos próximos ${prox.length} desta série</label>` : ""}`,
    ok: "Guardar",
    onOk: () => {
      const v = r2(Number($("ma-valor").value)); if (!(v >= 0)) return false;
      const antes = t.valor;
      if (emBRL) { t.valorBRL = v; t.valor = paraEUR(v); } else { t.valor = v; if (t.pago) t.valorBRL = null; }
      if (t.pago && temSaldoReal()) state.config.saldoReal.valor = r2(state.config.saldoReal.valor + (t.tipo === "receita" ? 1 : -1) * (t.valor - antes));
      let n = 0;
      if ($("ma-serie") && $("ma-serie").checked) prox.forEach(x => { if (emBRL) { x.valorBRL = v; x.valor = paraEUR(v); } else { x.valor = v; x.valorBRL = null; } n++; });
      salvar(); render(); toast(`Valor atualizado${n ? ` (e mais ${n} da série)` : ""}: ${t.descricao} ${fmt(t.valor)}.`);
    },
  });
}

function editarSaldoReal() {
  const hoje = hojeISO();
  const atrasados = pendentesAte(hoje);
  const sr = state.config.saldoReal;
  abrirModal({
    titulo: "Atualizar saldo real",
    sub: "Escreva quanto tem agora na conta (como aparece no banco).",
    campos: `<label>Saldo atual (${SIMB()})<input type="number" step="0.01" id="ms-valor" value="${sr ? sr.valor : ""}" required></label>
      ${atrasados.length ? `<label class="check"><input type="checkbox" id="ms-quitar" ${sr ? "" : "checked"}> Já paguei/recebi os ${atrasados.length} lançamento(s) previstos até hoje (marcar como confirmados)</label>
      <p class="muted small">${atrasados.slice(0, 6).map(t => `${dataCurta(dataVenc(t)).slice(0, 5)} <span>${esc(t.descricao)}</span> ${t.tipo === "receita" ? "+" : "−"}${fmt(t.valor)}`).join(" · ")}${atrasados.length > 6 ? " …" : ""}</p>` : ""}`,
    ok: "Guardar saldo",
    onOk: () => {
      const v = Number($("ms-valor").value);
      if (Number.isNaN(v)) return false;
      if ($("ms-quitar") && $("ms-quitar").checked) atrasados.forEach(t => { t.pago = true; t.pagoEm = hoje; });
      state.config.saldoReal = { valor: r2(v), data: new Date().toISOString(), desde: sr?.desde || `${mesDe(hoje)}-01` };
      salvar(); render(); toast("Saldo real atualizado.");
    },
  });
}

function gastoCategoria(ym, cat) {
  return doMes(ym).filter(t => t.tipo === "despesa" && t.categoria === cat).reduce((a, t) => a + t.valor, 0);
}

/* ---------- Gráficos SVG ---------- */
function graficoBarras(el) {
  const meses = [];
  for (let i = -4; i <= 2; i++) meses.push(somarMeses(mesAtual, i));
  const dados = meses.map(ym => { const l = doMes(ym); return { ym, r: soma(l, "receita"), d: soma(l, "despesa") }; });
  const max = Math.max(1, ...dados.flatMap(x => [x.r, x.d]));
  const W = 560, H = 230, pb = 34, pt = 22, pl = 6, gw = (W - pl) / meses.length, bw = Math.min(22, gw / 3.2);
  const y = (v) => H - pb - (v / max) * (H - pb - pt);
  let g = "";
  for (let k = 0; k <= 3; k++) {
    const yy = pt + (k * (H - pb - pt)) / 3;
    g += `<line x1="0" x2="${W}" y1="${yy}" y2="${yy}" stroke="var(--border)" stroke-dasharray="2 4"/>`;
  }
  dados.forEach((x, i) => {
    const cx = pl + gw * i + gw / 2, cur = x.ym === mesAtual;
    const [yy, mm] = x.ym.split("-");
    g += `<g class="${cur ? "bar-cur" : ""}" style="cursor:pointer" data-ym="${x.ym}">
      <rect x="${cx - gw / 2 + 2}" y="${pt - 14}" width="${gw - 4}" height="${H - pt + 10}" rx="8" fill="${cur ? "var(--surface-2)" : "transparent"}"/>
      <rect x="${cx - bw - 2}" y="${y(x.r)}" width="${bw}" height="${Math.max(0, H - pb - y(x.r))}" rx="4" fill="var(--pos)"><title>Receitas: ${fmt(x.r)}</title></rect>
      <rect x="${cx + 2}" y="${y(x.d)}" width="${bw}" height="${Math.max(0, H - pb - y(x.d))}" rx="4" fill="var(--neg)"><title>Despesas: ${fmt(x.d)}</title></rect>
      <text class="lbl" x="${cx}" y="${H - 14}" text-anchor="middle">${MESES_CURTOS[Number(mm) - 1]}</text>
      <text x="${cx}" y="${H - 1}" text-anchor="middle" font-size="9">${yy}</text>
    </g>`;
  });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Receitas e despesas por mês">${g}</svg>`;
  el.querySelectorAll("[data-ym]").forEach(n => n.addEventListener("click", () => { mesAtual = n.dataset.ym; render(); }));
}

function graficoDonut(el) {
  const por = {};
  doMes(mesAtual).filter(t => t.tipo === "despesa").forEach(t => (por[t.categoria] = (por[t.categoria] || 0) + t.valor));
  const itens = Object.entries(por).sort((a, b) => b[1] - a[1]);
  const total = itens.reduce((a, [, v]) => a + v, 0);
  if (!total) { el.innerHTML = `<p class="empty">Sem despesas neste mês.</p>`; return; }
  const R = 70, r = 46, C = 90;
  let ang = -Math.PI / 2, arcs = "";
  itens.forEach(([cat, v], i) => {
    const a = (v / total) * Math.PI * 2, a2 = ang + a - (itens.length > 1 ? 0.015 : 0);
    const big = a > Math.PI ? 1 : 0;
    const p = (rad, ang) => `${C + rad * Math.cos(ang)} ${C + rad * Math.sin(ang)}`;
    const path = itens.length === 1
      ? `M ${C} ${C - R} A ${R} ${R} 0 1 1 ${C - 0.01} ${C - R} L ${C - 0.01} ${C - r} A ${r} ${r} 0 1 0 ${C} ${C - r} Z`
      : `M ${p(R, ang)} A ${R} ${R} 0 ${big} 1 ${p(R, a2)} L ${p(r, a2)} A ${r} ${r} 0 ${big} 0 ${p(r, ang)} Z`;
    arcs += `<path d="${path}" fill="${CORES[i % CORES.length]}"><title>${esc(cat)}: ${fmt(v)}</title></path>`;
    ang += a;
  });
  arcs += `<text x="${C}" y="${C - 4}" text-anchor="middle" font-size="11">Total</text>
           <text x="${C}" y="${C + 14}" text-anchor="middle" font-size="15" style="fill:var(--text);font-weight:600">${esc(fmt(total))}</text>`;
  const legenda = itens.map(([cat, v], i) =>
    `<li><i class="sw" style="background:${CORES[i % CORES.length]}"></i><span>${esc(cat)}</span><span class="v">${fmt(v)}</span><span class="p">${Math.round((v / total) * 100)}%</span></li>`).join("");
  el.innerHTML = `<svg viewBox="0 0 180 180" width="180" height="180">${arcs}</svg><ul class="donut-legend">${legenda}</ul>`;
}

/* ---------- Render: Resumo ---------- */
function linhaProgresso(nome, gasto, limite, extra = "", f = fmt) {
  const pct = limite > 0 ? (gasto / limite) * 100 : 0;
  const cls = pct > 100 ? "over" : pct >= 85 ? "warn" : "";
  return `<div class="progress-row">
    <div class="progress-top"><span>${esc(nome)}</span><span class="v">${f(gasto)} / ${extra || f(limite)}</span></div>
    <div class="bar ${cls}"><i style="width:${Math.min(100, pct)}%"></i></div>
  </div>`;
}

/* ---------- Gráfico do euro (semana, mês, ano, 5 anos) ---------- */
// Histórico em fin/cambio-hist {pts: [[AAAA-MM-DD, taxa], ...]}: diário no último ano, semanal antes.
const HIST_KEY = "fin_cambio_hist";
let cambioHist = []; try { cambioHist = JSON.parse(LS.get(HIST_KEY) || "[]"); } catch (e) { cambioHist = []; }
let euroPeriodo = Number(LS.get("fin_euro_periodo")) || 30;
function juntarHist(pts) {
  const m = new Map(cambioHist.map(p => [p[0], p[1]]));
  pts.forEach(p => { if (p && p[0] && p[1] > 0) m.set(p[0], +p[1]); });
  cambioHist = [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  LS.set(HIST_KEY, JSON.stringify(cambioHist));
}
// Guardado como texto "AAAA-MM-DD:taxa,..." (a base de dados não aceita listas dentro de listas).
function lerHist(doc) {
  const p = doc && doc.pts;
  if (typeof p === "string") return p.split(",").map(x => { const [d, v] = x.split(":"); return [d, Number(v)]; });
  if (Array.isArray(p)) return p.map(x => Array.isArray(x) ? [x[0], Number(x[1])] : [x.d, Number(x.v)]);
  return [];
}
const histTexto = () => cambioHist.map(p => `${p[0]}:${p[1]}`).join(",");
function registarCotacaoHist(valor, quando) {
  const d = String(quando || hojeISO()).slice(0, 10); if (!(valor > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
  const antes = cambioHist.find(p => p[0] === d);
  if (antes && Math.abs(antes[1] - valor) < 0.00005) return;
  juntarHist([[d, +(+valor).toFixed(4)]]);
  if (nuvem.db && nuvem.pronta) nuvem.db.doc("fin/cambio-hist").set({ pts: histTexto() }).catch(e => registarErro("hist", e));
}
function renderEuro() {
  const graf = $("euro-graf"); if (!graf) return;
  document.querySelectorAll("#euro-periodos button").forEach(b => b.classList.toggle("on", Number(b.dataset.p) === euroPeriodo));
  const atual = cambio();
  $("euro-atual").textContent = fmtTaxa(atual);
  const desde = somarDias(hojeISO(), -euroPeriodo);
  let pts = cambioHist.filter(p => p[0] >= desde);
  const fonte = state.config.cambio || {};
  const hojeD = String(fonte.data || "").slice(0, 10) || hojeISO();
  if (atual > 0 && (!pts.length || pts[pts.length - 1][0] < hojeD)) pts = [...pts, [hojeD, atual]];
  else if (pts.length && pts[pts.length - 1][0] === hojeD) pts = [...pts.slice(0, -1), [hojeD, atual]];
  $("euro-nota").textContent = fonte.data ? `atualizado ${dataCurta(hojeD)}` : "";
  if (pts.length < 2) { graf.innerHTML = `<p class="muted small">Ainda sem histórico suficiente para este período.</p>`; $("euro-var").textContent = ""; $("euro-rodape").innerHTML = ""; return; }
  const ini = pts[0][1], fim = pts[pts.length - 1][1], pct = (fim / ini - 1) * 100;
  const nomes = { 7: "na semana", 30: "no mês", 365: "no ano", 1826: "em 5 anos" };
  // Euro mais barato = o salário em reais rende mais euros (bom para a família).
  $("euro-var").className = pct <= 0 ? "pos" : "neg";
  $("euro-var").textContent = `${pct > 0 ? "▲" : "▼"} ${Math.abs(pct).toFixed(2).replace(".", ",")}% ${nomes[euroPeriodo] || ""}`;
  const W = 600, H = 170, pad = { l: 8, r: 8, t: 22, b: 8 };
  const vs = pts.map(p => p[1]), mn = Math.min(...vs), mx = Math.max(...vs), rg = (mx - mn) || 0.01;
  const t0 = new Date(pts[0][0] + "T12:00:00").getTime(), t1 = new Date(pts[pts.length - 1][0] + "T12:00:00").getTime(), tr = (t1 - t0) || 1;
  const X = (d) => pad.l + (new Date(d + "T12:00:00").getTime() - t0) / tr * (W - pad.l - pad.r);
  const Y = (v) => pad.t + (1 - (v - mn) / rg) * (H - pad.t - pad.b);
  const linha = pts.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join("");
  const cor = pct <= 0 ? "var(--pos)" : "var(--neg)";
  const iMx = vs.indexOf(mx), iMn = vs.indexOf(mn);
  graf.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Cotação do euro em reais">
      <defs><linearGradient id="eg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${cor}" stop-opacity=".28"/><stop offset="1" stop-color="${cor}" stop-opacity="0"/></linearGradient></defs>
      <path d="${linha}L${X(pts[pts.length - 1][0]).toFixed(1)},${H - pad.b}L${pad.l},${H - pad.b}Z" fill="url(#eg)"/>
      <path d="${linha}" fill="none" stroke="${cor}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
      <line id="euro-cursor" x1="0" x2="0" y1="${pad.t}" y2="${H - pad.b}" stroke="var(--muted)" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" visibility="hidden"/>
    </svg><div class="euro-tip" id="euro-tip" hidden></div>`;
  $("euro-rodape").innerHTML = `<span>${dataCurta(pts[0][0])}</span><span>mín. ${fmtTaxa(mn)} · máx. ${fmtTaxa(mx)}</span><span>${dataCurta(pts[pts.length - 1][0])}</span>`;
  const svg = graf.querySelector("svg"), tip = $("euro-tip"), cur = $("euro-cursor");
  const mover = (e) => {
    const r = svg.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width * W;
    let best = 0; pts.forEach((p, i) => { if (Math.abs(X(p[0]) - x) < Math.abs(X(pts[best][0]) - x)) best = i; });
    const p = pts[best], px = X(p[0]);
    cur.setAttribute("x1", px); cur.setAttribute("x2", px); cur.setAttribute("visibility", "visible");
    tip.hidden = false; tip.style.left = Math.min(Math.max(px / W * r.width, 50), r.width - 50) + "px";
    tip.textContent = `${dataCurta(p[0])} · ${fmtTaxa(p[1])}`;
  };
  svg.addEventListener("pointermove", mover); svg.addEventListener("pointerdown", mover);
  svg.addEventListener("pointerleave", () => { tip.hidden = true; cur.setAttribute("visibility", "hidden"); });
}

function renderDashboard() {
  renderEuro();
  const lista = doMes(mesAtual);
  const r = soma(lista, "receita"), d = soma(lista, "despesa");
  $("kpi-receitas").textContent = fmt(r);
  $("kpi-despesas").textContent = fmt(d);
  const rOk = soma(lista.filter(t => t.pago), "receita"), dOk = soma(lista.filter(t => t.pago), "despesa");
  $("kpi-receitas-nota").textContent = r ? `${fmt(rOk)} recebido` : "";
  $("kpi-despesas-nota").textContent = d ? `${fmt(dOk)} pago` : "";
  const res = $("kpi-resultado");
  res.textContent = fmt(r - d); res.className = r - d >= 0 ? "pos" : "neg";
  const saldoEl = $("kpi-saldo");
  const hoje = hojeISO();
  if (temSaldoReal()) {
    if (fimDoMes(mesAtual) < hoje) { saldoEl.textContent = "—"; saldoEl.className = ""; $("kpi-saldo-nota").textContent = "mês passado"; }
    else { const s = saldoPrevisto(fimDoMes(mesAtual)); saldoEl.textContent = fmt(s); saldoEl.className = s >= 0 ? "pos" : "neg"; $("kpi-saldo-nota").textContent = "saldo real + pendentes até ao fim do mês"; }
  } else {
    const ini = state.config.saldoInicial;
    if (ini && ini.data && fimDoMes(mesAtual) < ini.data) { saldoEl.textContent = "—"; saldoEl.className = ""; $("kpi-saldo-nota").textContent = `antes do saldo inicial (${dataCurta(ini.data)})`; }
    else { const s = saldoAte(fimDoMes(mesAtual)); saldoEl.textContent = fmt(s); saldoEl.className = s >= 0 ? "pos" : "neg"; $("kpi-saldo-nota").textContent = "defina o saldo real no topo"; }
  }

  // A confirmar: atrasados + próximos 7 dias
  const lim = somarDias(hoje, 7);
  const conf = pendentesAte(lim);
  $("dash-confirmar").innerHTML = conf.length ? conf.map(t => itemMov(t, hoje)).join("") : `<li class="empty" style="display:block">Nada pendente para os próximos 7 dias. 🎉</li>`;

  $("aviso-backup").hidden = true;

  graficoBarras($("chart-barras"));
  graficoDonut($("chart-donut"));

  // Movimentos do mês
  const filtro = $("mov-filtro").value;
  const mov = lista.filter(t => filtro === "todos" || (filtro === "pagos" ? t.pago : !t.pago))
    .sort((a, b) => dataVenc(a).localeCompare(dataVenc(b)) || b.valor - a.valor);
  $("dash-vencimentos").innerHTML = mov.length ? mov.map(t => itemMov(t, hoje)).join("")
    : `<li class="empty" style="display:block">${filtro === "pendentes" ? "Tudo confirmado neste mês. ✅" : "Sem movimentos."}</li>`;

  // Metas
  $("dash-metas").innerHTML = state.metas.length
    ? state.metas.map(m => linhaProgresso(m.nome, progressoMeta(m).atual, m.alvo, "", (v) => fmtMoeda(v, m.moeda))).join("")
    : `<p class="empty">Nenhuma meta criada.</p>`;
}

function itemMov(t, hoje) {
  const dv = dataVenc(t), atras = !t.pago && dv < hoje, rec = t.tipo === "receita";
  return `<li class="${t.pago ? "pago" : ""} ${atras ? "atrasado" : ""}">
    <span class="due-day">${Number(dv.slice(8, 10))}<small>${MESES_CURTOS[Number(dv.slice(5, 7)) - 1]}</small></span>
    <span class="mov-desc" data-balao-t="${esc(t.id)}" role="button" tabindex="0">${esc(t.descricao)}<span class="cat">${esc(t.categoria)}${atras ? " · atrasado" : ""}${t.pago ? ` · ${rec ? "recebido" : "pago"} ${dataCurta(t.pagoEm).slice(0, 5)}` : ""}</span></span>
    <span class="v ${rec ? "pos" : "neg"}"><button class="valor-btn" data-ajustar="${esc(t.id)}" title="Ajustar valor">${rec ? "+" : "−"}${fmt(t.valor)}</button></span>
    <button class="chk ${t.pago ? "on" : ""}" data-confirmar="${esc(t.id)}" title="${t.pago ? "Desfazer confirmação" : rec ? "Confirmar recebimento" : "Confirmar pagamento"}">✓</button></li>`;
}

/* ---------- Barra fixa do saldo ---------- */
function renderSaldoBar() {
  const hoje = hojeISO(), el = $("saldo-real-valor"), pv = $("sb-previsto");
  $("sb-prev-label").textContent = `Previsto fim de ${MESES[Number(hoje.slice(5, 7)) - 1]}`;
  if (temSaldoReal()) {
    const sr = state.config.saldoReal, d0 = new Date(sr.data);
    el.textContent = fmt(sr.valor); el.className = "sb-valor " + (sr.valor >= 0 ? "pos" : "neg");
    const p = saldoPrevisto(fimDoMes(mesDe(hoje)));
    pv.textContent = fmt(p); pv.className = "sb-valor sb-sec " + (p >= 0 ? "pos" : "neg");
    $("saldo-real-nota").textContent = `Atualizado ${d0.toLocaleDateString("pt-PT")} ${d0.toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })} · cada ✓ atualiza o saldo`;
  } else {
    el.textContent = "—"; el.className = "sb-valor"; pv.textContent = "—"; pv.className = "sb-valor sb-sec";
    $("saldo-real-nota").textContent = "Diga quanto tem hoje na conta.";
  }
}

/* ---------- Conselheiro: insights do dia ---------- */
const DICAS = [
  "Faça a lista do mercado <strong>antes</strong> de sair de casa e não entre com fome — corta compras por impulso.",
  "Antes de qualquer compra grande que não estava prevista, <strong>espere 48 horas</strong>.",
  "Marcas brancas do supermercado costumam ser <strong>20–40% mais baratas</strong> para a mesma qualidade.",
  "Cozinhe em quantidade ao domingo: <strong>marmitas</strong> para a semana poupam tempo e dinheiro.",
  "Ligue a máquina de lavar e o forno no horário mais barato da tarifa, se for bi-horária.",
  "Ligue à operadora de internet e telemóvel e peça uma <strong>proposta de retenção</strong> — muitas vezes baixam o preço só por pedir.",
  "Verifique se tem direito à <strong>tarifa social de energia</strong>: pode baixar bastante a conta da luz.",
  "Cartões de crédito guardados na gaveta: <strong>nenhuma compra nova</strong> até estarem a zero.",
  "Fim de semana sem gastar: parque, praia fluvial, cinema em casa com pipocas feitas em casa.",
  "Cada pequena sobra vai para a reserva de emergência — primeiro a meta de <strong>1 mês de despesas</strong>, depois 3 a 6.",
  "Junte as saídas de carro: um percurso planeado gasta muito menos combustível do que três voltas.",
  "Peça fatura com o seu número fiscal em tudo (farmácia, escola, mercado): pode contar no <strong>imposto de renda</strong>.",
  "Pague primeiro as dívidas no dia 1, depois o resto: <strong>pagar-se a si e ao plano primeiro</strong>.",
  "Uma renda extra pequena e regular (vendas, freelas) cria a folga que o orçamento não tem.",
  "Revise as subscrições (streaming, apps, ginásio): cancele o que não usou no último mês.",
];

function calcularInsights() {
  const hoje = hojeISO(), amanha = somarDias(hoje, 1), mesH = mesDe(hoje);
  const ins = []; // { p: prioridade (maior = mais importante), tom: alto|medio|bom|info, ic, txt, acao }
  const add = (p, tom, ic, txt, acao = "") => ins.push({ p, tom, ic, txt, acao });
  const btnConf = (t) => `<button class="btn btn-sm" data-confirmar="${esc(t.id)}">${t.tipo === "receita" ? "Recebido ✓" : "Pago ✓"}</button>`;

  // 1) Saldo real
  if (!temSaldoReal()) add(100, "medio", "🏦", "Comece por dizer quanto tem hoje na conta. A partir daí eu vou acompanhando cada pagamento.", `<button class="btn btn-sm btn-primary" data-acao-cons="saldo">Atualizar saldo</button>`);
  else {
    const dias = Math.floor((Date.now() - Date.parse(state.config.saldoReal.data)) / 864e5);
    if (dias >= 7) add(55, "info", "🔄", `O saldo real foi atualizado há ${dias} dias. Confira com o banco para eu não me enganar.`, `<button class="btn btn-sm" data-acao-cons="saldo">Atualizar</button>`);
  }

  // 2) Atrasados
  const atras = pendentesAte(somarDias(hoje, -1));
  const atrDesp = atras.filter(t => t.tipo === "despesa"), atrRec = atras.filter(t => t.tipo === "receita");
  if (atrDesp.length) {
    const tot = atrDesp.reduce((a, t) => a + t.valor, 0);
    add(95, "alto", "⏰", atrDesp.length === 1 ? `<strong>${esc(atrDesp[0].descricao)}</strong> (${fmt(atrDesp[0].valor)}) venceu a ${dataCurta(dataVenc(atrDesp[0])).slice(0, 5)} e ainda não está confirmado. Já pagou?`
      : `Tem <strong>${atrDesp.length} pagamentos atrasados</strong> (${fmt(tot)}). Confirme os que já pagou para o saldo bater certo.`, atrDesp.length === 1 ? btnConf(atrDesp[0]) : `<button class="btn btn-sm" data-goto-pend>Ver</button>`);
  }
  if (atrRec.length) add(80, "medio", "💶", `${atrRec.length === 1 ? `<strong>${esc(atrRec[0].descricao)}</strong> (${fmt(atrRec[0].valor)}) devia ter entrado` : `${atrRec.length} recebimentos deviam ter entrado`}. Já caiu na conta?`, atrRec.length === 1 ? btnConf(atrRec[0]) : "");

  // 3) Hoje e amanhã
  const hojeL = state.transacoes.filter(t => !t.pago && dataVenc(t) === hoje);
  hojeL.slice(0, 2).forEach(t => add(90, t.tipo === "receita" ? "bom" : "medio", t.tipo === "receita" ? "💰" : "📅", `Hoje: ${t.tipo === "receita" ? "recebe" : "paga"} <strong>${esc(t.descricao)}</strong> — ${fmt(t.valor)}.`, btnConf(t)));
  const amL = state.transacoes.filter(t => !t.pago && dataVenc(t) === amanha);
  if (amL.length) add(70, "info", "🔔", `Amanhã: ${amL.slice(0, 3).map(t => `${esc(t.descricao)} ${t.tipo === "receita" ? "+" : "−"}${fmt(t.valor)}`).join(", ")}${amL.length > 3 ? "…" : ""}.`);

  // 4) Saldo previsto do mês e próximos meses
  if (temSaldoReal()) {
    const fim = saldoPrevisto(fimDoMes(mesH));
    if (fim < 0) {
      const varCat = ["Contas Casa", "Transporte"].map(c => [c, soma(doMes(mesH).filter(t => t.categoria === c && !t.pago), "despesa")]).sort((a, b) => b[1] - a[1])[0];
      add(92, "alto", "🚨", `Pelo plano, este mês fecha em <strong class="neg">${fmt(fim)}</strong>. Faltam ${fmt(-fim)} — ${varCat && varCat[1] ? `o mais fácil de cortar é ${esc(varCat[0])} (${fmt(varCat[1])} ainda por gastar)` : "adie uma despesa não essencial"}.`);
    } else if (fim < 100) add(60, "medio", "⚖️", `Este mês fecha com <strong>${fmt(fim)}</strong> de folga. Apertado: qualquer gasto extra tem de sair de outro lado.`);
    else {
      const sug = sugestaoAntecipar();
      if (sug) add(64, "bom", "🐦", sug.txt, sug.acao);
      else add(40, "bom", "✅", `Este mês deve fechar com <strong class="pos">${fmt(fim)}</strong>. Se sobrar, ponha na reserva.`);
    }
    for (let i = 1; i <= 6; i++) {
      const ym = somarMeses(mesH, i), v = saldoPrevisto(fimDoMes(ym));
      if (v < 0) { add(75, "medio", "📉", `Atenção a <strong>${nomeMes(ym)}</strong>: o saldo previsto fica em ${fmt(v)}. Ainda dá tempo de ajustar.`); break; }
    }
  }

  // 6) Dívidas e metas
  state.metas.filter(m => m.alvo > 0).forEach(m => {
    const p = progressoMeta(m), pct = p.atual / m.alvo, F = (v) => fmtMoeda(v, m.moeda);
    if (pct >= 1) add(50, "bom", "🏆", `<strong>${esc(m.nome)}</strong>: QUITADO! Parabéns — essa parcela agora pode ir para a próxima dívida.`);
    else if (p.quitacao) {
      const meses = (Number(p.quitacao.slice(0, 4)) - Number(hoje.slice(0, 4))) * 12 + Number(p.quitacao.slice(5, 7)) - Number(hoje.slice(5, 7));
      if (meses <= 2) add(58, "bom", "🎯", `<strong>${esc(m.nome)}</strong> fica quitado ${meses <= 0 ? "este mês" : `em ${meses} ${meses === 1 ? "mês" : "meses"}`}! Força, falta pouco (${F(m.alvo - p.atual)}).`);
    }
  });
  const prox = state.metas.filter(m => m.alvo > 0 && progressoMeta(m).quitacao).map(m => [m, progressoMeta(m).quitacao]).sort((a, b) => a[1].localeCompare(b[1]))[0];
  if (prox) add(35, "info", "🧭", `Próxima dívida a acabar: <strong>${esc(prox[0].nome)}</strong> em ${nomeMes(mesDe(prox[1]))}.`);

  // 7) Próximo salário
  const sal = state.transacoes.filter(t => t.tipo === "receita" && !t.pago && dataVenc(t) >= hoje && /sal[áa]rio/i.test(t.descricao)).sort((a, b) => dataVenc(a).localeCompare(dataVenc(b)))[0];
  if (sal && dataVenc(sal) !== hoje) {
    const d = Math.round((Date.parse(dataVenc(sal)) - Date.parse(hoje)) / 864e5);
    if (d <= 10) add(30, "info", "📆", `Faltam <strong>${d} ${d === 1 ? "dia" : "dias"}</strong> para o ${esc(sal.descricao)} (${sal.valorBRL ? fmtBRL(sal.valorBRL) + " ≈ " : ""}${fmt(sal.valor)}).`);
  }

  // 8) Câmbio
  const cAnt = Number(state.config.cambioAnterior?.valor), cAt = cambio();
  if (cAnt && Math.abs(cAt - cAnt) / cAnt >= 0.01) {
    const salBRL = state.transacoes.filter(t => t.valorBRL && t.tipo === "receita" && mesDe(t.data) === mesH).reduce((a, t) => a + t.valorBRL, 0);
    const dif = salBRL ? salBRL / cAnt - salBRL / cAt : 0;
    add(45, cAt > cAnt ? "medio" : "bom", "💱", `O euro está a ${fmtTaxa(cAt)} (antes ${fmtTaxa(cAnt)}). ${salBRL ? `O que recebe em reais rende <strong>${fmt(Math.abs(dif))} ${dif > 0 ? "a menos" : "a mais"}</strong> este mês.` : ""}`);
  }

  // 9) Análise de anomalias: gasto por categoria este mês vs. média dos 3 meses anteriores
  analiseCategorias(mesH).slice(0, 2).forEach(a => {
    if (a.tipo === "acima") add(a.pct >= 60 ? 82 : 66, a.pct >= 60 ? "alto" : "medio", "📊",
      `Este mês já gastou <strong>${a.pct}% a mais em ${esc(a.cat)}</strong> do que a sua média dos últimos 3 meses (${fmt(a.atual)} contra ${fmt(a.media)}).`,
      `<button class="btn btn-sm" data-goto-cat="${esc(a.cat)}">Ver</button>`);
    else add(28, "bom", "👏", `Boa! Em <strong>${esc(a.cat)}</strong> está a gastar ${a.pct}% menos do que a média dos últimos 3 meses.`);
  });

  // 10) Comprometimento da renda: contas fixas + faturas de cartão vs. receita prevista
  const cm = comprometimento(mesH), cmProx = comprometimento(somarMeses(mesH, 1));
  if (cm && cm.pct > 70) add(88, "alto", "🧮", `<strong>${cm.pct}% da sua receita</strong> deste mês já está comprometida com contas fixas e cartões (${fmt(cm.fixo)} de ${fmt(cm.receita)}). O recomendado é ficar abaixo de 70%.`, `<button class="btn btn-sm" data-cons-renda>Detalhe</button>`);
  else if (cmProx && cmProx.pct > 70) add(72, "medio", "🧮", `Em <strong>${nomeMes(cmProx.ym)}</strong>, contas fixas e cartões vão comprometer ${cmProx.pct}% da receita prevista. Evite novas compras parceladas.`, `<button class="btn btn-sm" data-cons-renda="${cmProx.ym}">Detalhe</button>`);
  else if (cm && cm.pct <= 50) add(26, "bom", "🧮", `Só ${cm.pct}% da receita deste mês está presa a contas fixas e cartões. Há espaço para poupar.`);

  // 11) Cópia de segurança
  const ub = state.config.ultimoBackup, dB = ub ? Math.floor((Date.parse(hoje) - Date.parse(ub)) / 864e5) : null;
  if (dB === null || dB >= 14) add(dB === null ? 68 : 52, "medio", "💾", `${dB === null ? "Ainda não fez nenhuma cópia de segurança" : `Última cópia de segurança há ${dB} dias`}. Os dados ficam só neste aparelho: uma cópia protege-os se trocar de telemóvel.`, `<button class="btn btn-sm" data-backup>Exportar</button>`);

  ins.sort((a, b) => b.p - a.p);
  // nota de saúde
  const altos = ins.filter(i => i.tom === "alto").length, medios = ins.filter(i => i.tom === "medio").length;
  const score = altos ? ["critico", "Precisa de atenção"] : medios >= 2 ? ["atencao", "Apertado mas no plano"] : ["bom", "No caminho certo"];
  return { ins, score };
}

/* ---------- Análises do conselheiro ---------- */
const CAT_IGNORAR = /^(cart[ãa]o de cr[ée]dito|investimento|transfer)/i;
// Gasto por categoria num mês: despesas normais (sem as faturas) + compras no cartão pelo mês da compra (parcela mensal).
function gastoPorCategoria(ym) {
  const m = {};
  state.transacoes.filter(t => t.tipo === "despesa" && t.origem !== "fatura" && mesDe(t.data) === ym && !CAT_IGNORAR.test(t.categoria))
    .forEach(t => { m[t.categoria] = (m[t.categoria] || 0) + t.valor; });
  (state.gastosCartao || []).forEach(g => {
    if (ehBeneficio(state.cartoes.find(c => c.id === g.cartaoId))) return; // benefícios ficam fora do orçamento
    const n = Math.max(1, Number(g.parcelas) || 1), k = (Number(ym.slice(0, 4)) - Number(g.data.slice(0, 4))) * 12 + Number(ym.slice(5, 7)) - Number(g.data.slice(5, 7));
    if (k >= 0 && k < n && !CAT_IGNORAR.test(g.categoria)) m[g.categoria] = (m[g.categoria] || 0) + g.valor / n;
  });
  return m;
}
function analiseCategorias(ym) {
  const atual = gastoPorCategoria(ym), ant = [1, 2, 3].map(i => gastoPorCategoria(somarMeses(ym, -i)));
  const res = [];
  for (const cat of new Set([...Object.keys(atual), ...ant.flatMap(o => Object.keys(o))])) {
    const meses = ant.filter(o => o[cat] > 0); if (meses.length < 2) continue; // precisa de histórico
    const media = ant.reduce((a, o) => a + (o[cat] || 0), 0) / 3, v = atual[cat] || 0;
    if (media < 20) continue;
    const pct = Math.round((v / media - 1) * 100);
    if (pct >= 25 && v - media >= 15) res.push({ tipo: "acima", cat, pct, atual: v, media });
    else if (pct <= -25 && ym < mesDe(hojeISO())) res.push({ tipo: "abaixo", cat, pct: -pct, atual: v, media });
  }
  return res.sort((a, b) => (b.tipo === "acima") - (a.tipo === "acima") || (b.atual - b.media) - (a.atual - a.media));
}
// Contas fixas (lançamentos que se repetem) + faturas de cartão do mês, contra a receita prevista do mês.
function comprometimento(ym) {
  const doM = state.transacoes.filter(t => mesDe(t.data) === ym);
  const receita = soma(doM, "receita"); if (receita <= 0) return null;
  const fixas = doM.filter(t => t.tipo === "despesa" && t.serieId && t.origem !== "fatura"), faturas = doM.filter(t => t.origem === "fatura" || t.origem === "antecipacao");
  const fixo = soma(fixas) + soma(faturas);
  return { ym, receita, fixo, fixas: soma(fixas), faturas: soma(faturas), pct: Math.round(fixo / receita * 100), itens: [...fixas, ...faturas].sort((a, b) => b.valor - a.valor) };
}
function detalheRenda(ym) {
  const c = comprometimento(ym || mesDe(hojeISO())); if (!c) return;
  abrirModal({ titulo: "Renda comprometida", sub: `${nomeMes(c.ym)} · recomendado: abaixo de 70%`, ok: "Fechar", onOk: () => true,
    campos: `<div class="renda-barra"><i style="width:${Math.min(100, c.pct)}%" class="${c.pct > 70 ? "neg" : c.pct > 50 ? "warn" : "pos"}"></i><b style="left:70%"></b></div>
      <p style="margin:6px 0 12px"><strong>${c.pct}%</strong> da receita prevista (${fmt(c.receita)}) vai para contas fixas (${fmt(c.fixas)}) e faturas de cartão (${fmt(c.faturas)}). Sobram ${fmt(c.receita - c.fixo)} para o dia a dia.</p>
      <table><tbody>${c.itens.slice(0, 8).map(t => `<tr><td>${esc(t.descricao)}</td><td class="num">${fmt(t.valor)}</td><td class="num muted">${Math.round(t.valor / c.receita * 100)}%</td></tr>`).join("")}</tbody></table>
      ${c.itens.length > 8 ? `<p class="muted small">e mais ${c.itens.length - 8}…</p>` : ""}` });
  $("modal-cancelar").hidden = true;
}

/* ---------- Zuli, o conselheiro: um passarinho tirado do logo Z (a crista são os traços do Z) ---------- */
const NOME_CONSELHEIRO = "Zuli";
function mascote(humor = "normal") {
  const olhos = humor === "feliz"
    ? `<path d="M33 45 q6 -7 12 0" fill="none" stroke="#1f1629" stroke-width="3.2" stroke-linecap="round"/><path d="M55 45 q6 -7 12 0" fill="none" stroke="#1f1629" stroke-width="3.2" stroke-linecap="round"/>`
    : `<circle cx="39" cy="45" r="8" fill="#fff"/><circle cx="61" cy="45" r="8" fill="#fff"/><circle cx="${humor === "alerta" ? 39 : 40.5}" cy="${humor === "alerta" ? 45.5 : 46}" r="4" fill="#1f1629"/><circle cx="${humor === "alerta" ? 61 : 62.5}" cy="${humor === "alerta" ? 45.5 : 46}" r="4" fill="#1f1629"/><circle cx="41.5" cy="44" r="1.3" fill="#fff"/><circle cx="63.5" cy="44" r="1.3" fill="#fff"/>`;
  const sobr = humor === "alerta" ? `<path d="M31 37 L44 32" stroke="#1f1629" stroke-width="3" stroke-linecap="round"/><path d="M69 37 L56 32" stroke="#1f1629" stroke-width="3" stroke-linecap="round"/>` : "";
  const bico = humor === "alerta" ? `<ellipse cx="50" cy="57" rx="5" ry="4" fill="#f2bb5c"/>` : `<path d="M44 53 L56 53 L50 60 Z" fill="#f2bb5c"/>`;
  return `<svg class="zuli" viewBox="0 0 100 100" aria-hidden="true">
  <path d="M38 14 L41 8 Q52 5 63 6 L64 11 Q52 11 41 16 Z" fill="var(--z-crista,#9a4cf0)"/><path d="M44 20 L48 13 Q57 11 66 13 L66 18 Q57 18 48 22 Z" fill="var(--z-crista2,#b57cf5)"/>
  <ellipse cx="50" cy="56" rx="35" ry="33" fill="var(--z-corpo,#6a12c4)"/><ellipse cx="50" cy="46" rx="33" ry="25" fill="var(--z-luz,#7a22d6)" opacity=".55"/>
  <ellipse cx="17" cy="62" rx="7" ry="13" fill="var(--z-asa,#5a0fb5)" transform="rotate(18 17 62)"/><ellipse cx="83" cy="62" rx="7" ry="13" fill="var(--z-asa,#5a0fb5)" transform="rotate(-18 83 62)"/>
  <ellipse cx="50" cy="71" rx="20" ry="15" fill="var(--z-barriga,#f3eaff)"/><path d="M41 65 L58 65 L45 77 L59 77" fill="none" stroke="var(--z-corpo,#6a12c4)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
  ${sobr}${olhos}${bico}<path d="M41 88 v5 M38 93 h7 M59 88 v5 M56 93 h7" stroke="#f2bb5c" stroke-width="2.6" stroke-linecap="round"/></svg>`;
}

/* ---------- Notícias do Zuli: títulos de economia da região da moeda (noticias.json, gerado pelo GitHub Actions) ---------- */
const REGIAO_MOEDA = { EUR: "pt", GBP: "pt", BRL: "br", USD: "br" };
const NOT_KEY = "zf_noticias";
let noticiasCarregando = false;
function haQuanto(iso) {
  if (!iso) return ""; const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return min < 60 ? `há ${min || 1} min` : min < 60 * 24 ? `há ${Math.round(min / 60)} h` : new Date(iso).toLocaleDateString("pt-PT", { day: "numeric", month: "short" });
}
function desenharNoticias(dados) {
  const el = $("cons-noticias"), reg = dados && dados.regioes && dados.regioes[REGIAO_MOEDA[MOEDA] || "pt"];
  const itens = (window.ZF_LANG && window.ZF_LANG !== "pt") ? [] : (reg && reg.itens || []).slice(0, 3); // só há notícias em português
  el.hidden = !itens.length; if (!itens.length) return;
  el.innerHTML = `<div class="cn-head">📰 Notícias de economia · ${esc(reg.nome)}</div>` + itens.map(n =>
    `<a class="cn-item" href="${esc(n.l)}" target="_blank" rel="noopener noreferrer"><span>${esc(n.t)}</span><small>${esc(n.f)}${n.d ? " · " + haQuanto(n.d) : ""}</small></a>`).join("");
}
async function carregarNoticias() {
  let cache = null; try { cache = JSON.parse(LS.get(NOT_KEY) || "null"); } catch (e) {}
  desenharNoticias(cache && cache.dados);
  if (noticiasCarregando || (cache && Date.now() - cache.em < 60 * 60 * 1000)) return;
  noticiasCarregando = true;
  try {
    const r = await fetch((NATIVO || BETA ? SITE : "") + "noticias.json?t=" + Date.now(), { cache: "no-store" });
    if (r.ok) { const dados = await r.json(); LS.set(NOT_KEY, JSON.stringify({ em: Date.now(), dados })); desenharNoticias(dados); }
  } catch (e) {} finally { noticiasCarregando = false; }
}

let consMostrarTodos = false;
const CONS_KEY = "fin_conselheiro_fechado";
function renderConselheiro() {
  const h = new Date().getHours();
  const nome = state.config.nome || "";
  $("cons-saudacao").textContent = `${h < 12 ? "Bom dia" : h < 19 ? "Boa tarde" : "Boa noite"}${nome ? ", " + nome : ""}!`;
  $("cons-sub").textContent = `${NOME_CONSELHEIRO}, o seu conselheiro · ` + new Date().toLocaleDateString("pt-PT", { weekday: "long", day: "numeric", month: "long" });
  const { ins, score } = calcularInsights();
  const sc = $("cons-score"); sc.className = "cons-score " + score[0]; sc.textContent = score[1];
  const humor = score[0] === "critico" ? "alerta" : score[0] === "bom" ? "feliz" : "normal";
  if ($("cons-avatar").dataset.humor !== humor) { $("cons-avatar").innerHTML = mascote(humor); $("cons-avatar").dataset.humor = humor; $("cons-mini").innerHTML = mascote(humor); }
  carregarNoticias();
  const cm = comprometimento(mesDe(hojeISO())), rd = $("cons-renda");
  rd.hidden = !cm || cm.fixo <= 0;
  if (cm && cm.fixo > 0) rd.innerHTML = `<span>Renda comprometida</span><div class="renda-barra"><i style="width:${Math.min(100, cm.pct)}%" class="${cm.pct > 70 ? "neg" : cm.pct > 50 ? "warn" : "pos"}"></i><b style="left:70%"></b></div><strong class="${cm.pct > 70 ? "neg" : ""}">${cm.pct}%</strong>`;
  const lista = consMostrarTodos ? ins : ins.slice(0, 1);
  $("cons-lista").innerHTML = lista.map(i => `<li class="${i.tom}"><span class="ic">${i.ic}</span><span>${i.txt}</span>${i.acao ? `<span class="acao">${i.acao}</span>` : ""}</li>`).join("")
    || `<li class="bom"><span class="ic">🌱</span><span>Tudo em dia. Bom trabalho!</span></li>`;
  $("cons-mais").textContent = consMostrarTodos ? "Ver menos" : ins.length > 1 ? `Ver mais ${ins.length - 1} + dica do dia` : "Dica do dia";
  const doy = Math.floor((Date.parse(hojeISO()) - Date.parse(hojeISO().slice(0, 4) + "-01-01")) / 864e5);
  $("cons-dica").innerHTML = `💡 <strong>Dica do dia:</strong> ${DICAS[doy % DICAS.length]}`;
  $("cons-dica").hidden = !consMostrarTodos;
  const alertas = ins.filter(i => i.tom === "alto" || i.tom === "medio");
  const badge = $("cons-badge");
  badge.hidden = !alertas.length; badge.textContent = alertas.length;
  badge.className = "cons-badge" + (ins.some(i => i.tom === "alto") ? "" : " medio");
  $("cons-fab").classList.toggle("fechado", LS.get(CONS_KEY) === hojeISO());
}
function alternarConselheiro(abrir) {
  const fechado = $("cons-fab").classList.contains("fechado");
  const abre = abrir ?? fechado;
  if (abre) LS.del(CONS_KEY); else { LS.set(CONS_KEY, hojeISO()); consMostrarTodos = false; }
  renderConselheiro();
}


/* ---------- Render: Lançamentos ---------- */
function renderLancamentos() {
  const cats = categorias();
  $("lista-categorias").innerHTML = cats.map(c => `<option value="${esc(c)}">`).join("");
  const selCat = $("filtro-categoria"), atual = selCat.value;
  selCat.innerHTML = `<option value="">Todas as categorias</option>` + cats.map(c => `<option${c === atual ? " selected" : ""}>${esc(c)}</option>`).join("");

  const periodo = $("filtro-periodo").value, tipo = $("filtro-tipo").value, cat = selCat.value;
  const busca = $("filtro-busca").value.trim().toLowerCase();
  const status = $("filtro-status").value;
  const lista = state.transacoes.filter(t =>
    (periodo === "todos" || mesDe(t.data) === mesAtual) &&
    (!tipo || t.tipo === tipo) && (!cat || t.categoria === cat) &&
    (!status || (status === "pago" ? t.pago : !t.pago)) &&
    (!busca || `${t.descricao} ${t.categoria} ${t.nota}`.toLowerCase().includes(busca))
  ).sort((a, b) => dataVenc(a).localeCompare(dataVenc(b)) || (a.tipo === b.tipo ? 0 : a.tipo === "receita" ? -1 : 1) || a.descricao.localeCompare(b.descricao, "pt"));

  $("lista-transacoes").innerHTML = lista.length ? lista.map(t => `
    <tr class="${t.pago ? "pago" : ""}">
      <td><button class="chk ${t.pago ? "on" : ""}" data-confirmar="${esc(t.id)}" title="${t.pago ? "Desfazer confirmação" : "Confirmar"}">✓</button></td>
      <td>${dataCurta(dataVenc(t))}${t.vencimento ? `<span class="sub">vencimento</span>` : ""}${t.pago ? `<span class="sub pos">${t.tipo === "receita" ? "recebido" : "pago"} ${dataCurta(t.pagoEm)}</span>` : ""}</td>
      <td><span class="mov-desc" data-balao-t="${esc(t.id)}" role="button" tabindex="0">${esc(t.descricao)}</span>${t.serieId ? ' <span title="Recorrente">🔄</span>' : ""}${t.valorBRL ? `<span class="sub">${fmtBRL(t.valorBRL)}${t.nota && !t.nota.startsWith("R$") ? " · " + esc(t.nota) : ""}</span>` : t.nota ? `<span class="sub">${esc(t.nota)}</span>` : ""}</td>
      <td><span class="tag">${esc(t.categoria)}</span></td>
      <td class="num ${t.tipo === "receita" ? "pos" : "neg"}"><button class="valor-btn" data-ajustar="${esc(t.id)}" title="Ajustar valor">${t.tipo === "receita" ? "+" : "−"}${fmt(t.valor)}</button></td>
      <td class="actions">
        <button class="icon-btn" data-acao="editar" data-id="${esc(t.id)}" title="Editar">✏️</button>
        <button class="icon-btn" data-acao="remover" data-id="${esc(t.id)}" title="Remover">🗑️</button>
      </td>
    </tr>`).join("") : `<tr><td colspan="6" class="empty">Nenhum lançamento encontrado.</td></tr>`;

  const total = lista.reduce((a, t) => a + sinal(t), 0);
  $("lista-resumo").textContent = `${lista.length} lançamento(s) · ${lista.filter(t => t.pago).length} confirmado(s)`;
  const tot = $("lista-total");
  tot.textContent = fmt(total); tot.className = `num ${total >= 0 ? "pos" : "neg"}`;
}

function limparForm() {
  $("form-transacao").reset();
  $("f-data").value = mesDe(hojeISO()) === mesAtual ? hojeISO() : `${mesAtual}-01`;
  editandoId = null;
  $("btn-salvar").textContent = "Adicionar";
  $("form-titulo").textContent = "Novo lançamento";
  $("btn-cancelar").hidden = true;
  $("f-recorrente").disabled = false;
  $("f-serie-wrap").hidden = true;
  $("f-moeda").value = "EUR"; atualizarConv(); atualizarPagoWrap();
}
function atualizarPagoWrap() {
  const d = $("f-data").value, mostra = !editandoId && !!d && d <= hojeISO();
  $("f-pago-wrap").hidden = !mostra;
  if (mostra && !atualizarPagoWrap._mexeu) $("f-pago").checked = true;
}
function atualizarConv() {
  const v = Number($("f-valor").value);
  $("f-conv").textContent = $("f-moeda").value === "BRL" && v > 0 ? `≈ ${fmt(paraEUR(v))} (1 € = ${fmtTaxa(cambio())})` : "";
}

function editarTransacao(id) {
  const t = state.transacoes.find(x => x.id === id);
  if (!t) return;
  if (t.origem === "fatura") { balaoCartao(t.cartaoId, t.faturaMes, document.body); return; }
  document.querySelector(`input[name="tipo"][value="${t.tipo}"]`).checked = true;
  $("f-data").value = t.data; $("f-pago-wrap").hidden = true;
  $("f-descricao").value = t.descricao;
  $("f-categoria").value = t.categoria;
  $("f-moeda").value = t.valorBRL ? "BRL" : "EUR";
  $("f-valor").value = t.valorBRL || t.valor;
  atualizarConv();
  $("f-vencimento").value = t.vencimento || "";
  $("f-recorrente").checked = false;
  $("f-recorrente").disabled = true;
  const proximos = t.serieId ? state.transacoes.filter(x => x.serieId === t.serieId && x.data > t.data && !x.pago && x.data.slice(8) === t.data.slice(8)).length : 0;
  $("f-serie-wrap").hidden = !proximos; $("f-serie").checked = true;
  if (proximos) $("f-serie-wrap").lastChild.textContent = ` Aplicar também aos próximos ${proximos} desta série (valor, descrição, categoria e vencimento)`;
  editandoId = id;
  $("btn-salvar").textContent = "Guardar alterações";
  $("form-titulo").textContent = "Editar lançamento";
  $("btn-cancelar").hidden = false;
  abrirPainel("card-lancamento");
}

function guardarTransacao(e) {
  e.preventDefault();
  const base = normalizarTransacao({
    id: editandoId || uid(),
    data: $("f-data").value,
    descricao: $("f-descricao").value,
    categoria: $("f-categoria").value,
    tipo: document.querySelector('input[name="tipo"]:checked').value,
    valor: $("f-moeda").value === "BRL" ? paraEUR(Number($("f-valor").value)) : $("f-valor").value,
    valorBRL: $("f-moeda").value === "BRL" ? $("f-valor").value : null,
    vencimento: $("f-vencimento").value || null,
  });
  if (!base.data || !base.descricao || !(base.valor > 0)) { toast("Preencha data, descrição e um valor maior que zero."); return; }
  const jaPago = !editandoId && $("f-pago").checked && base.data <= hojeISO();
  const marcarPago = (t) => { t.pago = true; t.pagoEm = t.data; if (temSaldoReal()) state.config.saldoReal.valor = r2(state.config.saldoReal.valor + sinal(t)); };

  if (editandoId) {
    const i = state.transacoes.findIndex(t => t.id === editandoId);
    const orig = state.transacoes[i];
    if (i !== -1) state.transacoes[i] = { ...orig, ...base, serieId: orig.serieId, nota: base.valorBRL ? orig.nota : (orig.nota || "").replace(/^R\$.*$/, ""), origem: orig.origem, pago: orig.pago, pagoEm: orig.pagoEm, valorPrevisto: orig.valorPrevisto };
    let n = 0;
    if (orig.serieId && !$("f-serie-wrap").hidden && $("f-serie").checked) {
      state.transacoes.forEach(x => {
        if (x.serieId === orig.serieId && x.data > orig.data && !x.pago && x.data.slice(8) === orig.data.slice(8)) {
          Object.assign(x, { descricao: base.descricao, categoria: base.categoria, tipo: base.tipo, valor: base.valor, valorBRL: base.valorBRL, vencimento: base.vencimento }); n++;
        }
      });
    }
    toast(n ? `Lançamento e mais ${n} da série atualizados.` : "Lançamento atualizado.");
  } else if ($("f-recorrente").checked) {
    const serieId = uid();
    for (let i = 0; i < 12; i++) { const t = { ...base, id: uid(), serieId, data: somarMesesData(base.data, i) }; if (i === 0 && jaPago) marcarPago(t); state.transacoes.push(t); }
    toast("Criados 12 lançamentos mensais." + (jaPago ? " O primeiro já conta como pago." : ""));
  } else {
    if (jaPago) marcarPago(base);
    state.transacoes.push(base);
    toast(jaPago ? (base.tipo === "receita" ? "Recebimento registado — saldo real atualizado." : "Pagamento registado — saldo real atualizado.") : "Lançamento adicionado.");
  }
  mesAtual = mesDe(base.data);
  salvar(); limparForm(); fecharPainel(); render();
}

async function removerTransacao(id) {
  const t = state.transacoes.find(x => x.id === id);
  if (!t) return;
  if (t.origem === "antecipacao") { desfazerAntecipacao(t); return; }
  if (t.serieId) {
    const futuros = state.transacoes.filter(x => x.serieId === t.serieId && x.data >= t.data);
    if (futuros.length > 1 && await perguntar(`Este lançamento repete-se. Remover também os ${futuros.length - 1} seguintes?`, "Este e os seguintes", "Só este")) {
      const ids = new Set(futuros.map(x => x.id));
      state.transacoes = state.transacoes.filter(x => !ids.has(x.id));
      salvar(); render(); toast(`${ids.size} lançamentos removidos.`); return;
    }
  }
  if (!await perguntar(`Remover "${t.descricao}" (${fmt(t.valor)})?`, "Remover")) return;
  state.transacoes = state.transacoes.filter(x => x.id !== id);
  salvar(); render(); toast("Lançamento removido.");
}

/* ---------- Render: Metas ---------- */
/* Financiamento (ex.: consignado descontado no salário): tabela de amortização com antecipações. */
function simularFinanciamento(m, comAntecipacoes = true) {
  const i = (m.taxa || 0) / 100, rows = [];
  let bal = m.alvo, juros = 0, d = m.primeiraParcela || `${mesDe(hojeISO())}-01`;
  const ext = {};
  if (comAntecipacoes) {
    (m.antecipacoes || []).forEach(a => { const k = mesDe(a.data); ext[k] = (ext[k] || 0) + a.valor; });
    // amortizações extra lançadas no orçamento (descrição começa pelo vínculo)
    const v = (m.vinculo || "").trim().toLowerCase();
    if (v) state.transacoes.filter(t => t.tipo === "despesa" && t.descricao.toLowerCase().startsWith(v)).forEach(t => {
      const k = mesDe(t.data); ext[k] = (ext[k] || 0) + (m.moeda === "BRL" ? (t.valorBRL || r2(t.valor * cambio())) : t.valor);
    });
  }
  for (let n = 0; n < 600 && bal > 0.01 && m.parcela > 0 && (n < 240 || bal < m.alvo * 3); n++) {
    const j = r2(bal * i); juros += j; bal += j;
    const p = Math.min(m.parcela, bal); bal -= p;
    const e = Math.min(ext[mesDe(d)] || 0, bal); bal -= e;
    rows.push({ data: d, parcela: r2(p), extra: r2(e), juros: j, saldo: r2(Math.max(0, bal)) });
    d = somarMesesData(d, 1);
  }
  return { rows, juros: r2(juros), quitacao: rows.length ? rows[rows.length - 1].data : null, termina: bal <= 0.01 };
}
function progressoFinanciamento(m) {
  const hoje = hojeISO(), sim = simularFinanciamento(m), base = simularFinanciamento(m, false);
  const passados = sim.rows.filter(r => r.data <= hoje);
  const saldoHoje = passados.length ? passados[passados.length - 1].saldo : m.alvo;
  const atual = r2(m.alvo - saldoHoje);
  return { atual, plano: [], quitacao: sim.termina ? sim.quitacao : null, programado: r2(saldoHoje), ligados: 0, falta: 0, sim, base, saldoHoje };
}

/* Meta ligada a lançamentos: o progresso vem das despesas cuja descrição começa pelo "vínculo". */
function emMoedaMeta(t, m) { return m.moeda === "BRL" ? (t.valorBRL || r2(t.valor * cambio())) : t.valor; }
function progressoMeta(m) {
  if (m.tipo === "financiamento") return progressoFinanciamento(m);
  const hoje = hojeISO();
  const v = (m.vinculo || "").trim().toLowerCase();
  const lig = v ? state.transacoes.filter(t => t.tipo === "despesa" && t.descricao.toLowerCase().startsWith(v)).sort((a, b) => a.data.localeCompare(b.data)) : [];
  const pagoLig = lig.filter(t => t.pago).reduce((a, t) => a + emMoedaMeta(t, m), 0);
  const atual = (m.atual || 0) + pagoLig;
  let acum = atual, quitacao = null;
  const plano = lig.filter(t => !t.pago).map(t => {
    const val = emMoedaMeta(t, m); acum += val;
    const resto = Math.max(0, m.alvo - acum);
    if (!quitacao && acum >= m.alvo - Math.max(1, m.alvo * 0.0005)) quitacao = t.data; // tolerância para arredondamentos de câmbio
    return { t, val, resto };
  });
  const programado = acum - atual;
  return { atual, plano, quitacao, programado, ligados: lig.length, falta: Math.max(0, m.alvo - acum) };
}

function renderMetas() {
  const hoje = hojeISO();
  renderProgressoPlanos(); renderRumo(); renderInvestir();
  $("metas-lista").innerHTML = state.metas.map(m => {
    if (m.tipo === "financiamento") return cardFinanciamento(m);
    const F = (v) => fmtMoeda(v, m.moeda);
    const p = progressoMeta(m);
    const pct = m.alvo ? Math.min(100, (p.atual / m.alvo) * 100) : 0;
    const pctProg = m.alvo ? Math.min(100 - pct, (p.programado / m.alvo) * 100) : 0;
    let linhas = "";
    if (!m.alvo) linhas += `<div class="row"><span class="warn-txt">Defina o valor total (✏️) para acompanhar esta meta.</span></div>`;
    if (m.vinculo) {
      linhas += `<div class="row"><span>Ligada aos lançamentos "${esc(m.vinculo)}"</span><span>${p.ligados} pagamento(s)</span></div>`;
      if (m.alvo) linhas += p.quitacao
        ? `<div class="row"><span>Quitação prevista</span><strong class="pos">${nomeMes(mesDe(p.quitacao))}</strong></div>`
        : `<div class="row"><span>Sem pagamentos suficientes programados</span><span class="neg">faltam ${F(p.falta)}</span></div>`;
    } else if (m.prazo && p.atual < m.alvo) {
      const meses = Math.max(1, (Number(m.prazo.slice(0, 4)) - Number(hoje.slice(0, 4))) * 12 + Number(m.prazo.slice(5, 7)) - Number(hoje.slice(5, 7)));
      linhas += `<div class="row"><span>${m.prazo < hoje ? `<span class="neg">Prazo ultrapassado</span>` : `≈ ${F((m.alvo - p.atual) / meses)} por mês até ${dataCurta(m.prazo)}`}</span></div>`;
    }
    if (m.moeda === "BRL" && m.alvo) linhas += `<div class="row"><span>Em falta ≈ ${fmt(paraEUR(Math.max(0, m.alvo - p.atual)))} ao câmbio de hoje</span></div>`;
    const tabela = p.plano.length ? `<details class="plano"><summary>Ver plano de pagamento (${p.plano.length})</summary>
      <table><thead><tr><th>Mês</th><th class="num">Pagamento</th><th class="num">Fica a dever</th></tr></thead><tbody>
      ${p.plano.map(x => `<tr${x.t.data === p.quitacao ? ' class="quit"' : ""}><td>${MESES_CURTOS[Number(x.t.data.slice(5, 7)) - 1]} ${x.t.data.slice(0, 4)}</td>
        <td class="num">${F(x.val)}${m.moeda === "BRL" && !x.t.valorBRL ? `<span class="sub">${fmt(x.t.valor)}</span>` : ""}</td><td class="num">${F(x.resto)}</td></tr>`).join("")}
      </tbody></table></details>` : "";
    return `<div class="card meta-card">
      <div class="card-head"><h3>${esc(m.nome)}</h3>
        <span><button class="icon-btn" data-editar-meta="${esc(m.id)}" title="Editar">✏️</button><button class="icon-btn" data-remover-meta="${esc(m.id)}" title="Remover">🗑️</button></span></div>
      <div class="big">${F(p.atual)} <span class="muted" style="font-size:15px;font-weight:400">pagos de ${F(m.alvo)}</span></div>
      <div class="bar stack"><i style="width:${pct}%"></i><i class="prog" style="width:${pctProg}%"></i></div>
      <div class="row"><span>${Math.round(pct)}% pago${p.programado ? ` · ${Math.round(pctProg)}% programado` : ""}</span><span>Faltam ${F(Math.max(0, m.alvo - p.atual))}</span></div>
      ${linhas}
      ${m.nota ? `<p class="muted small">${esc(m.nota)}</p>` : ""}
      ${tabela}
      <form class="add" data-aporte="${esc(m.id)}"><input type="number" step="0.01" placeholder="Pagamento extra ${SIMB()}" required><button class="btn btn-sm" type="submit">+ Registar</button></form>
    </div>`;
  }).join("") || `<div class="card"><p class="empty">Crie a sua primeira meta abaixo — ex.: fundo de emergência ou quitar um crédito.</p></div>`;
}

/* ---------- Rumo a 2032 ---------- */
const HORIZONTE = "2045-12";   // fim do gráfico
const META_LIVRE = (new Date().getFullYear() + 5) + "-12";  // objetivo: sem dívidas em 5 anos
function emEUR(v, moeda) { return moeda === "BRL" ? paraEUR(v) : v; }
function dividasRumo() {
  const hoje = hojeISO(), out = [];
  // séries/lançamentos de crédito ainda pendentes (exceto financiamentos tratados por metas)
  const grupos = {};
  const fins = state.metas.filter(m => m.tipo === "financiamento");
  const nomesFin = fins.map(m => m.nome.replace(/^(Antecipar|Quitar) /i, "").toLowerCase());
  const vincFin = fins.map(m => (m.vinculo || "").toLowerCase()).filter(Boolean);
  state.transacoes.filter(t => t.categoria === "Crédito" && t.tipo === "despesa" && !t.pago && t.data >= `${mesDe(hoje)}-01`
    && !nomesFin.includes(t.descricao.toLowerCase()) && !vincFin.some(v => t.descricao.toLowerCase().startsWith(v))).forEach(t => {
    const k = t.descricao.replace(/ —.*$/, "");
    (grupos[k] = grupos[k] || []).push(t);
  });
  Object.entries(grupos).forEach(([nome, l]) => {
    l.sort((a, b) => a.data.localeCompare(b.data));
    const fim = mesDe(l[l.length - 1].data);
    out.push({ nome, fim, parcela: l[l.length - 1].valor, restante: l.reduce((a, t) => a + t.valor, 0), aberto: fim >= HORIZONTE, tarde: fim > META_LIVRE, porMes: (ym) => l.filter(t => mesDe(t.data) > ym).reduce((a, t) => a + t.valor, 0) });
  });
  state.metas.forEach(m => {
    if (m.tipo === "financiamento" && m.parcela > 0) {
      const p = progressoFinanciamento(m), fim = p.quitacao ? mesDe(p.quitacao) : HORIZONTE;
      const rows = p.sim.rows;
      out.push({ nome: m.nome.replace(/^(Antecipar|Quitar) /i, ""), fim, parcela: emEUR(m.parcela, m.moeda), restante: emEUR(p.saldoHoje, m.moeda), aberto: !p.quitacao || fim > HORIZONTE, tarde: fim > META_LIVRE,
        porMes: (ym) => { const r = rows.filter(x => mesDe(x.data) <= ym).pop(); return emEUR(r ? r.saldo : m.alvo, m.moeda); } });
    } else if (m.tipo !== "financiamento" && !m.vinculo && m.prazo && /quitar|pagamento|crédito|divida|dívida/i.test(m.nome) && m.atual < m.alvo) {
      const fim = mesDe(m.prazo), rest = emEUR(m.alvo - m.atual, m.moeda);
      out.push({ nome: m.nome.replace(/^(Plano Pagamento|Quitar) /, ""), fim, parcela: null, restante: rest, aberto: false, fora: true, porMes: (ym) => (ym < fim ? rest : 0) });
    }
  });
  return out.sort((a, b) => a.fim.localeCompare(b.fim));
}
function renderRumo() {
  if (!$("rumo")) return;
  const hoje = hojeISO(), inicio = mesDe(hoje);
  const meses = []; for (let ym = inicio; ym <= HORIZONTE; ym = somarMeses(ym, 1)) meses.push(ym);
  const divs = dividasRumo();
  const reservaMeta = state.metas.find(m => /reserva/i.test(m.nome));
  const resLig = reservaMeta && reservaMeta.vinculo ? state.transacoes.filter(t => t.descricao.toLowerCase().startsWith(reservaMeta.vinculo.toLowerCase())) : [];
  const serie = meses.map(ym => {
    const fim = fimDoMes(ym);
    const divida = divs.reduce((a, d) => a + d.porMes(ym), 0);
    const reserva = (reservaMeta ? emEUR(reservaMeta.atual, reservaMeta.moeda) : 0) + resLig.filter(t => t.data <= fim).reduce((a, t) => a + t.valor, 0);
    return { ym, divida, reserva, saldo: saldoPrevisto(fim) };
  });
  // gráfico
  const W = 900, H = 240, pl = 46, pr = 10, pt = 12, pb = 26;
  const max = Math.max(1, ...serie.flatMap(x => [x.divida, x.reserva, x.saldo]));
  const min = Math.min(0, ...serie.map(x => x.saldo));
  const X = (i) => pl + (i / Math.max(1, serie.length - 1)) * (W - pl - pr);
  const Y = (v) => pt + (1 - (v - min) / (max - min)) * (H - pt - pb);
  const path = (k) => serie.map((x, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(x[k]).toFixed(1)}`).join("");
  let g = "";
  for (let k = 0; k <= 4; k++) { const v = min + (k * (max - min)) / 4; g += `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--border)" stroke-dasharray="2 4"/><text x="${pl - 6}" y="${Y(v) + 3}" text-anchor="end">${Math.round(v / 1000)}k</text>`; }
  if (min < 0) g += `<line x1="${pl}" x2="${W - pr}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--muted)"/>`;
  serie.forEach((x, i) => { if (x.ym.endsWith("-01")) { const y = Number(x.ym.slice(0, 4)); g += `<line x1="${X(i)}" x2="${X(i)}" y1="${pt}" y2="${H - pb}" stroke="var(--border)"/>${y % 2 === 0 ? `<text x="${X(i) + 3}" y="${H - 8}">${y}</text>` : ""}`; } });
  const iMeta = meses.indexOf(META_LIVRE);
  if (iMeta >= 0) g += `<line x1="${X(iMeta)}" x2="${X(iMeta)}" y1="${pt}" y2="${H - pb}" stroke="var(--warn)" stroke-dasharray="5 4" stroke-width="1.5"/><text x="${X(iMeta) - 4}" y="${pt + 10}" text-anchor="end" style="fill:var(--warn);font-weight:600">meta ${META_LIVRE.slice(0, 4)}</text>`;
  divs.filter(d => !d.aberto && d.fim >= inicio).forEach(d => { const i = meses.indexOf(d.fim); if (i >= 0) g += `<circle cx="${X(i)}" cy="${Y(serie[i].divida)}" r="3.5" fill="var(--neg)"><title>${esc(d.nome)} termina em ${nomeMes(d.fim)}</title></circle>`; });
  g += `<path d="${path("divida")}" fill="none" stroke="var(--neg)" stroke-width="2.2"/><path d="${path("reserva")}" fill="none" stroke="var(--pos)" stroke-width="2.2"/><path d="${path("saldo")}" fill="none" stroke="var(--c2)" stroke-width="1.6" stroke-dasharray="4 3"/>`;
  const ult = serie[serie.length - 1];
  g += `<text x="${W - pr}" y="${Y(ult.reserva) - 6}" text-anchor="end" style="fill:var(--pos);font-weight:600">${fmt(ult.reserva)}</text>`;
  $("rumo-chart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Projeção sem dívidas">${g}</svg>`;
  // lista
  $("rumo-dividas").innerHTML = divs.map(d => `<li class="${d.aberto || d.tarde ? "aberto" : d.fim < inicio ? "feito" : ""}">
      <strong>${esc(d.nome)}</strong><span class="fim">${d.aberto ? "sem data de fim" : nomeMes(d.fim)}</span>
      <span class="muted">${d.parcela ? `${fmt(d.parcela)}/mês · ` : ""}falta ≈ ${fmt(d.restante)}${d.fora ? " · fora do orçamento" : ""}</span><span></span></li>`).join("");
  const abertos = divs.filter(d => d.aberto), livre = divs.length ? divs[divs.length - 1].fim : inicio;
  const st = $("rumo-status");
  if (abertos.length) { st.className = "cons-score atencao"; st.textContent = `${abertos.length} sem data de fim`; }
  else if (livre <= META_LIVRE) { st.className = "cons-score bom"; st.textContent = `Sem dívidas em ${nomeMes(livre)}`; }
  else { st.className = "cons-score atencao"; st.textContent = `Sem dívidas em ${nomeMes(livre)} (meta: ${META_LIVRE.slice(0, 4)})`; }
}

/* ---------- Cumprimento dos planos ---------- */
function renderProgressoPlanos() {
  if (!$("pp-lista")) return;
  const itens = state.metas.filter(m => m.alvo > 0).map(m => {
    const p = progressoMeta(m), F = (v) => fmtMoeda(v, m.moeda);
    const pct = Math.max(0, Math.min(100, (p.atual / m.alvo) * 100));
    const sub = pct >= 99.95 ? "Concluído 🎉" : `${F(p.atual)} de ${F(m.alvo)}${p.quitacao ? ` · termina em ${nomeMes(mesDe(p.quitacao))}` : ""}`;
    return { nome: m.nome, pct, sub };
  }).sort((a, b) => b.pct - a.pct);
  $("pp-lista").innerHTML = itens.map(i => `<div class="pp-row ${i.pct >= 99.95 ? "feito" : ""}">
      <div class="pp-top"><span>${esc(i.nome)}</span><span class="pp-pct">${Math.round(i.pct)}%</span></div>
      <div class="bar ${i.pct >= 99.95 ? "" : i.pct < 25 ? "warn" : ""}"><i style="width:${i.pct}%"></i></div>
      <span class="pp-sub">${i.sub}</span></div>`).join("") || `<p class="empty">Sem metas.</p>`;
  const feitos = itens.filter(i => i.pct >= 99.95).length;
  $("pp-resumo").textContent = `${feitos} de ${itens.length} concluídos`;
}

/* ---------- Painel diário (página para o resumo das 8h) ---------- */
async function painelDiario() {
  const hoje = hojeISO(), mesH = mesDe(hoje), fim7 = somarDias(hoje, 7);
  const e = (x) => esc(x);
  // câmbio: hoje + 30 dias
  let fx = { bid: cambio(), pct: null, var: null, hist: [] };
  try {
    const [last, hist] = await Promise.all([
      fetch(CAMBIO_API, { cache: "no-store" }).then(r => r.json()),
      fetch("https://economia.awesomeapi.com.br/json/daily/EUR-BRL/30", { cache: "no-store" }).then(r => r.json()),
    ]);
    fx.bid = Number(last.EURBRL.bid); fx.pct = Number(last.EURBRL.pctChange); fx.var = Number(last.EURBRL.varBid);
    fx.hist = hist.map(h => ({ t: Number(h.timestamp) * 1000, v: Number(h.bid) })).filter(h => h.v > 0).sort((a, b) => a.t - b.t);
    if (Math.abs(fx.bid - cambio()) > 0.0001) { state.config.cambioAnterior = { ...state.config.cambio }; state.config.cambio = { valor: Math.round(fx.bid * 10000) / 10000, data: last.EURBRL.create_date, fonte: "AwesomeAPI" }; aplicarCambio(); salvar(); }
  } catch (err) { console.warn("câmbio", err); }
  const salBRL = state.transacoes.filter(t => t.valorBRL && t.tipo === "receita" && /sal[áa]rio/i.test(t.descricao) && mesDe(t.data) === somarMeses(mesH, 1)).reduce((a, t) => a + t.valorBRL, 0);
  const sr = temSaldoReal() ? state.config.saldoReal.valor : null, prevFim = saldoPrevisto(fimDoMes(mesH));
  const prox = state.transacoes.filter(t => !t.pago && dataVenc(t) <= fim7 && t.data >= `${mesH}-01`).sort((a, b) => dataVenc(a).localeCompare(dataVenc(b)) || (a.tipo === "receita" ? -1 : 1));
  const atras = prox.filter(t => dataVenc(t) < hoje);
  const { ins } = calcularInsights();
  const alertas = ins.filter(i => i.tom === "alto" || i.tom === "medio").slice(0, 5);
  const metas = state.metas.filter(m => m.alvo > 0).map(m => { const p = progressoMeta(m); return { nome: m.nome, pct: Math.max(0, Math.min(100, (p.atual / m.alvo) * 100)), fim: p.quitacao }; }).sort((a, b) => b.pct - a.pct);
  const doy = Math.floor((Date.parse(hoje) - Date.parse(hoje.slice(0, 4) + "-01-01")) / 864e5);
  const dia = new Date().toLocaleDateString("pt-PT", { weekday: "long", day: "numeric", month: "long" });
  const fmtR = (v) => "R$ " + Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  // sparkline do câmbio
  let spark = "";
  if (fx.hist.length > 1) {
    const W = 560, H = 120, vs = fx.hist.map(h => h.v), mn = Math.min(...vs), mx = Math.max(...vs), rg = mx - mn || 1;
    const X = i => 8 + (i / (vs.length - 1)) * (W - 16), Y = v => 10 + (1 - (v - mn) / rg) * (H - 30);
    const d = vs.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join("");
    spark = `<svg viewBox="0 0 ${W} ${H}" class="spark" role="img" aria-label="Euro em reais, últimos 30 dias"><path d="${d} L${X(vs.length - 1)},${H - 20} L${X(0)},${H - 20}Z" fill="rgba(0,224,122,.12)"/><path d="${d}" fill="none" stroke="#00e07a" stroke-width="2.5"/><circle cx="${X(vs.length - 1)}" cy="${Y(vs[vs.length - 1])}" r="4" fill="#00e07a"/><text x="8" y="${H - 4}">mín ${fmtR(mn)}</text><text x="${W - 8}" y="${H - 4}" text-anchor="end">máx ${fmtR(mx)}</text></svg>`;
  }
  const corPct = fx.pct == null ? "" : fx.pct > 0 ? "neg" : "pos"; // euro mais caro = pior para quem recebe em reais? (melhor: cada real vale menos) → para o salário em R$, euro a subir é mau
  const linhaMov = (t) => { const dv = dataVenc(t), rec = t.tipo === "receita"; return `<tr class="${dv < hoje ? "atr" : ""}"><td>${dv.slice(8)}/${dv.slice(5, 7)}${dv < hoje ? " ⚠" : ""}</td><td>${e(t.descricao)}</td><td class="num ${rec ? "pos" : "neg"}">${rec ? "+" : "−"}${e(fmt(t.valor))}</td></tr>`; };
  const html = `<!DOCTYPE html><html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Painel do dia</title>
<style>
/* VOICE: calma, direta, de quem tem um plano. IDEA: o boletim da manhã de um banco familiar. PICTURE: o saldo e o câmbio grandes no topo. COLOUR: noite verde-escura do app, verde e vermelho só para dinheiro. TYPE: sistema, números tabulares. LAYOUT: cartões em grelha que empilham no telemóvel. */
:root{color-scheme:light dark;--bg:light-dark(#f4f7f5,#0b0f0d);--card:light-dark(#fff,#131a17);--ink:light-dark(#0e1512,#e8efeb);--mut:light-dark(#5b6b63,#8a9b93);--line:light-dark(#dfe7e2,#25312c);--pos:light-dark(#0a8f52,#2fd38a);--neg:light-dark(#c62f2f,#ff6b6b);--warn:light-dark(#a36a00,#f5b041)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 -apple-system,"Segoe UI",Roboto,sans-serif;overflow-x:clip}
.wrap{max-width:1000px;margin:0 auto;padding:clamp(18px,4vw,40px) max(4vw,14px)}
h1{font-size:clamp(26px,4.4vw,40px);line-height:1.08;margin:0 0 6px;text-wrap:balance}.sub{color:var(--mut);margin:0 0 22px;text-transform:capitalize}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:14px}.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px 18px}
.card h2{font-size:15px;margin:0 0 10px;color:var(--mut);font-weight:600}.big{font-size:clamp(28px,5vw,40px);font-weight:750;font-variant-numeric:tabular-nums;letter-spacing:-.02em}
.pos{color:var(--pos)}.neg{color:var(--neg)}.mut{color:var(--mut)}.num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
table{width:100%;border-collapse:collapse;font-size:15px}td{padding:7px 4px;border-bottom:1px solid var(--line)}tr:last-child td{border-bottom:0}tr.atr td{color:var(--neg)}
.spark{width:100%;height:auto;display:block}.spark text{fill:var(--mut);font-size:12px}
ul{margin:0;padding-left:0;list-style:none;display:grid;gap:8px}li{font-size:15px}
.bar{height:8px;background:var(--line);border-radius:9px;overflow:hidden}.bar i{display:block;height:100%;background:var(--pos)}.mrow{display:grid;gap:4px;padding:6px 0}.mtop{display:flex;justify-content:space-between;gap:8px;font-size:14px}
.dica{border-left:3px solid var(--pos);padding:6px 12px;color:var(--mut);margin-top:14px}a{color:var(--pos)}
.foot{color:var(--mut);font-size:13px;margin-top:18px}
</style></head><body><div class="wrap">
<h1>${prevFim >= 0 ? `Mês no azul: ${e(fmt(prevFim))} previstos no fim de ${MESES[Number(mesH.slice(5)) - 1]}` : `Atenção: ${e(fmt(prevFim))} previstos no fim de ${MESES[Number(mesH.slice(5)) - 1]}`}</h1>
<p class="sub">${e(dia)} · ${prox.length} movimento(s) nos próximos 7 dias${atras.length ? ` · ${atras.length} atrasado(s)` : ""}</p>
<div class="grid">
 <div class="card"><h2>Saldo real na conta</h2><div class="big ${sr != null && sr < 0 ? "neg" : ""}">${sr != null ? e(fmt(sr)) : "—"}</div><div class="mut">Previsto no fim do mês: <strong class="${prevFim < 0 ? "neg" : "pos"}">${e(fmt(prevFim))}</strong></div></div>
 <div class="card"><h2>Euro hoje</h2><div class="big">${e(fmtR(fx.bid))}</div><div class="mut">${fx.pct != null ? `<strong class="${corPct}">${fx.pct > 0 ? "▲" : fx.pct < 0 ? "▼" : "="} ${Math.abs(fx.pct).toFixed(2).replace(".", ",")}%</strong> desde ontem` : "sem variação disponível"}${salBRL ? ` · salário de ${e(fmtBRL(salBRL))} ≈ <strong>${e(fmt(salBRL / fx.bid))}</strong>` : ""}</div>${spark}</div>
</div>
<div class="grid" style="margin-top:14px">
 <div class="card"><h2>Próximos 7 dias</h2>${prox.length ? `<table>${prox.map(linhaMov).join("")}</table>` : `<p class="mut">Nada previsto. 🎉</p>`}</div>
 <div class="card"><h2>Alertas do conselheiro</h2>${alertas.length ? `<ul>${alertas.map(i => `<li>${i.ic} ${i.txt}</li>`).join("")}</ul>` : `<p class="mut">Sem alertas. Tudo dentro do plano.</p>`}</div>
</div>
<div class="card" style="margin-top:14px"><h2>Cumprimento dos planos</h2>${metas.map(m => `<div class="mrow"><div class="mtop"><span>${e(m.nome)}</span><span>${Math.round(m.pct)}%${m.fim && m.pct < 99.95 ? ` · ${e(nomeMes(mesDe(m.fim)))}` : ""}</span></div><div class="bar"><i style="width:${m.pct}%"></i></div></div>`).join("")}</div>
<div class="dica">💡 <strong>Dica do dia:</strong> ${DICAS[doy % DICAS.length]}</div>
<p class="foot">Gerado às ${new Date().toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })} a partir do Zazzou's Finance · abra o app para confirmar pagamentos.</p>
</div></body></html>`;
  const txt = (s) => String(s).replace(/<[^>]+>/g, "");
  const resumo = [
    `Saldo real ${sr != null ? fmt(sr) : "—"} · fim de ${MESES[Number(mesH.slice(5)) - 1]} ${fmt(prevFim)}`,
    `Euro ${fmtR(fx.bid)}${fx.pct != null ? ` (${fx.pct > 0 ? "+" : ""}${fx.pct.toFixed(2).replace(".", ",")}% desde ontem)` : ""}`,
    prox.length ? `Próximos 7 dias: ${prox.slice(0, 6).map(t => `${dataVenc(t).slice(8)}/${dataVenc(t).slice(5, 7)} ${t.descricao} ${t.tipo === "receita" ? "+" : "−"}${fmt(t.valor)}`).join("; ")}` : "Próximos 7 dias: nada previsto",
    ...alertas.slice(0, 3).map(i => "⚠ " + txt(i.txt)),
  ].join("\n");
  return { html, resumo };
}

/* ---------- Conselheiro de investimentos ---------- */
const INV_DESC = "Investimento mensal";
function renderInvestir() {
  if (!$("investir")) return;
  const hoje = hojeISO(), mesH = mesDe(hoje);
  const inv = state.transacoes.filter(t => t.descricao.startsWith(INV_DESC)).sort((a, b) => a.data.localeCompare(b.data));
  const pagos = inv.filter(t => t.pago), total = pagos.reduce((a, t) => a + t.valor, 0);
  const atual = inv.find(t => mesDe(t.data) === mesH) || inv.find(t => t.data >= hoje);
  $("inv-total").textContent = fmt(total);
  $("inv-mes").textContent = atual ? fmt(atual.valor) : "—";
  // meses seguidos com investimento confirmado (até ao mês atual)
  let seq = 0; for (let ym = mesH; ; ym = somarMeses(ym, -1)) { const t = inv.find(x => mesDe(x.data) === ym); if (t && t.pago) seq++; else if (ym !== mesH || (t && !t.pago && dataVenc(t) < hoje)) break; if (seq > 600) break; }
  $("inv-seq").textContent = String(seq);
  // fase conforme as dívidas
  const fins = state.metas.filter(m => m.tipo === "financiamento").map(m => ({ m, q: progressoFinanciamento(m).quitacao }));
  const caras = fins.filter(x => x.m.taxa >= 0.8 && (!x.q || x.q > hoje));
  const hip = fins.find(x => /hipoteca/i.test(x.m.nome));
  let fase, cls, dicas = [];
  const fimCaras = caras.length ? caras.map(x => x.q || HORIZONTE).sort().pop() : null;
  if (caras.length) {
    fase = "Fase 1 · criar o hábito"; cls = "atencao";
    dicas.push(["🌱", `Agora o objetivo é a <strong>constância</strong>, não o retorno: ${atual ? fmt(atual.valor) : "um valor fixo"} todos os meses, sem falhar.`]);
    dicas.push(["⚖️", `Ainda há dívidas a ${caras.map(x => `${String(x.m.taxa).replace(".", ",")}% a.m.`).join(" e ")} — pagar dívida é um "retorno" garantido maior do que qualquer investimento seguro. Por isso o valor fica pequeno até ${fimCaras ? nomeMes(mesDe(fimCaras)) : "as quitar"}.`]);
    dicas.push(["🛡️", "Com dinheiro que pode precisar a curto prazo, prefira algo <strong>sem risco de perda</strong> (conta remunerada, Certificados de Aforro). Ações/ETF só para dinheiro que não vai tocar durante 5+ anos."]);
  } else if (hip && (!hip.q || hip.q > hoje)) {
    fase = "Fase 2 · acelerar"; cls = "bom";
    dicas.push(["🚀", "As dívidas caras acabaram. Pode subir o investimento mensal — por exemplo, dividir a sobra entre amortizar a hipoteca e investir."]);
    dicas.push(["🌍", "Para 5+ anos, um ETF de ações globais diversificado e de baixo custo é o caminho mais comum; reveja e reequilibre uma vez por ano."]);
  } else {
    fase = "Fase 3 · construir património"; cls = "bom";
    dicas.push(["🏁", "Sem dívidas: a sobra mensal pode ir quase toda para investimento de longo prazo, mantendo a reserva de emergência."]);
  }
  if (atual && !atual.pago) dicas.unshift(["📅", `Investimento deste mês (${fmt(atual.valor)}) ainda por confirmar.`, `<button class="btn btn-sm" data-confirmar="${esc(atual.id)}">Feito ✓</button>`]);
  dicas.push(["🧾", "Em Portugal, ganhos e juros pagam em regra 28% de IRS; numa corretora estrangeira terá de declarar no Anexo J."]);
  const f = $("inv-fase"); f.className = "cons-score " + cls; f.textContent = fase;
  $("inv-dicas").innerHTML = dicas.map(([ic, txt, acao]) => `<li class="info"><span class="ic">${ic}</span><span>${txt}</span>${acao ? `<span class="acao">${acao}</span>` : ""}</li>`).join("");
  // simulação até 2045
  const meses = []; for (let ym = inv.length ? mesDe(inv[0].data) : mesH; ym <= HORIZONTE; ym = somarMeses(ym, 1)) meses.push(ym);
  const cen = [0, 0.025, 0.07].map(a => { let v = 0; const r = Math.pow(1 + a, 1 / 12) - 1; return meses.map(ym => { v = v * (1 + r) + inv.filter(t => mesDe(t.data) === ym).reduce((s, t) => s + t.valor, 0); return v; }); });
  const W = 900, H = 200, pl = 46, pr = 70, pt = 10, pb = 24, max = Math.max(1, ...cen[2]);
  const X = i => pl + (i / Math.max(1, meses.length - 1)) * (W - pl - pr), Y = v => pt + (1 - v / max) * (H - pt - pb);
  let g = "";
  for (let k = 0; k <= 4; k++) { const v = (k * max) / 4; g += `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--border)" stroke-dasharray="2 4"/><text x="${pl - 6}" y="${Y(v) + 3}" text-anchor="end">${v >= 1000 ? Math.round(v / 1000) + "k" : Math.round(v)}</text>`; }
  meses.forEach((ym, i) => { if (ym.endsWith("-01") && Number(ym.slice(0, 4)) % 2 === 0) g += `<text x="${X(i)}" y="${H - 6}" text-anchor="middle">${ym.slice(0, 4)}</text>`; });
  const cores = ["var(--muted)", "var(--c2)", "var(--pos)"];
  cen.forEach((c, k) => { g += `<path d="${c.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join("")}" fill="none" stroke="${cores[k]}" stroke-width="2"/><text x="${W - pr + 6}" y="${Y(c[c.length - 1]) + 4}" style="fill:${cores[k]};font-weight:600">${fmt(c[c.length - 1]).replace(/,\d\d/, "")}</text>`; });
  $("inv-chart").innerHTML = meses.length > 1 ? `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Simulação de investimentos">${g}</svg>` : `<p class="empty">Ainda sem investimentos planeados.</p>`;
}

function cardFinanciamento(m) {
  const F = (v) => fmtMoeda(v, m.moeda), p = progressoFinanciamento(m), hoje = hojeISO();
  const pct = m.alvo ? Math.min(100, (p.atual / m.alvo) * 100) : 0;
  const curto = (d) => `${MESES_CURTOS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
  const econ = r2(p.base.juros - p.sim.juros), mesesAntes = p.base.rows.length - p.sim.rows.length;
  const ant = [...(m.antecipacoes || [])].sort((a, b) => a.data.localeCompare(b.data));
  const antTot = ant.reduce((a, x) => a + x.valor, 0);
  const extraMes = {}; p.sim.rows.forEach(r => (extraMes[r.data] = r));
  return `<div class="card meta-card">
    <div class="card-head"><h3>${esc(m.nome)}</h3>
      <span><button class="icon-btn" data-editar-meta="${esc(m.id)}" title="Editar">✏️</button><button class="icon-btn" data-remover-meta="${esc(m.id)}" title="Remover">🗑️</button></span></div>
    <div class="big">${F(p.saldoHoje)} <span class="muted" style="font-size:15px;font-weight:400">em dívida hoje</span></div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <div class="row"><span>${Math.round(pct)}% amortizado de ${F(m.alvo)}</span><span>Parcela ${F(m.parcela)}/mês · ${String(m.taxa).replace(".", ",")}% a.m.</span></div>
    ${p.quitacao ? `<div class="row"><span>Quitação prevista</span><strong class="pos">${nomeMes(mesDe(p.quitacao))}</strong></div>`
      : m.parcela > 0 ? `<div class="row"><span class="neg">A parcela quase não cobre os juros (${F(r2(m.alvo * m.taxa / 100))}/mês): sem amortizações extra não termina.</span></div>`
      : `<div class="row"><span class="warn-txt">Defina parcela, taxa e 1ª parcela (✏️) para ver o plano.</span></div>`}
    ${ant.length && p.base.quitacao ? `<div class="row"><span>Sem antecipações: ${nomeMes(mesDe(p.base.quitacao))}</span><span class="pos">${mesesAntes} meses antes · poupa ${F(econ)} de juros</span></div>` : ""}
    <div class="row"><span>Juros até ao fim</span><span>${F(p.sim.juros)}</span></div>
    ${m.nota ? `<p class="muted small">${esc(m.nota)}</p>` : ""}
    <details class="plano"><summary>Antecipações planeadas (${ant.length}) · ${F(antTot)}</summary>
      <ul class="ant-lista">${ant.map(a => `<li><span>${dataCurta(a.data)}</span><span>${esc(a.nota || "Antecipação")}</span><strong>${F(a.valor)}</strong>${a.pago ? `<span class="pos small">feito</span>` : `<button class="icon-btn" data-rem-ant="${esc(m.id)}|${esc(a.id)}" title="Remover">✕</button>`}</li>`).join("") || `<li class="muted">Nenhuma antecipação planeada.</li>`}</ul>
      <form class="add ant-form" data-add-ant="${esc(m.id)}"><input type="month" required value="${mesDe(hoje)}"><input type="number" step="0.01" min="0" placeholder="Valor ${SIMB()}" required><input type="text" placeholder="Origem (ex.: 13º)"><button class="btn btn-sm" type="submit">Planear</button></form>
    </details>
    ${p.sim.rows.length ? `<details class="plano"><summary>Ver tabela de amortização (${p.sim.rows.length} parcelas)</summary>
      <table><thead><tr><th>Mês</th><th class="num">Parcela</th><th class="num">Antecipação</th><th class="num">Juros</th><th class="num">Saldo</th></tr></thead><tbody>
      ${p.sim.rows.map(r => `<tr class="${r.data <= hoje ? "pago" : ""}${r.saldo === 0 ? " quit" : ""}"><td>${curto(r.data)}</td><td class="num">${F(r.parcela)}</td><td class="num">${r.extra ? F(r.extra) : "—"}</td><td class="num">${F(r.juros)}</td><td class="num">${F(r.saldo)}</td></tr>`).join("")}
      </tbody></table></details>` : ""}
    <form class="add" data-aporte="${esc(m.id)}"><input type="number" step="0.01" placeholder="Antecipação feita hoje ${SIMB()}" required><button class="btn btn-sm" type="submit">+ Registar</button></form>
  </div>`;
}

function limparFormMeta() {
  $("form-meta").reset(); $("m-atual").value = 0;
  editandoMetaId = null; $("m-salvar").textContent = "Criar meta"; $("meta-form-titulo").textContent = "Nova meta"; $("m-cancelar").hidden = true;
}

/* ---------- Render: Dados ---------- */
function renderDados() {
  $("pref-nome").value = state.config.nome || ""; $("pref-moeda").value = MOEDA;
  const ub = state.config.ultimoBackup;
  $("backup-info").textContent = ub ? `Última cópia: ${dataCurta(ub)}` : "Ainda sem cópias de segurança.";
  const c = state.config.cambio || {};
  $("cambio-info").innerHTML = `<strong style="font-size:20px">1 € = ${fmtTaxa(cambio())}</strong> <span class="muted small">${c.data ? `${esc(c.fonte || "manual")} · ${esc(c.data)}` : "valor da planilha (ainda não atualizado)"}</span>`;
}

/* ---------- Agenda (.ics) ---------- */
function exportarICS() {
  const hoje = hojeISO(), fim = somarDias(hoje, 366);
  const itens = state.transacoes.filter(t => !t.pago && dataVenc(t) >= hoje && dataVenc(t) <= fim);
  const dt = (d) => d.replace(/-/g, "");
  const escI = (x) => String(x).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const linhas = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Financas Familia//PT", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:Finanças Família"];
  itens.forEach(t => {
    const d = dataVenc(t), rec = t.tipo === "receita";
    const titulo = `${rec ? "💰 Receber" : "💸 Pagar"}: ${t.descricao} ${t.valorBRL ? fmtBRL(t.valorBRL) : fmt(t.valor)}`;
    linhas.push("BEGIN:VEVENT", `UID:${t.id}@financas-familia`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${dt(d)}`, `DTEND;VALUE=DATE:${dt(somarDias(d, 1))}`,
      `SUMMARY:${escI(titulo)}`, `DESCRIPTION:${escI(`${t.categoria} · ${fmt(t.valor)}${t.nota ? " · " + t.nota : ""}\nConfirme no app: ${location.href.split("#")[0]}`)}`,
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escI(titulo)}`, "TRIGGER:-PT15H", "END:VALARM",
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escI(titulo)}`, "TRIGGER:PT9H", "END:VALARM",
      "END:VEVENT");
  });
  linhas.push("END:VCALENDAR");
  baixar(`financas-familia-agenda-${hoje}.ics`, linhas.join("\r\n"), "text/calendar;charset=utf-8");
  toast(`${itens.length} eventos exportados para a agenda.`);
}

/* ---------- Import / export ---------- */
async function baixar(nome, conteudo, tipo) {
  if (NO_CLAUDE) {
    try { const dl = await window.claude.use("downloads"); if (dl) { await dl.save({ filename: nome, data: new Blob([conteudo], { type: tipo }) }); return; } } catch (e) { console.warn("download", e); toast("Download cancelado ou indisponível."); return; }
  }
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = Object.assign(document.createElement("a"), { href: url, download: nome });
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportarCSV() {
  const linhas = [["Data", "Tipo", "Descrição", "Categoria", `Valor ${SIMB()}`, "Vencimento", "Estado", "Confirmado em", "Nota"]];
  [...state.transacoes].sort((a, b) => a.data.localeCompare(b.data)).forEach(t =>
    linhas.push([t.data, t.tipo, t.descricao, t.categoria, String(t.valor).replace(".", ","), t.vencimento || "", t.pago ? "confirmado" : "pendente", t.pagoEm, t.nota]));
  const csv = linhas.map(l => l.map(c => `"${String(c ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");
  baixar(`impactfinance-${hojeISO()}.csv`, "﻿" + csv, "text/csv;charset=utf-8");
}
async function importar() {
  const f = $("import-file").files[0];
  const msg = $("import-msg");
  if (!f) { msg.textContent = "Escolha um ficheiro .json primeiro."; return; }
  try {
    const dados = JSON.parse(await f.text());
    const tx = (Array.isArray(dados) ? dados : dados.transacoes || []).filter(t => t && t.data).map(normalizarTransacao);
    const substituir = $("import-substituir").checked;
    if (substituir && !await perguntar("Isto apaga todos os dados atuais e substitui pelos do ficheiro. Continuar?", "Substituir")) return;
    if (substituir) state = estadoVazio();
    const ids = new Map(state.transacoes.map((t, i) => [t.id, i]));
    let novos = 0, atualizados = 0;
    tx.forEach(t => { if (ids.has(t.id)) { state.transacoes[ids.get(t.id)] = t; atualizados++; } else { state.transacoes.push(t); novos++; } });
    (dados.orcamentos || []).forEach(o => {
      const i = state.orcamentos.findIndex(x => x.categoria === o.categoria);
      const item = { categoria: String(o.categoria), limite: Number(o.limite) || 0 };
      i === -1 ? state.orcamentos.push(item) : (state.orcamentos[i] = item);
    });
    (dados.metas || []).forEach(m => {
      const item = normalizarMeta(m);
      const i = state.metas.findIndex(x => x.id === item.id);
      i === -1 ? state.metas.push(item) : (state.metas[i] = item);
    });
    if (dados.config && dados.config.saldoInicial) state.config.saldoInicial = dados.config.saldoInicial;
    for (const [k, lista] of [["cartoes", dados.cartoes], ["gastosCartao", dados.gastosCartao]]) (lista || []).forEach(x => {
      const i = state[k].findIndex(y => y.id === x.id); i === -1 ? state[k].push(x) : (state[k][i] = x);
    });
    sincronizarFaturas();
    if (dados.config && dados.config.saldoReal) state.config.saldoReal = dados.config.saldoReal;
    if (dados.config && dados.config.cambio && substituir) state.config.cambio = dados.config.cambio;
    aplicarCambio();
    salvar();
    const meses = [...new Set(tx.map(t => mesDe(t.data)))].sort();
    if (meses.length) {
      const h = mesDe(hojeISO());
      mesAtual = h >= meses[0] && h <= meses[meses.length - 1] ? h : meses[meses.length - 1];
    }
    msg.textContent = `Importado: ${novos} novos, ${atualizados} atualizados, ${(dados.metas || []).length} meta(s), ${(dados.orcamentos || []).length} limite(s).`;
    render(); toast("Importação concluída.");
  } catch (e) {
    console.error(e); msg.textContent = "Não foi possível ler o ficheiro: " + e.message;
  }
}

/* ---------- Navegação ---------- */
function mostrarView(v) {
  viewAtual = v;
  document.querySelectorAll(".view").forEach(s => (s.hidden = s.id !== `view-${v}`));
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("active", b.dataset.view === v));
  $("monthbar").hidden = v === "metas" || v === "dados" || v === "mercado" || v === "cartoes";
  render();
  window.scrollTo({ top: 0 });
}
function render() {
  $("mes-label").textContent = nomeMes(mesAtual);
  $("fx-pill").textContent = `1 € = ${fmtTaxa(cambio())}`;
  renderSaldoBar(); renderConselheiro();
  if (viewAtual === "dashboard") renderDashboard();
  if (viewAtual === "lancamentos") renderLancamentos();
  if (viewAtual === "metas") renderMetas();
  if (viewAtual === "dados") renderDados();
  if (viewAtual === "mercado") renderMercado();
  if (viewAtual === "cartoes") renderCartoes();
  atualizarBalao();
}

/* ---------- Cartões: crédito e benefícios ----------
   state.cartoes: {id, nome, tipo: "credito"|"beneficio", cor,
     crédito: fecho (dia), vencimento (dia), limite;
     benefício: subtipo (Alimentação, Refeição, Presente, Outro), saldoInicial, saldoData, recarga {valor, dia}}
   state.gastosCartao: {id, cartaoId, data, descricao, categoria, valor (total), parcelas}
   Cartão de crédito: cada fatura com gastos vira uma despesa normal em state.transacoes (origem "fatura"),
   no dia do vencimento — entra no previsto, nos alertas, na agenda e pode ser marcada como paga.
   Cartão de benefício: só controla o saldo do cartão; os gastos NÃO entram no orçamento. */
const CORES_CC = ["#6a12c4", "#0f766e", "#1d4ed8", "#b45309", "#be123c", "#111827"];
const SUBTIPOS_BEN = ["Refeição", "Alimentação", "Presente", "Combustível", "Outro"];
const ehCredito = (c) => !c || c.tipo !== "beneficio";
const ehBeneficio = (c) => !!c && c.tipo === "beneficio";
const nomeMesCurto = (ym) => nomeMes(ym);
const dataBR = (d) => d.split("-").reverse().join("/");
function diaNoMes(ym, dia) { const [a, m] = ym.split("-").map(Number); const ult = new Date(a, m, 0).getDate(); return `${ym}-${String(Math.min(dia, ult)).padStart(2, "0")}`; }
function mesSeguinte(ym, n = 1) { return somarMesesData(ym + "-01", n).slice(0, 7); }
// Mês em que fecha a fatura onde cai uma compra feita em `data`.
function faturaDaCompra(c, data) { const ym = data.slice(0, 7), dia = Number(data.slice(8, 10)); return dia >= Number(c.fecho) ? mesSeguinte(ym) : ym; }
// Data de vencimento da fatura que fecha no mês `ym`.
function vencimentoFatura(c, ym) { return diaNoMes(Number(c.vencimento) > Number(c.fecho) ? ym : mesSeguinte(ym), Number(c.vencimento)); }
function parcelasDoGasto(c, g) {
  const n = Math.max(1, Number(g.parcelas) || 1), total = Math.round(g.valor * 100), base = Math.floor(total / n);
  const ym0 = faturaDaCompra(c, g.data);
  return Array.from({ length: n }, (_, k) => ({ ym: mesSeguinte(ym0, k), k: k + 1, n, valor: (k === n - 1 ? total - base * (n - 1) : base) / 100 }));
}
function faturasDoCartao(c) {
  const m = new Map();
  if (!ehCredito(c)) return m;
  state.gastosCartao.filter(g => g.cartaoId === c.id).forEach(g => parcelasDoGasto(c, g).forEach(p => {
    const f = m.get(p.ym) || { ym: p.ym, total: 0, itens: [] };
    f.total = Math.round((f.total + p.valor) * 100) / 100; f.itens.push({ g, ...p }); m.set(p.ym, f);
  }));
  return m;
}
const idFatura = (cid, ym) => `fat-${cid}-${ym}`;
function sincronizarFaturas() {
  const vivos = new Set();
  for (const c of state.cartoes.filter(ehCredito)) {
    for (const f of faturasDoCartao(c).values()) {
      const id = idFatura(c.id, f.ym), venc = vencimentoFatura(c, f.ym); vivos.add(id);
      let t = state.transacoes.find(x => x.id === id);
      const dados = { data: venc, descricao: `Fatura ${c.nome}`, tipo: "despesa", categoria: "Cartão de crédito", vencimento: Number(venc.slice(8, 10)), origem: "fatura", cartaoId: c.id, faturaMes: f.ym };
      // Antecipações já pagas desta fatura: o que falta pagar no vencimento é o total menos o antecipado.
      const ant = antecipadoFatura(c.id, f.ym), resto = r2(Math.max(0, f.total - ant)), fecha = `Fecha em ${dataBR(diaNoMes(f.ym, Number(c.fecho)))}`;
      if (!t) { t = normalizarTransacao({ id, ...dados, valor: f.total, nota: fecha }); state.transacoes.push(t); }
      Object.assign(t, dados);
      if (t.quitadaAntecip) {
        if (resto > 0.004) { t.pago = false; t.pagoEm = ""; delete t.quitadaAntecip; t.valor = resto; t.nota = `${fecha} · antecipado ${fmt(ant)} de ${fmt(f.total)}`; }
        else t.valor = 0;
      } else if (!t.pago) {
        if (ant > 0 && resto <= 0.004) { t.valor = 0; t.pago = true; t.pagoEm = hojeISO(); t.quitadaAntecip = true; t.nota = `Quitada com antecipações (${fmt(ant)})`; }
        else { t.valor = resto; t.nota = ant > 0 ? `${fecha} · antecipado ${fmt(ant)} de ${fmt(f.total)}` : fecha; }
      }
      else if (Math.abs(t.valor + ant - f.total) > 0.004) t.nota = `Paga ${fmt(t.valor)}; gastos lançados somam ${fmt(f.total)}`;
    }
  }
  state.transacoes = state.transacoes.filter(t => t.origem !== "fatura" || vivos.has(t.id) || (t.pago && !t.quitadaAntecip));
}
/* Cartões de benefício: saldo = saldo informado + recargas mensais desde então − gastos desde então. */
function recargasDesde(c, desde, ate) {
  const r = c.recarga || {}; if (!(r.valor > 0) || !(r.dia >= 1)) return [];
  const lista = []; let ym = desde.slice(0, 7);
  for (let i = 0; i < 120 && ym <= ate.slice(0, 7); i++, ym = mesSeguinte(ym)) { const d = diaNoMes(ym, Number(r.dia)); if (d > desde && d <= ate) lista.push(d); }
  return lista;
}
function saldoBeneficio(c, ate = hojeISO()) {
  const desde = c.saldoData || "0000-00-00";
  // gastos do próprio dia do acerto só contam se foram lançados depois do acerto (o saldo informado já inclui os anteriores)
  const conta = (g) => g.data > desde || (g.data === desde && c.saldoEm && g.criadoEm && g.criadoEm > c.saldoEm);
  const gastos = state.gastosCartao.filter(g => g.cartaoId === c.id && conta(g) && g.data <= ate).reduce((a, g) => a + g.valor, 0);
  const rec = recargasDesde(c, desde, ate).length * (Number(c.recarga?.valor) || 0);
  return Math.round(((Number(c.saldoInicial) || 0) + rec - gastos) * 100) / 100;
}
function proximaRecarga(c) {
  const r = c.recarga || {}; if (!(r.valor > 0) || !(r.dia >= 1)) return null;
  const h = hojeISO(), d = diaNoMes(h.slice(0, 7), Number(r.dia));
  return d > h ? d : diaNoMes(mesSeguinte(h.slice(0, 7)), Number(r.dia));
}
let gastoEditando = null, faturaFiltro = { cartao: null, ym: null };
function abrirFatura(cid, ym) { if (viewAtual !== "cartoes") mostrarView("cartoes"); balaoCartao(cid, ym || null, document.querySelector(`[data-cc-ver="${cid}"]`) || document.body); }
function usoDoCartao(c) {
  let usado = 0; for (const f of faturasDoCartao(c).values()) { const t = state.transacoes.find(x => x.id === idFatura(c.id, f.ym)); if (!t || !t.pago) usado += Math.max(0, f.total - antecipadoFatura(c.id, f.ym)); }
  return Math.round(usado * 100) / 100;
}
function cartaoCredito(c, hoje) {
  const ym = faturaDaCompra(c, hoje), f = faturasDoCartao(c).get(ym), venc = vencimentoFatura(c, ym), usado = usoDoCartao(c);
  const pct = c.limite > 0 ? Math.min(100, usado / c.limite * 100) : 0;
  return `<div class="cc" style="--cc:${esc(c.cor || CORES_CC[0])}">
    <div class="cc-top"><div><div class="cc-nome">${esc(c.nome)}</div><div class="cc-dias">Crédito · fecha dia ${c.fecho} · vence dia ${c.vencimento}</div></div>
      <div class="cc-acoes"><button type="button" data-cc-ver="${esc(c.id)}">Ver gastos</button>${faturasEmAberto(c).length ? `<button type="button" data-antecipar-cc="${esc(c.id)}">Antecipar</button>` : ""}<button type="button" data-cc-editar="${esc(c.id)}" aria-label="Editar ${esc(c.nome)}">✏️</button></div></div>
    <div><div class="cc-sub">Fatura aberta (${nomeMesCurto(ym)})</div><div class="cc-valor">${fmt(f ? f.total : 0)}</div><div class="cc-sub">Vence a ${dataBR(venc)}${antecipadoFatura(c.id, ym) > 0 ? ` · antecipado ${fmt(antecipadoFatura(c.id, ym))}` : ""}</div></div>
    ${c.limite > 0 ? `<div><div class="cc-barra"><i style="width:${pct.toFixed(1)}%"></i></div><div class="cc-sub" style="margin-top:4px">Usado ${fmt(usado)} de ${fmt(c.limite)} · disponível ${fmt(Math.max(0, c.limite - usado))}</div></div>` : ""}
  </div>`;
}
function cartaoBeneficio(c, hoje) {
  const saldo = saldoBeneficio(c), prox = proximaRecarga(c), mes = hoje.slice(0, 7);
  const gastoMes = state.gastosCartao.filter(g => g.cartaoId === c.id && g.data.slice(0, 7) === mes).reduce((a, g) => a + g.valor, 0);
  const rec = Number(c.recarga?.valor) || 0, pct = rec > 0 ? Math.max(0, Math.min(100, saldo / rec * 100)) : 0;
  return `<div class="cc cc-ben" style="--cc:${esc(c.cor || CORES_CC[1])}">
    <div class="cc-top"><div><div class="cc-nome">${esc(c.nome)}</div><div class="cc-dias">${esc(c.subtipo || "Benefício")} · fora do orçamento</div></div>
      <div class="cc-acoes"><button type="button" data-cc-ver="${esc(c.id)}">Ver gastos</button><button type="button" data-cc-saldo="${esc(c.id)}">Acertar saldo</button><button type="button" data-cc-editar="${esc(c.id)}" aria-label="Editar ${esc(c.nome)}">✏️</button></div></div>
    <div><div class="cc-sub">Saldo disponível</div><div class="cc-valor">${fmt(saldo)}</div><div class="cc-sub">Gasto este mês: ${fmt(gastoMes)}</div></div>
    ${rec > 0 ? `<div><div class="cc-barra"><i style="width:${pct.toFixed(1)}%"></i></div><div class="cc-sub" style="margin-top:4px">Recarga de ${fmt(rec)} a ${dataBR(prox)}</div></div>` : ""}
  </div>`;
}
function renderCartoes() {
  const hoje = hojeISO(), grid = $("cartoes-grid");
  const cred = state.cartoes.filter(ehCredito), ben = state.cartoes.filter(ehBeneficio);
  grid.innerHTML = state.cartoes.length
    ? [...cred.map(c => cartaoCredito(c, hoje)), ...ben.map(c => cartaoBeneficio(c, hoje))].join("")
    : `<div class="cc-vazio">Ainda não tem cartões. Toque em <b>+ Novo cartão</b> para adicionar um cartão de crédito ou de benefício (refeição, alimentação, presente…).</div>`;
  // formulário
  $("card-gasto").hidden = !state.cartoes.length;
  const selC = $("g-cartao"), atual = selC.value;
  const opt = (c) => `<option value="${esc(c.id)}">${esc(c.nome)}${ehBeneficio(c) ? ` (${esc(c.subtipo || "benefício")})` : ""}</option>`;
  selC.innerHTML = (cred.length ? `<optgroup label="Crédito">${cred.map(opt).join("")}</optgroup>` : "") + (ben.length ? `<optgroup label="Benefícios">${ben.map(opt).join("")}</optgroup>` : "");
  if (atual && state.cartoes.some(c => c.id === atual)) selC.value = atual;
  if (!$("g-parcelas").options.length) $("g-parcelas").innerHTML = Array.from({ length: 24 }, (_, i) => `<option value="${i + 1}">${i ? i + 1 + "x" : "À vista (1x)"}</option>`).join("");
  if (!$("g-data").value) $("g-data").value = hoje;
  previsaoGasto();
  // tabela
  const fc = $("g-filtro-cartao");
  if (!faturaFiltro.cartao || !state.cartoes.some(c => c.id === faturaFiltro.cartao)) faturaFiltro.cartao = state.cartoes[0]?.id || null;
  fc.innerHTML = state.cartoes.map(opt).join(""); fc.value = faturaFiltro.cartao || "";
  const c = state.cartoes.find(x => x.id === faturaFiltro.cartao);
  const corpo = $("lista-gastos");
  if (!c) { $("g-filtro-fatura").innerHTML = ""; corpo.innerHTML = `<tr><td colspan="6" class="muted">Sem cartões.</td></tr>`; $("gastos-total").textContent = ""; $("gastos-resumo").textContent = ""; $("gastos-titulo").textContent = "Gastos do cartão"; return; }
  const linha = (g, parcela, valor) => `<tr>
      <td>${g.data.slice(8, 10)}/${g.data.slice(5, 7)}</td><td>${esc(g.descricao)}</td><td>${esc(g.categoria)}</td>
      <td>${parcela}</td><td class="num neg">−${fmt(valor)}</td>
      <td class="num"><button class="icon-btn" data-gasto-editar="${esc(g.id)}" aria-label="Editar">✏️</button><button class="icon-btn" data-gasto-remover="${esc(g.id)}" aria-label="Remover">🗑️</button></td></tr>`;
  if (ehBeneficio(c)) {
    $("gastos-titulo").textContent = "Gastos do cartão";
    const gs = state.gastosCartao.filter(g => g.cartaoId === c.id);
    const meses = [...new Set([...gs.map(g => g.data.slice(0, 7)), hoje.slice(0, 7)])].sort();
    if (!faturaFiltro.ym || !meses.includes(faturaFiltro.ym)) faturaFiltro.ym = hoje.slice(0, 7);
    const doMesB = (ym) => gs.filter(g => g.data.slice(0, 7) === ym);
    $("g-filtro-fatura").innerHTML = meses.map(ym => `<option value="${ym}">${nomeMesCurto(ym)} · ${fmt(doMesB(ym).reduce((a, g) => a + g.valor, 0))}</option>`).join("");
    $("g-filtro-fatura").value = faturaFiltro.ym;
    const itens = doMesB(faturaFiltro.ym).sort((a, b) => b.data.localeCompare(a.data));
    corpo.innerHTML = itens.length ? itens.map(g => linha(g, "—", g.valor)).join("") : `<tr><td colspan="6" class="muted">Nenhum gasto neste mês.</td></tr>`;
    $("gastos-resumo").innerHTML = `${itens.length} gasto(s) · saldo atual ${fmt(saldoBeneficio(c))} <span class="tag-fatura">fora do orçamento</span>`;
    $("gastos-total").textContent = fmt(itens.reduce((a, g) => a + g.valor, 0));
    return;
  }
  $("gastos-titulo").textContent = "Gastos da fatura";
  const fats = faturasDoCartao(c), aberta = faturaDaCompra(c, hoje);
  const meses = [...new Set([...fats.keys(), aberta])].sort();
  if (!faturaFiltro.ym || !meses.includes(faturaFiltro.ym)) faturaFiltro.ym = aberta;
  $("g-filtro-fatura").innerHTML = meses.map(ym => `<option value="${ym}">Fatura ${nomeMesCurto(ym)}${ym === aberta ? " (aberta)" : ym < aberta ? " (fechada)" : ""} · ${fmt(fats.get(ym)?.total || 0)}</option>`).join("");
  $("g-filtro-fatura").value = faturaFiltro.ym;
  const f = fats.get(faturaFiltro.ym), itens = f ? [...f.itens].sort((a, b) => b.g.data.localeCompare(a.g.data)) : [];
  corpo.innerHTML = itens.length ? itens.map(it => linha(it.g, it.n > 1 ? `${it.k}/${it.n}` : "à vista", it.valor)).join("") : `<tr><td colspan="6" class="muted">Nenhum gasto nesta fatura.</td></tr>`;
  const t = state.transacoes.find(x => x.id === idFatura(c.id, faturaFiltro.ym)), venc = vencimentoFatura(c, faturaFiltro.ym);
  $("gastos-resumo").innerHTML = `${itens.length} gasto(s) · vence a ${dataBR(venc)}${t && t.pago ? ' <span class="tag-fatura">paga</span>' : ""}`;
  $("gastos-total").textContent = fmt(f ? f.total : 0);
}
function previsaoGasto() {
  const c = state.cartoes.find(x => x.id === $("g-cartao").value), d = $("g-data").value, v = Number($("g-valor").value), n = Number($("g-parcelas").value) || 1;
  $("g-parcelas-wrap").hidden = ehBeneficio(c);
  if (!c || !d) { $("g-previsao").textContent = ""; return; }
  if (ehBeneficio(c)) {
    const s = saldoBeneficio(c) + (gastoEditando ? (state.gastosCartao.find(x => x.id === gastoEditando)?.valor || 0) : 0), fica = s - (v || 0);
    $("g-previsao").innerHTML = `Desconta do saldo do cartão${v > 0 ? `: fica com <strong class="${fica < 0 ? "neg" : ""}">${fmt(fica)}</strong>` : ` (saldo ${fmt(s)})`}. Não entra no orçamento.${fica < 0 && v > 0 ? " O saldo não chega: a diferença sai de outro meio de pagamento." : ""}`;
    return;
  }
  const ym = faturaDaCompra(c, d), venc = dataBR(vencimentoFatura(c, ym));
  $("g-previsao").textContent = n > 1
    ? `Entra na fatura de ${nomeMesCurto(ym)} (vence a ${venc}) e nas ${n - 1} seguintes${v > 0 ? `: ${n}x de ${fmt(Math.round(v / n * 100) / 100)}` : ""}.`
    : `Entra na fatura de ${nomeMesCurto(ym)}, que vence a ${venc}.`;
}
["g-cartao", "g-data", "g-valor", "g-parcelas"].forEach(id => $(id).addEventListener("input", previsaoGasto));
$("g-cartao").addEventListener("change", previsaoGasto);
$("form-gasto").addEventListener("submit", (e) => {
  e.preventDefault();
  const c = state.cartoes.find(x => x.id === $("g-cartao").value);
  const g = { cartaoId: $("g-cartao").value, data: $("g-data").value, descricao: $("g-descricao").value.trim(), categoria: $("g-categoria").value.trim(), valor: Math.round(Number($("g-valor").value) * 100) / 100, parcelas: ehBeneficio(c) ? 1 : (Number($("g-parcelas").value) || 1) };
  if (!c || !g.data || !g.descricao || !(g.valor > 0)) { toast("Preencha cartão, data, descrição e valor."); return; }
  if (gastoEditando) { const i = state.gastosCartao.findIndex(x => x.id === gastoEditando); if (i > -1) state.gastosCartao[i] = { ...state.gastosCartao[i], ...g }; toast("Gasto atualizado."); }
  else { state.gastosCartao.push({ id: uid(), ...g, criadoEm: new Date().toISOString() }); toast(ehBeneficio(c) ? `Gasto lançado. Saldo do ${c.nome}: ${fmt(saldoBeneficio(c))}.` : g.parcelas > 1 ? `Gasto lançado em ${g.parcelas} parcelas.` : "Gasto lançado no cartão."); }
  faturaFiltro = { cartao: g.cartaoId, ym: ehBeneficio(c) ? g.data.slice(0, 7) : faturaDaCompra(c, g.data) };
  limparGasto(); fecharPainel(); sincronizarFaturas(); salvar(); render();
});
function limparGasto() { gastoEditando = null; ["g-descricao", "g-categoria", "g-valor"].forEach(id => $(id).value = ""); $("g-parcelas").value = "1"; $("g-data").value = hojeISO(); $("g-salvar").textContent = "Lançar gasto"; $("g-cancelar").hidden = true; $("gasto-titulo").textContent = "Lançar gasto num cartão"; }
$("g-cancelar").addEventListener("click", () => { limparGasto(); previsaoGasto(); fecharPainel(); });
$("gasto-fechar").addEventListener("click", () => { limparGasto(); fecharPainel(); });
$("g-filtro-cartao").addEventListener("change", (e) => { faturaFiltro = { cartao: e.target.value, ym: null }; renderCartoes(); });
$("g-filtro-fatura").addEventListener("change", (e) => { faturaFiltro.ym = e.target.value; renderCartoes(); });
$("lista-gastos").addEventListener("click", async (e) => {
  const ed = e.target.closest("[data-gasto-editar]"), rm = e.target.closest("[data-gasto-remover]");
  if (ed) {
    const g = state.gastosCartao.find(x => x.id === ed.dataset.gastoEditar); if (!g) return;
    gastoEditando = g.id; $("g-cartao").value = g.cartaoId; $("g-data").value = g.data; $("g-descricao").value = g.descricao; $("g-categoria").value = g.categoria; $("g-valor").value = g.valor; $("g-parcelas").value = String(g.parcelas || 1);
    $("g-salvar").textContent = "Guardar"; $("g-cancelar").hidden = false; $("gasto-titulo").textContent = "Editar gasto"; previsaoGasto();
    $("card-gasto").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  if (rm) {
    const g = state.gastosCartao.find(x => x.id === rm.dataset.gastoRemover); if (!g) return;
    if (!await perguntar(`Remover "${g.descricao}" (${fmt(g.valor)}${g.parcelas > 1 ? `, todas as ${g.parcelas} parcelas` : ""})?`, "Remover")) return;
    state.gastosCartao = state.gastosCartao.filter(x => x.id !== g.id); sincronizarFaturas(); salvar(); render(); toast("Gasto removido.");
  }
});
function formCartao(c, tipoNovo) {
  const tipo = c ? (c.tipo || "credito") : (tipoNovo || "credito"), ben = tipo === "beneficio";
  const cor = c?.cor || CORES_CC[(state.cartoes.length + (ben ? 1 : 0)) % CORES_CC.length];
  abrirModal({ titulo: c ? "Editar cartão" : ben ? "Novo cartão de benefício" : "Novo cartão de crédito",
    sub: ben ? "Refeição, alimentação, presente… Só controla o saldo: os gastos não entram no orçamento." : "A fatura entra no orçamento no dia do vencimento.",
    ok: c ? "Guardar" : "Adicionar cartão",
    campos: `${c ? "" : `<div class="seg" role="radiogroup" style="margin-bottom:4px"><label><input type="radio" name="cc-tipo" value="credito" ${ben ? "" : "checked"}><span>Crédito</span></label><label><input type="radio" name="cc-tipo" value="beneficio" ${ben ? "checked" : ""}><span>Benefício</span></label></div>`}
      <label>Nome do cartão<input type="text" id="cc-nome" placeholder="${ben ? "Ex.: Cartão refeição da empresa" : "Ex.: Visa do banco"}" value="${esc(c?.nome || "")}" required></label>
      ${ben ? `<label>Tipo de benefício<select id="cc-subtipo">${SUBTIPOS_BEN.map(x => `<option ${x === (c?.subtipo || "Refeição") ? "selected" : ""}>${x}</option>`).join("")}</select></label>
      <label>Saldo atual do cartão<input type="number" id="cc-saldo" min="0" step="0.01" value="${c ? saldoBeneficio(c) : ""}" placeholder="0,00"></label>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><label>Recarga mensal (opcional)<input type="number" id="cc-rec" min="0" step="0.01" value="${c?.recarga?.valor || ""}" placeholder="0,00"></label>
      <label>Dia da recarga<input type="number" id="cc-recdia" min="1" max="31" value="${c?.recarga?.dia || ""}"></label></div>`
      : `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><label>Dia do fecho<input type="number" id="cc-fecho" min="1" max="31" value="${c?.fecho || ""}" required></label>
      <label>Dia do vencimento<input type="number" id="cc-venc" min="1" max="31" value="${c?.vencimento || ""}" required></label></div>
      <label>Limite (opcional)<input type="number" id="cc-limite" min="0" step="0.01" value="${c?.limite || ""}" placeholder="0,00"></label>`}
      <div><span class="muted small">Cor</span><div class="cores-cc">${CORES_CC.map(x => `<label><input type="radio" name="cc-cor" value="${x}" ${x === cor ? "checked" : ""}><span style="background:${x}"></span></label>`).join("")}</div></div>
      ${c ? `<button type="button" class="btn btn-ghost" id="cc-apagar" style="color:var(--neg);margin-top:6px">Apagar este cartão</button>` : ""}`,
    onOk: () => {
      const nome = $("cc-nome").value.trim(), corSel = (document.querySelector('input[name="cc-cor"]:checked') || {}).value || cor;
      if (!nome) { toast("Dê um nome ao cartão."); return false; }
      let dados;
      if (ben) {
        const rec = Number($("cc-rec").value) || 0, dia = Number($("cc-recdia").value) || 0;
        if (rec > 0 && !(dia >= 1 && dia <= 31)) { toast("Indique o dia da recarga (1 a 31)."); return false; }
        const novoSaldo = Number($("cc-saldo").value) || 0;
        dados = { nome, tipo: "beneficio", subtipo: $("cc-subtipo").value, cor: corSel, recarga: { valor: rec, dia } };
        // só reinicia o saldo se a pessoa o mudou (ou se é um cartão novo)
        if (!c || Math.abs(novoSaldo - saldoBeneficio(c)) > 0.004) Object.assign(dados, { saldoInicial: novoSaldo, saldoData: hojeISO(), saldoEm: new Date().toISOString() });
      } else {
        const fecho = Number($("cc-fecho").value), venc = Number($("cc-venc").value);
        if (!(fecho >= 1 && fecho <= 31) || !(venc >= 1 && venc <= 31)) { toast("Preencha os dias do fecho e do vencimento (1 a 31)."); return false; }
        dados = { nome, tipo: "credito", fecho, vencimento: venc, limite: Number($("cc-limite").value) || 0, cor: corSel };
      }
      if (c) Object.assign(c, dados); else { const novo = { id: uid(), ...dados }; state.cartoes.push(novo); faturaFiltro = { cartao: novo.id, ym: null }; }
      sincronizarFaturas(); salvar(); render();
      toast(c ? "Cartão atualizado." : ben ? "Cartão de benefício adicionado. Lance os gastos para acompanhar o saldo." : "Cartão adicionado. Já pode lançar gastos.");
    } });
  document.querySelectorAll('input[name="cc-tipo"]').forEach(r => r.addEventListener("change", () => { fecharModal(); formCartao(null, r.value); }));
  const ap = $("cc-apagar");
  if (ap) ap.addEventListener("click", async () => {
    fecharModal();
    const n = state.gastosCartao.filter(g => g.cartaoId === c.id).length;
    if (!await perguntar(`Apagar o cartão "${c.nome}"${n ? ` e os ${n} gastos lançados nele` : ""}?${ehCredito(c) ? " As faturas já pagas ficam no histórico." : ""}`, "Apagar")) return;
    state.cartoes = state.cartoes.filter(x => x.id !== c.id); state.gastosCartao = state.gastosCartao.filter(g => g.cartaoId !== c.id);
    sincronizarFaturas(); salvar(); render(); toast("Cartão apagado.");
  });
}
function acertarSaldoBeneficio(c) {
  abrirModal({ titulo: `Saldo do ${c.nome}`, sub: "Escreva o saldo que aparece na app do cartão.", ok: "Guardar",
    campos: `<label>Saldo atual<input type="number" id="cb-saldo" min="0" step="0.01" value="${saldoBeneficio(c)}"></label>`,
    onOk: () => { c.saldoInicial = Number($("cb-saldo").value) || 0; c.saldoData = hojeISO(); c.saldoEm = new Date().toISOString(); salvar(); render(); toast("Saldo do cartão atualizado."); } });
}
$("btn-novo-cartao").addEventListener("click", () => formCartao(null));
$("cartoes-grid").addEventListener("click", (e) => {
  const ed = e.target.closest("[data-cc-editar]"), ver = e.target.closest("[data-cc-ver]"), sd = e.target.closest("[data-cc-saldo]");
  if (ed) formCartao(state.cartoes.find(c => c.id === ed.dataset.ccEditar));
  if (ver) balaoCartao(ver.dataset.ccVer, null, ver);
  if (sd) acertarSaldoBeneficio(state.cartoes.find(c => c.id === sd.dataset.ccSaldo));
  const cc = e.target.closest(".cc");
  if (cc && !e.target.closest("button")) { const b = cc.querySelector("[data-cc-ver]"); if (b) balaoCartao(b.dataset.ccVer, null, cc); }
});

/* ---------- Antecipar pagamentos (versão 1.1, sugestões dos testadores) ----------
   Antecipação de fatura: lançamento já pago (origem "antecipacao", cartaoId, faturaMes) que sai do saldo hoje
   e é abatido na fatura. Se cobrir a fatura toda, a fatura fica paga sozinha (quitadaAntecip). */
function antecipadoFatura(cid, ym) {
  return r2(state.transacoes.filter(t => t.origem === "antecipacao" && t.cartaoId === cid && t.faturaMes === ym).reduce((a, t) => a + t.valor, 0));
}
// Faturas deste cartão que ainda têm valor por pagar (fechadas por pagar, a aberta e as seguintes com parcelas).
function faturasEmAberto(c) {
  if (!ehCredito(c)) return [];
  const lista = [];
  for (const f of faturasDoCartao(c).values()) {
    const t = state.transacoes.find(x => x.id === idFatura(c.id, f.ym));
    if (t && t.pago) continue;
    const antecipado = antecipadoFatura(c.id, f.ym), falta = r2(f.total - antecipado);
    if (falta > 0.004) lista.push({ ym: f.ym, total: f.total, antecipado, falta, venc: vencimentoFatura(c, f.ym) });
  }
  return lista.sort((a, b) => a.ym.localeCompare(b.ym));
}
function anteciparFatura(cid, ymPref, valorSug) {
  const c = state.cartoes.find(x => x.id === cid); if (!c) return;
  const abertas = faturasEmAberto(c);
  if (!abertas.length) { toast("Este cartão não tem faturas por pagar."); return; }
  fecharBalao();
  const sel = abertas.find(a => a.ym === ymPref) || abertas[0];
  const ini = valorSug > 0 ? Math.min(r2(valorSug), sel.falta) : sel.falta;
  abrirModal({
    titulo: `Antecipar pagamento · ${c.nome}`,
    sub: "Pague já a fatura toda ou só uma parte. O valor sai do saldo hoje e é abatido na fatura.",
    campos: `<label>Fatura<select id="af-fatura">${abertas.map(a => `<option value="${a.ym}" ${a.ym === sel.ym ? "selected" : ""}>${nomeMesCurto(a.ym)} · vence ${dataBR(a.venc)} · falta ${fmt(a.falta)}</option>`).join("")}</select></label>
      <label>Valor a antecipar (${SIMB()})<input type="number" step="0.01" min="0.01" id="af-valor" value="${ini}" required></label>
      <div class="chips-valor"><button type="button" data-af="tudo">Fatura toda</button><button type="button" data-af="metade">Metade</button></div>
      <label>Data do pagamento<input type="date" id="af-data" value="${hojeISO()}" required></label>
      <p class="muted small" id="af-info"></p>`,
    ok: "Antecipar ✓",
    onOk: () => {
      const ym = $("af-fatura").value, a = abertas.find(x => x.ym === ym), v = r2(Number($("af-valor").value)), data = $("af-data").value || hojeISO();
      if (!a || !(v > 0)) { toast("Escreva o valor a antecipar."); return false; }
      if (v > a.falta + 0.004) { toast(`Na fatura de ${nomeMesCurto(ym)} só faltam ${fmt(a.falta)}.`); return false; }
      state.transacoes.push(normalizarTransacao({ id: uid(), data, descricao: `Antecipação fatura ${c.nome} (${nomeMesCurto(ym)})`, tipo: "despesa", categoria: "Cartão de crédito",
        valor: v, origem: "antecipacao", cartaoId: c.id, faturaMes: ym, pago: true, pagoEm: data, nota: `Abatido na fatura que vence a ${dataBR(a.venc)}` }));
      if (temSaldoReal()) state.config.saldoReal.valor = r2(state.config.saldoReal.valor - v);
      sincronizarFaturas(); salvar(); render();
      const falta = r2(a.falta - v);
      toast(falta > 0.004 ? `Antecipou ${fmt(v)}. Na fatura de ${nomeMesCurto(ym)} ficam a faltar ${fmt(falta)}.` : `Fatura de ${nomeMesCurto(ym)} paga por antecipação. 🎉`);
    },
  });
  const info = () => {
    const a = abertas.find(x => x.ym === $("af-fatura").value), v = Number($("af-valor").value) || 0; if (!a) return;
    const falta = r2(a.falta - v);
    $("af-info").textContent = v > a.falta + 0.004 ? `Só faltam ${fmt(a.falta)} nesta fatura.` : falta > 0.004 ? `No vencimento (${dataBR(a.venc)}) fica a pagar ${fmt(falta)}.` : "A fatura fica paga.";
  };
  $("af-fatura").addEventListener("change", () => { const a = abertas.find(x => x.ym === $("af-fatura").value); if (a) $("af-valor").value = a.falta; info(); });
  $("af-valor").addEventListener("input", info);
  document.querySelectorAll("[data-af]").forEach(b => b.addEventListener("click", () => {
    const a = abertas.find(x => x.ym === $("af-fatura").value); if (!a) return;
    $("af-valor").value = b.dataset.af === "metade" ? r2(a.falta / 2) : a.falta; info();
  }));
  info();
}
async function desfazerAntecipacao(t) {
  if (!await perguntar(`Desfazer a antecipação de ${fmt(t.valor)}?\nO valor volta ao saldo e à fatura.`, "Desfazer")) return;
  state.transacoes = state.transacoes.filter(x => x.id !== t.id);
  if (t.pago && temSaldoReal()) state.config.saldoReal.valor = r2(state.config.saldoReal.valor + t.valor);
  sincronizarFaturas(); salvar(); render(); toast("Antecipação desfeita.");
}

/* ---------- Balão: detalhes junto ao que se tocou, sem descer a página ----------
   No ecrã grande aparece ao lado do item; no telemóvel sobe do fundo do ecrã. */
let balaoAncora = null, balaoAtual = null;
function garantirBalao() {
  if ($("balao")) return;
  document.body.insertAdjacentHTML("beforeend", `<div id="balao-fundo" class="balao-fundo" hidden></div>
    <div id="balao" class="balao" role="dialog" aria-modal="false" hidden><button type="button" class="balao-x" id="balao-x" aria-label="Fechar">✕</button><div id="balao-corpo"></div></div>`);
  $("balao-x").addEventListener("click", fecharBalao);
  $("balao-fundo").addEventListener("click", fecharBalao);
}
const balaoFolha = () => window.innerWidth <= 640;
function abrirBalao(ancora, html, chave) {
  garantirBalao();
  const b = $("balao");
  $("balao-corpo").innerHTML = html; balaoAncora = ancora || balaoAncora; balaoAtual = chave || null;
  b.hidden = false; b.classList.toggle("folha", balaoFolha()); $("balao-fundo").hidden = !balaoFolha();
  if (balaoFolha()) { b.style.top = b.style.left = ""; return; }
  const r = (balaoAncora && document.contains(balaoAncora) ? balaoAncora : document.body).getBoundingClientRect();
  const w = b.offsetWidth, h = b.offsetHeight;
  let top = r.bottom + 8; if (top + h > window.innerHeight - 8 && r.top - h - 8 > 8) top = r.top - h - 8;
  const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
  b.style.top = Math.max(8, top) + window.scrollY + "px"; b.style.left = left + window.scrollX + "px";
}
function fecharBalao() { const b = $("balao"); if (!b || b.hidden) return; b.hidden = true; $("balao-fundo").hidden = true; balaoAtual = null; }
function atualizarBalao() { // depois de uma alteração, redesenha o balão aberto (ou fecha se o item desapareceu)
  if (!balaoAtual || !$("balao") || $("balao").hidden) return;
  const [tipo, a, b] = balaoAtual.split("|");
  if (tipo === "cc") balaoCartao(a, b || null); else if (tipo === "t") balaoLancamento(a); else if (tipo === "prox") balaoProximas();
}
const linhaBalao = (esq, sub, dir, cls = "", extra = "") => `<li class="${cls}"><span>${esq}${sub ? `<small>${sub}</small>` : ""}</span><b>${dir}</b>${extra}</li>`;

function balaoCartao(cid, ym, ancora) {
  const c = state.cartoes.find(x => x.id === cid); if (!c) return;
  const hoje = hojeISO();
  if (ehBeneficio(c)) {
    const gs = state.gastosCartao.filter(g => g.cartaoId === c.id);
    const meses = [...new Set([...gs.map(g => g.data.slice(0, 7)), hoje.slice(0, 7)])].sort();
    if (!ym || !meses.includes(ym)) ym = hoje.slice(0, 7);
    const i = meses.indexOf(ym), itens = gs.filter(g => g.data.slice(0, 7) === ym).sort((a, b) => b.data.localeCompare(a.data));
    abrirBalao(ancora, `<div class="balao-tit" style="--cc:${esc(c.cor || CORES_CC[1])}"><i></i>${esc(c.nome)}</div>
      <div class="balao-nav"><button type="button" data-bc-ym="${meses[i - 1] || ""}" ${i > 0 ? "" : "disabled"} aria-label="Mês anterior">‹</button><span>${nomeMesCurto(ym)}</span><button type="button" data-bc-ym="${meses[i + 1] || ""}" ${i < meses.length - 1 ? "" : "disabled"} aria-label="Mês seguinte">›</button></div>
      <ul class="balao-lista">${itens.map(g => linhaBalao(esc(g.descricao), `${dataBR(g.data).slice(0, 5)} · ${esc(g.categoria)}`, `−${fmt(g.valor)}`, "", `<button type="button" class="icon-btn" data-bc-editar="${esc(g.id)}" aria-label="Editar">✏️</button><button type="button" class="icon-btn" data-bc-apagar="${esc(g.id)}" aria-label="Remover">🗑️</button>`)).join("") || `<li class="vazio">Nenhum gasto neste mês.</li>`}</ul>
      <div class="balao-total"><span>Gasto no mês</span><b>${fmt(itens.reduce((a, g) => a + g.valor, 0))}</b></div>
      <p class="muted small">Saldo atual ${fmt(saldoBeneficio(c))} · fora do orçamento</p>
      <div class="balao-acoes"><button type="button" class="btn btn-sm" data-bc-lancar="${esc(c.id)}">+ Lançar gasto</button></div>`, `cc|${c.id}|${ym}`);
    return;
  }
  const fats = faturasDoCartao(c), aberta = faturaDaCompra(c, hoje);
  const meses = [...new Set([...fats.keys(), aberta])].sort();
  if (!ym || !meses.includes(ym)) ym = (faturasEmAberto(c)[0] || {}).ym || aberta;
  if (!meses.includes(ym)) ym = aberta;
  const i = meses.indexOf(ym), f = fats.get(ym), itens = f ? [...f.itens].sort((a, b) => b.g.data.localeCompare(a.g.data)) : [];
  const t = state.transacoes.find(x => x.id === idFatura(c.id, ym)), venc = vencimentoFatura(c, ym), ant = antecipadoFatura(c.id, ym);
  const total = f ? f.total : 0, falta = r2(total - ant), paga = !!(t && t.pago);
  const estado = paga ? (t.quitadaAntecip ? "paga com antecipações" : "paga") : ym === aberta ? "aberta" : ym < aberta ? "fechada" : "próxima";
  abrirBalao(ancora, `<div class="balao-tit" style="--cc:${esc(c.cor || CORES_CC[0])}"><i></i>${esc(c.nome)}</div>
    <div class="balao-nav"><button type="button" data-bc-ym="${meses[i - 1] || ""}" ${i > 0 ? "" : "disabled"} aria-label="Fatura anterior">‹</button><span>Fatura ${nomeMesCurto(ym)} <small>${estado}</small></span><button type="button" data-bc-ym="${meses[i + 1] || ""}" ${i < meses.length - 1 ? "" : "disabled"} aria-label="Fatura seguinte">›</button></div>
    <ul class="balao-lista">${itens.map(it => linhaBalao(esc(it.g.descricao), `${dataBR(it.g.data).slice(0, 5)} · ${esc(it.g.categoria)}${it.n > 1 ? ` · ${it.k}/${it.n}` : ""}`, `−${fmt(it.valor)}`, "", `<button type="button" class="icon-btn" data-bc-editar="${esc(it.g.id)}" aria-label="Editar">✏️</button><button type="button" class="icon-btn" data-bc-apagar="${esc(it.g.id)}" aria-label="Remover">🗑️</button>`)).join("") || `<li class="vazio">Nenhum gasto nesta fatura.</li>`}</ul>
    <div class="balao-total"><span>Total · vence ${dataBR(venc)}</span><b>${fmt(total)}</b></div>
    ${ant > 0 ? `<div class="balao-total sub"><span>Já antecipado</span><b class="pos">−${fmt(ant)}</b></div><div class="balao-total"><span>Falta pagar</span><b>${fmt(Math.max(0, falta))}</b></div>` : ""}
    <div class="balao-acoes">${!paga && falta > 0.004 ? `<button type="button" class="btn btn-sm btn-primary" data-antecipar-cc="${esc(c.id)}" data-ym="${ym}">Antecipar pagamento</button>` : ""}<button type="button" class="btn btn-sm" data-bc-lancar="${esc(c.id)}">+ Lançar gasto</button></div>`, `cc|${c.id}|${ym}`);
}

function balaoLancamento(id, ancora) {
  const t = state.transacoes.find(x => x.id === id); if (!t) { fecharBalao(); return; }
  if (t.origem === "fatura" && t.cartaoId && state.cartoes.some(c => c.id === t.cartaoId)) { balaoCartao(t.cartaoId, t.faturaMes, ancora); return; }
  const hoje = hojeISO(), dv = dataVenc(t), rec = t.tipo === "receita", futuro = !t.pago && dv > hoje;
  const prox = t.serieId ? state.transacoes.filter(x => x.serieId === t.serieId && x.data > t.data).sort((a, b) => a.data.localeCompare(b.data)) : [];
  const estado = t.pago ? `${rec ? "Recebido" : "Pago"} a ${dataBR(t.pagoEm || t.data)}` : dv < hoje ? `Atrasado (venceu a ${dataBR(dv)})` : dv === hoje ? "Vence hoje" : `Vence a ${dataBR(dv)}`;
  let botao = "";
  if (t.origem === "antecipacao") botao = `<button type="button" class="btn btn-sm" data-confirmar="${esc(t.id)}">Desfazer antecipação</button>`;
  else if (!t.pago) botao = `<button type="button" class="btn btn-sm btn-primary" data-confirmar="${esc(t.id)}">${rec ? "Recebido ✓" : futuro ? "Pagar agora" : "Pago ✓"}</button>`;
  else botao = `<button type="button" class="btn btn-sm" data-confirmar="${esc(t.id)}">Desfazer confirmação</button>`;
  abrirBalao(ancora, `<div class="balao-tit"><i style="background:var(--${rec ? "pos" : "neg"})"></i>${esc(t.descricao)}</div>
    <div class="balao-valor ${rec ? "pos" : "neg"}">${rec ? "+" : "−"}${fmt(t.valor)}</div>
    <ul class="balao-lista info">
      ${linhaBalao("Estado", "", esc(estado), t.pago ? "ok" : dv < hoje ? "atr" : "")}
      ${linhaBalao("Categoria", "", esc(t.categoria))}
      ${t.serieId ? linhaBalao("Repete-se", "", prox.length ? `mais ${prox.length} · próximo ${dataBR(dataVenc(prox[0]))}` : "último da série") : ""}
      ${t.nota ? linhaBalao("Nota", "", esc(t.nota)) : ""}
    </ul>
    ${futuro && !rec ? `<p class="muted small">Pagar agora antecipa esta conta: sai do saldo hoje e deixa de contar no dia ${Number(dv.slice(8, 10))}. Os meses seguintes não mudam.</p>` : ""}
    <div class="balao-acoes">${botao}${t.origem === "antecipacao" ? "" : `<button type="button" class="btn btn-sm" data-ajustar="${esc(t.id)}">Ajustar valor</button>`}<button type="button" class="btn btn-sm btn-ghost" data-balao-editar="${esc(t.id)}">Editar</button></div>`, `t|${t.id}`);
}

// Contas das próximas semanas que podem ser pagas já (evita sustos no início do mês seguinte).
function proximasParaAntecipar() {
  const hoje = hojeISO(), de = somarDias(hoje, 7), ate = somarDias(hoje, 62);
  return state.transacoes.filter(t => !t.pago && t.tipo === "despesa" && dataVenc(t) > de && dataVenc(t) <= ate && t.valor > 0)
    .sort((a, b) => dataVenc(a).localeCompare(dataVenc(b)));
}
function balaoProximas(ancora) {
  const lista = proximasParaAntecipar();
  abrirBalao(ancora, `<div class="balao-tit"><i style="background:var(--brand)"></i>Antecipar contas</div>
    <p class="muted small" style="margin:0 0 8px">Contas das próximas semanas. Pagar já o que puder evita sustos no início do mês.</p>
    <ul class="balao-lista">${lista.map(t => {
      const cc = t.origem === "fatura" && state.cartoes.find(c => c.id === t.cartaoId);
      const acao = cc ? `<button type="button" class="btn btn-sm" data-antecipar-cc="${esc(cc.id)}" data-ym="${esc(t.faturaMes)}">Antecipar</button>` : `<button type="button" class="btn btn-sm" data-confirmar="${esc(t.id)}">Pagar agora</button>`;
      return linhaBalao(esc(t.descricao), `vence ${dataBR(dataVenc(t))}${t.serieId ? " · 🔄" : ""}`, `−${fmt(t.valor)}`, "", acao);
    }).join("") || `<li class="vazio">Não há contas nas próximas semanas. 🎉</li>`}</ul>`, "prox");
}

document.addEventListener("click", (e) => {
  const bt = e.target.closest("[data-balao-t]");
  if (bt) { e.preventDefault(); balaoLancamento(bt.dataset.balaoT, bt); return; }
  const ac = e.target.closest("[data-antecipar-cc]");
  if (ac) { e.preventDefault(); anteciparFatura(ac.dataset.anteciparCc, ac.dataset.ym || null, Number(ac.dataset.valor) || 0); return; }
  const b = $("balao"); if (!b || b.hidden) return;
  if (b.contains(e.target)) {
    const nav = e.target.closest("[data-bc-ym]"); if (nav && nav.dataset.bcYm) { const [, cid] = (balaoAtual || "").split("|"); balaoCartao(cid, nav.dataset.bcYm); return; }
    const ed = e.target.closest("[data-bc-editar]");
    if (ed) { fecharBalao(); const g = state.gastosCartao.find(x => x.id === ed.dataset.bcEditar); if (!g) return;
      gastoEditando = g.id; $("g-cartao").value = g.cartaoId; $("g-data").value = g.data; $("g-descricao").value = g.descricao; $("g-categoria").value = g.categoria; $("g-valor").value = g.valor; $("g-parcelas").value = String(g.parcelas || 1);
      $("g-salvar").textContent = "Guardar"; $("g-cancelar").hidden = false; $("gasto-titulo").textContent = "Editar gasto"; previsaoGasto();
      abrirPainel("card-gasto"); return; }
    const ap = e.target.closest("[data-bc-apagar]");
    if (ap) { const g = state.gastosCartao.find(x => x.id === ap.dataset.bcApagar); if (!g) return; const chave = balaoAtual; fecharBalao();
      perguntar(`Remover "${g.descricao}" (${fmt(g.valor)}${g.parcelas > 1 ? `, todas as ${g.parcelas} parcelas` : ""})?`, "Remover").then(ok => {
        if (!ok) return; state.gastosCartao = state.gastosCartao.filter(x => x.id !== g.id); sincronizarFaturas(); salvar(); render(); toast("Gasto removido.");
        const [, cid, ym] = (chave || "").split("|"); if (cid) balaoCartao(cid, ym || null, document.querySelector(`[data-cc-ver="${cid}"]`));
      }); return; }
    const la = e.target.closest("[data-bc-lancar]");
    if (la) { fecharBalao(); gastoRapido(la.dataset.bcLancar); return; }
    const edt = e.target.closest("[data-balao-editar]");
    if (edt) { fecharBalao(); editarTransacao(edt.dataset.balaoEditar); return; }
    if (e.target.closest("[data-confirmar],[data-ajustar]")) fecharBalao(); // a seguir abre o modal de confirmar/ajustar
    return;
  }
  // fora do balão fecha; mas não o clique que o acabou de abrir (botão, cartão)
  if (balaoAncora && balaoAncora.contains(e.target)) return;
  if (!e.target.closest("#modal") && !e.target.closest("[data-cc-ver]") && !e.target.closest(".cc")) fecharBalao();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && $("balao") && !$("balao").hidden && $("modal").hidden) fecharBalao();
  if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("[data-balao-t]")) { e.preventDefault(); e.target.click(); }
});
window.addEventListener("resize", () => { if ($("balao") && !$("balao").hidden && balaoAtual) atualizarBalao(); });
$("btn-antecipar-contas").addEventListener("click", (e) => balaoProximas(e.currentTarget));

/* Zuli amigo: quanto pode sair já da conta sem o saldo previsto ficar apertado até ao fim do mês seguinte. */
function folgaSegura() {
  if (!temSaldoReal()) return 0;
  const hoje = hojeISO(), ate = fimDoMes(somarMeses(mesDe(hoje), 1));
  const datas = new Set([hoje, fimDoMes(mesDe(hoje)), ate]);
  pendentesAte(ate).forEach(t => { const d = dataVenc(t); if (d >= hoje) datas.add(d); });
  const minimo = Math.min(...[...datas].map(d => saldoPrevisto(d)));
  const despMes = soma(doMes(mesDe(hoje)), "despesa");
  const colchao = Math.max(100, Math.round(despMes * 0.1));
  return r2(minimo - colchao);
}
function sugestaoAntecipar() {
  const folga = folgaSegura(); if (folga < 30) return null;
  const redondo = (v) => Math.max(10, Math.floor(v / 10) * 10);
  const hoje = hojeISO(); // faturas já vencidas não são "antecipar": o Zuli avisa delas como atrasadas
  const fats = state.cartoes.filter(ehCredito).flatMap(c => faturasEmAberto(c).map(a => ({ c, ...a }))).filter(a => a.venc > hoje).sort((a, b) => a.venc.localeCompare(b.venc));
  if (fats.length) {
    const a = fats[0], v = Math.min(a.falta, redondo(folga));
    return { txt: `Boa notícia! 🎉 Pelas minhas contas, este mês sobram uns <strong class="pos">${fmt(folga)}</strong> sem apertar. Que tal antecipar <strong>${fmt(v)}</strong> da fatura do <strong>${esc(a.c.nome)}</strong> (vence a ${dataBR(a.venc)})? O próximo mês fica mais leve.`,
      acao: `<button class="btn btn-sm btn-primary" data-antecipar-cc="${esc(a.c.id)}" data-ym="${a.ym}" data-valor="${v}">Antecipar</button>` };
  }
  const fimMes = fimDoMes(mesDe(hojeISO()));
  const conta = proximasParaAntecipar().find(t => dataVenc(t) > fimMes && t.valor <= folga && t.origem !== "fatura");
  if (conta) return { txt: `Vai sobrar uns <strong class="pos">${fmt(folga)}</strong> este mês. Se quiser começar o mês seguinte sem sustos, pode já pagar <strong>${esc(conta.descricao)}</strong> (${fmt(conta.valor)}), que vence a ${dataBR(dataVenc(conta))}.`,
    acao: `<button class="btn btn-sm btn-primary" data-confirmar="${esc(conta.id)}">Pagar agora</button>` };
  return { txt: `Vai sobrar uns <strong class="pos">${fmt(folga)}</strong> este mês e não há contas para antecipar. Que tal pôr uma parte na reserva? 💜`, acao: "" };
}

/* ---------- Mercado: as 6 maiores criptomoedas (CoinGecko, API pública) ---------- */
// Preço na moeda escolhida pela pessoa e em dólar. Stablecoins ficam de fora (valem sempre ~1 dólar).
const CG = "https://api.coingecko.com/api/v3";
const STABLES = new Set(["tether", "usd-coin", "dai", "first-digital-usd", "ethena-usde", "usds", "true-usd", "paypal-usd", "binance-usd", "usd1-wlfi", "frax", "pax-dollar"]);
const CRIPTO_KEY = "zf_cripto_cache";
let criptoCarregando = false;
function lerCacheCripto() { try { return JSON.parse(LS.get(CRIPTO_KEY) || "null"); } catch (e) { return null; } }
async function buscarCripto() {
  const moeda = MOEDA.toLowerCase();
  const r = await fetch(`${CG}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=20&page=1&sparkline=true&price_change_percentage=24h`);
  if (!r.ok) throw new Error("HTTP " + r.status);
  const lista = (await r.json()).filter(c => !STABLES.has(c.id) && !/usd/i.test(c.symbol)).slice(0, 6);
  let local = {};
  if (moeda !== "usd") {
    const r2 = await fetch(`${CG}/simple/price?ids=${lista.map(c => c.id).join(",")}&vs_currencies=${moeda}`);
    if (r2.ok) local = await r2.json();
  }
  const itens = lista.map(c => ({
    id: c.id, nome: c.name, simbolo: c.symbol, img: c.image,
    usd: c.current_price, local: moeda === "usd" ? c.current_price : (local[c.id] && local[c.id][moeda]),
    var24: c.price_change_percentage_24h, spark: (c.sparkline_in_7d && c.sparkline_in_7d.price || []).filter((_, i, a) => i % 4 === 0 || i === a.length - 1),
  }));
  const dados = { moeda: MOEDA, em: new Date().toISOString(), itens };
  LS.set(CRIPTO_KEY, JSON.stringify(dados));
  return dados;
}
function sparkSVG(v, sobe) {
  if (!v || v.length < 2) return "";
  const mn = Math.min(...v), mx = Math.max(...v), rg = (mx - mn) || 1, W = 96, H = 34;
  const d = v.map((p, i) => `${i ? "L" : "M"}${(i / (v.length - 1) * W).toFixed(1)},${(H - 3 - (p - mn) / rg * (H - 6)).toFixed(1)}`).join("");
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Últimos 7 dias"><path d="${d}" fill="none" stroke="${sobe ? "var(--pos)" : "var(--neg)"}" stroke-width="1.8" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
}
const fmtUSD = (v) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: v < 10 ? 4 : 2 }).format(v || 0);
function fmtLocal(v) { return new Intl.NumberFormat(MOEDAS[MOEDA][0], { style: "currency", currency: MOEDA, maximumFractionDigits: v < 10 ? 4 : 2 }).format(v || 0); }
function desenharCripto(dados, erro) {
  const el = $("cripto-lista");
  if (!dados || !dados.itens || !dados.itens.length) {
    el.innerHTML = `<p class="cripto-vazio">${erro ? "Não foi possível obter as cotações. Verifique a internet e toque em Atualizar." : "A carregar cotações…"}</p>`;
    return;
  }
  const mesmaMoeda = dados.moeda === MOEDA;
  el.innerHTML = dados.itens.map(c => {
    const sobe = (c.var24 || 0) >= 0;
    const principal = MOEDA === "USD" ? fmtUSD(c.usd) : (mesmaMoeda && c.local != null ? fmtLocal(c.local) : "—");
    return `<div class="cripto">
      <img src="${esc(c.img)}" alt="" loading="lazy" referrerpolicy="no-referrer">
      <div class="nome">${esc(c.nome)}<small>${esc(c.simbolo)}</small></div>
      ${sparkSVG(c.spark, sobe)}
      <div class="precos"><b>${principal}</b>${MOEDA === "USD" ? "" : `<small>${fmtUSD(c.usd)}</small><br>`}<span class="var ${sobe ? "pos" : "neg"}">${sobe ? "▲" : "▼"} ${Math.abs(c.var24 || 0).toFixed(2).replace(".", ",")}%</span></div>
    </div>`;
  }).join("");
  const quando = new Date(dados.em);
  $("mercado-info").textContent = `As 6 maiores por valor de mercado (sem stablecoins) · atualizado ${quando.toLocaleDateString("pt-PT")} às ${quando.toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })}${erro ? " · sem ligação, a mostrar a última leitura" : ""}.`;
}
async function renderMercado(forcar = false) {
  const cache = lerCacheCripto();
  const fresco = cache && cache.moeda === MOEDA && (Date.now() - new Date(cache.em).getTime() < 5 * 60 * 1000);
  desenharCripto(cache);
  if ((fresco && !forcar) || criptoCarregando) return;
  criptoCarregando = true; $("btn-mercado").disabled = true; $("btn-mercado").textContent = "A atualizar…";
  try { desenharCripto(await buscarCripto()); }
  catch (e) { desenharCripto(cache, true); }
  finally { criptoCarregando = false; $("btn-mercado").disabled = false; $("btn-mercado").textContent = "Atualizar"; }
}

/* ---------- Login ---------- */

function mostrarApp() { contarUmaVez("uso", "/app", "Usou o app"); avisoNovoEndereco(); if (NATIVO) appNativoAoEntrar(); $("login-section").hidden = true; $("app-section").hidden = false; $("cons-fab").hidden = false; limparForm(); irParaInicio();
  if (acaoPendente === "gasto") { acaoPendente = null; setTimeout(gastoRapido, 80); } }
/* ---------- Gasto rápido (atalho "Lançar gasto" no ícone do app: index.html?acao=gasto) ---------- */
let acaoPendente = new URLSearchParams(location.search).get("acao");
if (acaoPendente) try { history.replaceState(null, "", location.pathname); } catch (e) {}
function gastoRapido(cartaoPre) {
  const hoje = hojeISO(), cats = [...new Set(state.transacoes.filter(t => t.tipo === "despesa" && t.origem !== "fatura").map(t => t.categoria).concat(state.gastosCartao.map(g => g.categoria)))].slice(0, 40);
  const opts = `<option value="">Conta / dinheiro</option>` + state.cartoes.map(c => `<option value="${esc(c.id)}">${esc(c.nome)}${ehBeneficio(c) ? ` (${esc(c.subtipo || "benefício")}) · saldo ${fmt(saldoBeneficio(c))}` : " (crédito)"}</option>`).join("");
  abrirModal({ titulo: "Lançar gasto", sub: "Numa conta ou num cartão. Para contas futuras ou que se repetem, use Mais opções.", ok: "Lançar",
    campos: `<label>Valor<input type="number" id="gr-valor" inputmode="decimal" step="0.01" min="0.01" placeholder="0,00" required style="font-size:28px;font-weight:700"></label>
      <label>Descrição<input type="text" id="gr-desc" placeholder="Ex.: Almoço" required></label>
      <label>Pago com<select id="gr-onde">${opts}</select></label>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><label>Categoria<input type="text" id="gr-cat" list="gr-cats" placeholder="Ex.: Restaurantes"><datalist id="gr-cats">${cats.map(c => `<option value="${esc(c)}">`).join("")}</datalist></label>
      <label id="gr-parc-wrap" hidden>Parcelas<select id="gr-parc">${Array.from({ length: 24 }, (_, i) => `<option value="${i + 1}">${i ? i + 1 + "x" : "À vista"}</option>`).join("")}</select></label></div>
      <label>Data<input type="date" id="gr-data" value="${hoje}" required></label>
      <p class="muted small" id="gr-info" style="margin:0"></p>
      <button type="button" class="link-btn" id="gr-mais">Mais opções (vencimento, repetir todos os meses)</button>`,
    onOk: () => {
      const valor = Math.round(Number($("gr-valor").value) * 100) / 100, desc = $("gr-desc").value.trim(), cat = $("gr-cat").value.trim() || "Outros", onde = $("gr-onde").value, data = $("gr-data").value || hoje;
      if (!(valor > 0) || !desc) { toast("Escreva o valor e a descrição."); return false; }
      const c = state.cartoes.find(x => x.id === onde);
      if (c) {
        state.gastosCartao.push({ id: uid(), cartaoId: c.id, data, descricao: desc, categoria: cat, valor, parcelas: ehBeneficio(c) ? 1 : (Number($("gr-parc").value) || 1), criadoEm: new Date().toISOString() });
        sincronizarFaturas();
        toast(ehBeneficio(c) ? `Lançado no ${c.nome}. Saldo: ${fmt(saldoBeneficio(c))}.` : `Lançado no ${c.nome}: fatura de ${nomeMes(faturaDaCompra(c, data))}.`);
      } else if (data > hoje) { // gasto futuro: fica por pagar
        state.transacoes.push(normalizarTransacao({ id: uid(), data, descricao: desc, categoria: cat, tipo: "despesa", valor, pago: false }));
        toast(`Gasto lançado para ${dataBR(data)}.`);
      } else {
        const t = normalizarTransacao({ id: uid(), data, descricao: desc, categoria: cat, tipo: "despesa", valor, pago: true, pagoEm: data });
        if (temSaldoReal()) state.config.saldoReal.valor = Math.round((state.config.saldoReal.valor - valor) * 100) / 100;
        state.transacoes.push(t); toast("Gasto lançado — saldo real atualizado.");
      }
      LS.set("zf_gr_onde", onde); salvar(); render();
    } });
  const atualiza = () => {
    const c = state.cartoes.find(x => x.id === $("gr-onde").value), v = Number($("gr-valor").value) || 0;
    $("gr-parc-wrap").hidden = !c || ehBeneficio(c);
    const d = $("gr-data").value || hoje;
    $("gr-info").textContent = !c ? (d > hoje ? "Fica por pagar até ao dia escolhido." : "Sai do saldo real da conta.") : ehBeneficio(c) ? `Desconta do saldo do cartão${v ? `: fica ${fmt(saldoBeneficio(c) - v)}` : ""}. Não entra no orçamento.` : `Entra na fatura de ${nomeMes(faturaDaCompra(c, d))}.`;
    $("gr-mais").hidden = !!c;
  };
  const ult = cartaoPre || LS.get("zf_gr_onde"); if (ult !== null && (ult === "" || state.cartoes.some(c => c.id === ult))) $("gr-onde").value = ult;
  ["gr-onde", "gr-valor", "gr-parc", "gr-data"].forEach(id => $(id).addEventListener("input", atualiza)); $("gr-onde").addEventListener("change", atualiza);
  $("gr-mais").addEventListener("click", () => {
    const pre = { descricao: $("gr-desc").value.trim(), categoria: $("gr-cat").value.trim(), valor: $("gr-valor").value, data: $("gr-data").value };
    fecharModal(); novoLancamento("despesa", pre);
  });
  atualiza(); setTimeout(() => $("gr-valor").focus(), 60);
}
/* Painéis (formulário de lançamento e de gasto no cartão): abrem por cima do ecrã, as telas ficam limpas. */
function abrirPainel(id) {
  fecharBalao();
  document.querySelectorAll(".painel-form.aberto").forEach(el => el.classList.remove("aberto"));
  let f = $("painel-fundo");
  if (!f) { document.body.insertAdjacentHTML("beforeend", `<div id="painel-fundo" class="balao-fundo painel-fundo" hidden></div>`); f = $("painel-fundo"); f.addEventListener("click", () => { limparForm(); limparGasto(); fecharPainel(); }); }
  const el = $(id); if (el.parentElement !== document.body) document.body.appendChild(el); // fora das abas: abre em qualquer tela
  el.classList.add("aberto"); f.hidden = false; document.body.classList.add("com-painel");
  setTimeout(() => { const i = $(id).querySelector("input[type=text], input[type=number]"); if (i && !balaoFolha()) i.focus(); }, 60);
}
function fecharPainel() {
  document.querySelectorAll(".painel-form.aberto").forEach(el => el.classList.remove("aberto"));
  if ($("painel-fundo")) $("painel-fundo").hidden = true; document.body.classList.remove("com-painel");
}
function novoLancamento(tipo, pre) {
  limparForm();
  document.querySelector(`input[name="tipo"][value="${tipo}"]`).checked = true;
  $("form-titulo").textContent = tipo === "receita" ? "Nova receita" : "Nova despesa";
  if (pre) { if (pre.descricao) $("f-descricao").value = pre.descricao; if (pre.categoria) $("f-categoria").value = pre.categoria; if (pre.valor) $("f-valor").value = pre.valor; if (pre.data) $("f-data").value = pre.data; atualizarPagoWrap(); }
  $("btn-cancelar").hidden = false;
  abrirPainel("card-lancamento");
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && document.querySelector(".painel-form.aberto") && $("modal").hidden) { limparForm(); limparGasto(); fecharPainel(); } });
function irParaInicio() { viewAtual = "dashboard"; mesAtual = mesDe(hojeISO()); mostrarView("dashboard"); window.scrollTo({ top: 0 }); }
function mostrarLogin() { $("token-section").hidden = true; $("login-section").hidden = false; $("app-section").hidden = true; $("cons-fab").hidden = true; }

/* ---------- Senha de acesso (pedida sempre ao abrir) ----------
   Guarda só um "hash" PBKDF2 da senha em config.acesso (sincroniza com a nuvem: mesma senha em todos os aparelhos). */
let desbloqueado = false, nuvemVerificada = true;
async function hashSenha(senha, salt) {
  const enc = new TextEncoder();
  const chave = await crypto.subtle.importKey("raw", enc.encode(senha), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 150000 }, chave, 256);
  return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, "0")).join("");
}
const temSenha = () => !!(state.config.acesso && state.config.acesso.hash);
function atualizarLogin() {
  if (desbloqueado) return;
  const criar = !temSenha();
  const espera = criar && !nuvemVerificada;
  $("login-password2").hidden = !criar; $("login-password2").required = criar;
  $("login-nome").hidden = !criar; $("login-moeda").hidden = !criar;
  if (criar) $("login-moeda").value = MOEDA;
  $("login-password").autocomplete = criar ? "new-password" : "current-password";
  $("login-password").placeholder = criar ? "Crie uma senha (mín. 4)" : "Senha";
  $("login-sub").textContent = espera ? "A verificar…" : criar ? "Bem-vindo! Configure o seu app e crie uma senha." : (state.config.nome ? `Olá, ${state.config.nome}!` : "As suas finanças, organizadas.");
  $("login-btn").textContent = criar ? "Criar senha e entrar" : "Entrar";
  $("btn-esqueci").hidden = criar || !LS.get(TOKEN_KEY);
  $("login-btn").disabled = espera;
}
function bloquear() {
  if (NATIVO && window.anuncios) anuncios.esconder();
  desbloqueado = false; fecharModal && !$("modal").hidden && fecharModal();
  $("login-password").value = ""; $("login-password2").value = ""; $("login-msg").textContent = "";
  mostrarLogin(); atualizarLogin();
  setTimeout(() => { try { $("login-password").focus(); } catch (e) {} }, 50);
}
$("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = (t) => { $("login-msg").textContent = t; $("login-msg").style.color = "var(--neg)"; };
  const senha = $("login-password").value;
  if (!temSenha()) {
    if (!nuvemVerificada) return;
    if (senha.length < 4) return msg("A senha precisa de pelo menos 4 caracteres.");
    if (senha !== $("login-password2").value) return msg("As duas senhas não são iguais.");
    const salt = Math.random().toString(36).slice(2) + Date.now().toString(36);
    state.config.acesso = { salt, hash: await hashSenha(senha, salt), criadaEm: new Date().toISOString() };
    state.config.nome = $("login-nome").value.trim();
    state.config.moeda = $("login-moeda").value; definirMoeda(state.config.moeda);
    salvar();
  } else {
    const a = state.config.acesso;
    if (await hashSenha(senha, a.salt) !== a.hash) { $("login-password").value = ""; return msg("Senha incorreta."); }
  }
  desbloqueado = true; $("login-msg").textContent = ""; $("login-password").value = ""; $("login-password2").value = "";
  mostrarApp();
});
$("btn-logout").addEventListener("click", () => bloquear());

/* ---------- Esqueci a senha ----------
   Sem servidor: prova-se a posse do app com o token de ativação guardado neste aparelho.
   Os dados ficam intactos; só a senha é trocada. 5 tentativas erradas → espera 5 minutos. */
function esqueciSenha() {
  const k = "zf_recuperar";
  const lerB = () => { try { return JSON.parse(LS.get(k)) || { n: 0, ate: 0 }; } catch (e) { return { n: 0, ate: 0 }; } };
  const bloq = lerB();
  if (bloq.ate > Date.now()) { $("login-msg").textContent = `Muitas tentativas. Tente de novo daqui a ${Math.ceil((bloq.ate - Date.now()) / 60000)} min.`; return; }
  abrirModal({ titulo: "Criar uma senha nova", ok: "Guardar e entrar",
    sub: NATIVO && !PRO ? "Escreva o código de recuperação que o app lhe mostrou quando criou a senha (começa por ZF-). Os seus dados ficam como estão."
      : "Escreva o token de ativação que recebeu na compra (começa por ZF-). Os seus dados ficam como estão.",
    campos: `<label>Token de ativação<input type="text" id="rec-token" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ZF-XXXXXXXXXXXX"></label>
      <label>Senha nova<input type="password" id="rec-senha" autocomplete="new-password" placeholder="Mín. 4 caracteres"></label>
      <label>Repita a senha nova<input type="password" id="rec-senha2" autocomplete="new-password"></label>`,
    onOk: () => {
      const b = lerB();
      if (b.ate > Date.now()) { toast(`Muitas tentativas. Espere ${Math.ceil((b.ate - Date.now()) / 60000)} min.`); return false; }
      if (normToken($("rec-token").value) !== LS.get(TOKEN_KEY)) {
        b.n++; if (b.n >= 5) { b.n = 0; b.ate = Date.now() + 5 * 60000; }
        LS.set(k, JSON.stringify(b)); toast(b.ate > Date.now() ? "Token errado. Espere 5 minutos para tentar de novo." : "Este não é o token deste aparelho."); return false;
      }
      const senha = $("rec-senha").value;
      if (senha.length < 4) { toast("A senha precisa de pelo menos 4 caracteres."); return false; }
      if (senha !== $("rec-senha2").value) { toast("As duas senhas não são iguais."); return false; }
      const salt = Math.random().toString(36).slice(2) + Date.now().toString(36);
      hashSenha(senha, salt).then((hash) => {
        state.config.acesso = { salt, hash, criadaEm: new Date().toISOString() };
        salvar(); LS.del(k);
        desbloqueado = true; $("login-msg").textContent = ""; $("login-password").value = "";
        mostrarApp(); toast("Senha nova guardada.");
      }).catch((e) => { registarErro("recuperar", e); toast("Não consegui guardar a senha. Tente de novo."); });
      return true;
    } });
}
$("btn-esqueci").addEventListener("click", esqueciSenha);
$("btn-gasto-rapido").addEventListener("click", gastoRapido);

/* ---------- Ocultar valores (borrar) ---------- */
// Marca cada valor em € ou R$ do ecrã com <span class="money">; com o modo privado ligado ficam borrados.
const RE_VALOR = /(?:[+\-−]\s?)?(?:(?:R\$|US\$|\$|£|€)\s?\d[\d.,\u00a0\u202f]*\d|\d[\d.,\u00a0\u202f]*\d?\s?(?:€|£|US\$|R\$|\$))/g;
const SALTAR = ".vz,.mercado,.cons-noticias,script,style,svg,input,textarea,select,option,.euro-card,#fx-pill,#modal,#login-section";
function marcarValores(raiz) {
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, { acceptNode: (n) => {
    if (!n.nodeValue || !/\d/.test(n.nodeValue) || !/[€$£]/.test(n.nodeValue)) return NodeFilter.FILTER_REJECT;
    return n.parentElement && n.parentElement.closest(SALTAR) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
  } });
  const nos = []; while (w.nextNode()) nos.push(w.currentNode);
  for (const n of nos) {
    const t = n.nodeValue; RE_VALOR.lastIndex = 0; if (!RE_VALOR.test(t)) continue; RE_VALOR.lastIndex = 0;
    const frag = document.createDocumentFragment(); let i = 0, m;
    while ((m = RE_VALOR.exec(t))) {
      if (m.index > i) frag.appendChild(document.createTextNode(t.slice(i, m.index)));
      const sp = document.createElement("z-v"); sp.className = "vz"; sp.textContent = m[0]; frag.appendChild(sp); i = m.index + m[0].length;
    }
    if (i < t.length) frag.appendChild(document.createTextNode(t.slice(i)));
    n.parentNode.replaceChild(frag, n);
  }
}
let marcarPendente = false;
new MutationObserver(() => {
  if (marcarPendente) return; marcarPendente = true;
  requestAnimationFrame(() => { marcarPendente = false; marcarValores($("app-section")); marcarValores($("cons-fab")); });
}).observe(document.body, { childList: true, subtree: true, characterData: true });
const OLHO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const OLHO_FECHADO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.5 10.5 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.8 9.8 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
function aplicarPrivado(on) {
  document.documentElement.classList.toggle("privado", on); LS.set("fin_privado", on ? "1" : "0");
  const b = $("btn-privado"); b.innerHTML = on ? OLHO_FECHADO : OLHO;
  b.title = on ? "Mostrar valores" : "Ocultar valores"; b.setAttribute("aria-label", b.title); b.setAttribute("aria-pressed", on ? "true" : "false");
}
$("btn-privado").addEventListener("click", () => aplicarPrivado(!document.documentElement.classList.contains("privado")));
aplicarPrivado(LS.get("fin_privado") === "1");

/* ---------- Eventos ---------- */
$("tabs").addEventListener("click", (e) => { const b = e.target.closest("button[data-view]"); if (b) mostrarView(b.dataset.view); });
document.querySelectorAll("[data-goto]").forEach(b => b.addEventListener("click", () => mostrarView(b.dataset.goto)));
$("mes-anterior").addEventListener("click", () => { mesAtual = somarMeses(mesAtual, -1); render(); });
$("mes-seguinte").addEventListener("click", () => { mesAtual = somarMeses(mesAtual, 1); render(); });
$("mes-hoje").addEventListener("click", () => { mesAtual = mesDe(hojeISO()); render(); });

$("form-transacao").addEventListener("submit", guardarTransacao);
$("f-data").addEventListener("input", atualizarPagoWrap);
$("btn-cancelar").addEventListener("click", () => { limparForm(); fecharPainel(); });
$("lanc-fechar").addEventListener("click", () => { limparForm(); fecharPainel(); });
$("btn-receita-rapida").addEventListener("click", () => novoLancamento("receita"));
$("lista-transacoes").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-acao]"); if (!b) return;
  b.dataset.acao === "editar" ? editarTransacao(b.dataset.id) : removerTransacao(b.dataset.id);
});
["filtro-periodo", "filtro-tipo", "filtro-categoria"].forEach(id => $(id).addEventListener("change", renderLancamentos));
$("filtro-busca").addEventListener("input", renderLancamentos);

$("form-meta").addEventListener("submit", (e) => {
  e.preventDefault();
  const fin = { tipo: $("m-parcela").value ? "financiamento" : "meta", parcela: Number($("m-parcela").value) || 0, taxa: Number($("m-taxa").value) || 0, primeiraParcela: $("m-primeira").value ? $("m-primeira").value + "-01" : "" };
  const item = { ...fin, moeda: $("m-moeda").value, nome: $("m-nome").value.trim(), alvo: Number($("m-alvo").value) || 0, atual: Number($("m-atual").value) || 0, prazo: $("m-prazo").value, nota: $("m-nota").value.trim(), vinculo: $("m-vinculo").value.trim() };
  if (editandoMetaId) Object.assign(state.metas.find(m => m.id === editandoMetaId), item);
  else state.metas.push(normalizarMeta({ id: uid(), ...item }));
  salvar(); limparFormMeta(); renderMetas(); toast("Meta guardada.");
});
$("m-cancelar").addEventListener("click", limparFormMeta);
$("metas-lista").addEventListener("click", (e) => {
  const ed = e.target.closest("[data-editar-meta]"), rm = e.target.closest("[data-remover-meta]");
  if (ed) {
    const m = state.metas.find(x => x.id === ed.dataset.editarMeta);
    $("m-moeda").value = m.moeda || "EUR"; $("m-nome").value = m.nome;
    $("m-parcela").value = m.parcela || ""; $("m-taxa").value = m.taxa || ""; $("m-primeira").value = (m.primeiraParcela || "").slice(0, 7); $("m-alvo").value = m.alvo; $("m-atual").value = m.atual; $("m-prazo").value = m.prazo || ""; $("m-nota").value = m.nota || ""; $("m-vinculo").value = m.vinculo || "";
    editandoMetaId = m.id; $("m-salvar").textContent = "Guardar meta"; $("meta-form-titulo").textContent = "Editar meta"; $("m-cancelar").hidden = false;
    $("form-meta").scrollIntoView({ behavior: "smooth" });
  }
  const ra = e.target.closest("[data-rem-ant]");
  if (ra) { const [mid, aid] = ra.dataset.remAnt.split("|"); const m = state.metas.find(x => x.id === mid); m.antecipacoes = m.antecipacoes.filter(a => a.id !== aid); salvar(); renderMetas(); return; }
  if (rm) perguntar("Remover esta meta?", "Remover").then(ok => { if (ok) { state.metas = state.metas.filter(x => x.id !== rm.dataset.removerMeta); salvar(); renderMetas(); } });
});
$("metas-lista").addEventListener("submit", (e) => {
  const fa = e.target.closest("form[data-add-ant]");
  if (fa) {
    e.preventDefault();
    const m = state.metas.find(x => x.id === fa.dataset.addAnt), [mes, val, nota] = fa.querySelectorAll("input");
    const v = Number(val.value); if (!m || !(v > 0) || !mes.value) return;
    m.antecipacoes.push({ id: uid(), data: mes.value + "-01", valor: v, nota: nota.value.trim() || "Antecipação", pago: false });
    salvar(); renderMetas(); toast("Antecipação planeada."); return;
  }
  const f = e.target.closest("form[data-aporte]"); if (!f) return;
  e.preventDefault();
  const m = state.metas.find(x => x.id === f.dataset.aporte), v = Number(f.querySelector("input").value);
  if (m && v && m.tipo === "financiamento") {
    m.antecipacoes.push({ id: uid(), data: hojeISO(), valor: v, nota: "Antecipação feita", pago: true });
    salvar(); renderMetas(); toast(`Antecipação de ${fmtMoeda(v, m.moeda)} registada em "${m.nome}".`); return;
  }
  if (m && v) { m.atual = Math.max(0, (m.atual || 0) + v); salvar(); renderMetas(); toast(`${fmtMoeda(v, m.moeda)} adicionado a "${m.nome}".`); }
});

$("btn-importar").addEventListener("click", importar);
$("f-valor").addEventListener("input", atualizarConv);
$("f-moeda").addEventListener("change", atualizarConv);
$("btn-cambio").addEventListener("click", () => atualizarCambio(true));
$("fx-pill").addEventListener("click", () => mostrarView("dados"));
// Tema (guardado neste aparelho)
function marcarAparencia() {
  const d = document.documentElement;
  document.querySelectorAll("#tema-opcoes button").forEach(b => b.classList.toggle("on", b.dataset.tema === d.dataset.tema));
  document.querySelectorAll("#modo-opcoes button").forEach(b => b.classList.toggle("on", b.dataset.modo === d.dataset.modo));
}
function aplicarTema(t) { document.documentElement.dataset.tema = t; LS.set("fin_tema", t); LS.set("fin_modo", document.documentElement.dataset.modo); marcarAparencia(); try { render(); } catch (e) {} }
function aplicarModo(m) { document.documentElement.dataset.modo = m; LS.set("fin_modo", m); LS.set("fin_tema", document.documentElement.dataset.tema); marcarAparencia(); try { render(); } catch (e) {} }
$("pref-nome").addEventListener("change", () => { state.config.nome = $("pref-nome").value.trim(); salvar(); render(); });
$("pref-moeda").addEventListener("change", () => { state.config.moeda = $("pref-moeda").value; definirMoeda(state.config.moeda); LS.del(NOT_KEY); salvar(); render(); toast("Moeda alterada. Os valores não são convertidos, só o símbolo."); });
$("btn-mercado").addEventListener("click", () => renderMercado(true));
$("tema-opcoes").addEventListener("click", (e) => { const b = e.target.closest("button[data-tema]"); if (b) aplicarTema(b.dataset.tema); });
$("modo-opcoes").addEventListener("click", (e) => { const b = e.target.closest("button[data-modo]"); if (b) aplicarModo(b.dataset.modo); });
marcarAparencia();
$("euro-periodos").addEventListener("click", (e) => { const b = e.target.closest("button[data-p]"); if (!b) return; euroPeriodo = Number(b.dataset.p); LS.set("fin_euro_periodo", String(euroPeriodo)); renderEuro(); });
$("form-cambio").addEventListener("submit", (e) => {
  e.preventDefault();
  const v = Number($("c-valor").value); if (!(v > 0)) return;
  state.config.cambio = { valor: v, data: hojeISO(), fonte: "manual" };
  const n = aplicarCambio(); salvar(); render(); e.target.reset();
  toast(`Cotação manual guardada${n ? ` · ${n} lançamento(s) recalculado(s)` : ""}.`);
});
function exportarJSON() {
  state.config.ultimoBackup = hojeISO(); salvar();
  baixar(`financas-familia-${hojeISO()}.json`, JSON.stringify(state, null, 1), "application/json");
  render(); toast("Cópia de segurança exportada.");
}
$("btn-export-json").addEventListener("click", exportarJSON);
$("btn-export-ics").addEventListener("click", exportarICS);
$("aviso-backup").addEventListener("click", (e) => { if (e.target.closest("[data-backup]")) exportarJSON(); });
$("btn-saldo-real").addEventListener("click", editarSaldoReal);
$("cons-mais").addEventListener("click", () => { consMostrarTodos = !consMostrarTodos; renderConselheiro(); });
$("cons-fechar").addEventListener("click", () => alternarConselheiro(false));
$("cons-toggle").addEventListener("click", () => alternarConselheiro());
$("cons-renda").addEventListener("click", () => detalheRenda());
$("cons-lista").addEventListener("click", (e) => {
  if (e.target.closest("[data-acao-cons=saldo]")) editarSaldoReal();
  if (e.target.closest("[data-backup]")) exportarJSON();
  const rd = e.target.closest("[data-cons-renda]"); if (rd) detalheRenda(rd.dataset.consRenda || "");
  const gc = e.target.closest("[data-goto-cat]");
  if (gc) { mostrarView("lancamentos"); $("filtro-categoria").value = gc.dataset.gotoCat; renderLancamentos(); }
  if (e.target.closest("[data-goto-pend]")) { $("mov-filtro").value = "pendentes"; mesAtual = mesDe(hojeISO()); mostrarView("dashboard"); document.getElementById("dash-confirmar").scrollIntoView({ behavior: "smooth", block: "center" }); }
});
$("mov-filtro").addEventListener("change", renderDashboard);
$("filtro-status").addEventListener("change", renderLancamentos);
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-confirmar]"); if (b) { e.preventDefault(); confirmarTransacao(b.dataset.confirmar); return; }
  const a = e.target.closest("[data-ajustar]"); if (a) { e.preventDefault(); ajustarValor(a.dataset.ajustar); }
});
$("modal-cancelar").addEventListener("click", fecharModal);
$("modal").addEventListener("click", (e) => { if (e.target.id === "modal") fecharModal(); });
function okModal(e) {
  if (e) e.preventDefault();
  const form = $("modal-form");
  if (!form.checkValidity()) { form.reportValidity(); return; }
  const f = abrirModal._ok;
  try { if (f && f() !== false) fecharModal(); }
  catch (err) { registarErro("modal", err); toast("Erro: " + (err && err.message || err)); }
}
$("modal-form").addEventListener("submit", okModal);
$("modal-ok").addEventListener("click", okModal);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("modal").hidden) fecharModal(); });
$("btn-export-csv").addEventListener("click", exportarCSV);
$("form-senha").addEventListener("submit", async (e) => {
  e.preventDefault();
  const a = state.config.acesso;
  if (a && a.hash && await hashSenha($("u-senha-atual").value, a.salt) !== a.hash) { toast("A senha atual não está certa."); return; }
  const nova = $("u-senha").value; if (nova.length < 4) { toast("A nova senha precisa de pelo menos 4 caracteres."); return; }
  const salt = Math.random().toString(36).slice(2) + Date.now().toString(36);
  state.config.acesso = { salt, hash: await hashSenha(nova, salt), criadaEm: new Date().toISOString() };
  salvar(); $("u-senha").value = ""; $("u-senha-atual").value = ""; toast("Senha alterada em todos os aparelhos.");
});
$("btn-apagar-tudo").addEventListener("click", async () => {
  if (!await perguntar("Apagar TODOS os lançamentos e metas? Exporte uma cópia antes.", "Apagar tudo")) return;
  state = estadoVazio(); salvar(); render(); toast("Dados apagados.");
});

/* ---------- Arranque ---------- */
if (!NO_CLAUDE && !NATIVO && !BETA && "serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("service-worker.js").catch(console.error));
}
if (state.config.moeda) definirMoeda(state.config.moeda);

/* ---------- Baixar o app (instalar no ecrã inicial) ---------- */
let pedidoInstalar = null;
const jaInstalado = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const ehIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
function atualizarBotoesInstalar() {
  document.querySelectorAll(".instalar-btn").forEach(b => { b.hidden = jaInstalado(); });
}
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); pedidoInstalar = e; atualizarBotoesInstalar(); });
window.addEventListener("appinstalled", () => { contar("app-instalado", "App instalado", true); pedidoInstalar = null; atualizarBotoesInstalar(); toast("App instalado! Procure o ícone Zazzou's Finance no ecrã inicial."); });
async function instalarApp() {
  contar("clique-instalar", "Tocou em Baixar app", true);
  if (jaInstalado()) { toast("O app já está instalado neste aparelho."); return; }
  if (pedidoInstalar) {
    pedidoInstalar.prompt();
    const r = await pedidoInstalar.userChoice.catch(() => null);
    if (r && r.outcome === "accepted") pedidoInstalar = null;
    return;
  }
  const ios = ehIOS();
  abrirModal({ titulo: "Baixar o app", sub: ios ? "iPhone / iPad (Safari)" : "Android ou computador", ok: "Entendi", onOk: () => true,
    campos: ios
      ? `<ol class="passos-ios"><li>Abra este link no <b>Safari</b>.</li><li>Toque em <b>Partilhar</b> (o quadrado com a seta para cima).</li><li>Escolha <b>Adicionar ao ecrã principal</b> e toque em <b>Adicionar</b>.</li></ol><p class="muted small">O ícone do Zazzou's Finance aparece no ecrã e abre como um app, em ecrã inteiro.</p>`
      : `<ol class="passos-ios"><li>Abra este link no <b>Chrome</b> (ou Edge no computador).</li><li>Toque no menu <b>⋮</b>.</li><li>Escolha <b>Instalar app</b> ou <b>Adicionar ao ecrã inicial</b>.</li></ol><p class="muted small">Se a opção não aparecer, recarregue a página e tente de novo.</p>` });
}
document.querySelectorAll(".instalar-btn").forEach(b => b.addEventListener("click", instalarApp));
atualizarBotoesInstalar();

/* ---------- Ativação por token (versão à venda) ----------
   tokens.json guarda só o SHA-256 de cada token (com um "sal" fixo), nunca o token em si.
   Validado ao ativar e revalidado a cada abertura com internet: um token removido da lista desativa o app. */
const TOKEN_KEY = "zf_token", TOKEN_SAL = "zazzous-finance|v1|";
const limpo = (t) => String(t || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
// Aceita com ou sem o prefixo ZF (ex.: token colado inteiro).
const corpoToken = (t) => { const n = limpo(t); return n.length > 12 && n.startsWith("ZF") ? n.slice(2, 14) : n.slice(0, 12); };
const normToken = (t) => "ZF" + corpoToken(t);
async function sha256(txt) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
}
async function listaTokens() {
  const r = await fetch((NATIVO ? SITE : "") + "tokens.json?t=" + Date.now(), { cache: "no-store" });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const j = await r.json(); return new Set(j.hashes || []);
}
/* ---------- Estatísticas anónimas (GoatCounter) ----------
   Só contadores: visitas, ativações, instalações e uma abertura por dia.
   Nenhum valor, lançamento, nome, senha ou token sai do aparelho. */
const GC_URL = "https://zazzou.goatcounter.com/count";
function contar(caminho, titulo, evento) {
  try {
    if (BETA || (!NATIVO && !/^(zazzouneto\.github\.io|(www\.)?impactforce\.pt)$/.test(location.hostname))) return;
    const q = new URLSearchParams({ p: caminho, t: titulo, e: evento ? "true" : "false", s: String(screen.width || ""), rnd: Math.random().toString(36).slice(2) });
    if (!evento && document.referrer) q.set("r", document.referrer);
    new Image().src = GC_URL + "?" + q.toString();
  } catch (e) {}
}
function contarUmaVez(chave, caminho, titulo, evento) {
  const k = "zf_gc_" + chave, hoje = new Date().toISOString().slice(0, 10);
  if (LS.get(k) === hoje) return; LS.set(k, hoje); contar(caminho, titulo, evento);
}
async function tokenValido(t) { return (await listaTokens()).has(await sha256(TOKEN_SAL + normToken(t))); }
function mostrarToken(msg) {
  $("token-section").hidden = false; $("login-section").hidden = true; $("app-section").hidden = true; $("cons-fab").hidden = true;
  $("token-msg").textContent = msg || ""; $("token-msg").style.color = "var(--neg)";
  if (!msg) contarUmaVez("ativar", "/ativar", "Ecrã de ativação");
  setTimeout(() => { try { $("token-input").focus(); } catch (e) {} }, 50);
}
$("token-input").addEventListener("input", (e) => {
  const n = corpoToken(e.target.value);
  e.target.value = n ? n.match(/.{1,4}/g).join("-") : "";
});
$("token-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const t = $("token-input").value; if (corpoToken(t).length < 12) return mostrarToken("Escreva o token completo: 12 letras e números.");
  $("token-btn").disabled = true; $("token-btn").textContent = "A verificar…";
  try {
    if (await tokenValido(t)) { LS.set(TOKEN_KEY, normToken(t)); $("token-section").hidden = true; contar("token-ativado", "Token ativado", true); bloquear(); }
    else mostrarToken("Token inválido ou desativado. Confira com quem lhe vendeu o app.");
  } catch (err) { mostrarToken("Sem ligação à internet. A ativação precisa de internet só desta vez."); }
  finally { $("token-btn").disabled = false; $("token-btn").textContent = "Ativar"; }
});
if (NATIVO && !PRO && !LS.get(TOKEN_KEY)) {
  // Código de recuperação da senha, mostrado uma vez depois de criar a senha (faz o papel do token).
  const A = "0123456789ABCDEFGHJKMNPQRSTVWXYZ", r = crypto.getRandomValues(new Uint8Array(12));
  LS.set(TOKEN_KEY, "ZF" + Array.from(r, b => A[b % 32]).join("")); LS.set("zf_mostrar_codigo", "1");
}
if (!LS.get(TOKEN_KEY)) mostrarToken();
else if (NATIVO && !PRO) bloquear();
else {
  bloquear();
  // Revalida em segundo plano; sem internet, continua a funcionar com a ativação guardada.
  tokenValido(LS.get(TOKEN_KEY)).then(ok => { if (!ok) { LS.del(TOKEN_KEY); desbloqueado = false; mostrarToken("Este token foi desativado."); } }).catch(() => {});
}
if (NO_CLAUDE) setTimeout(() => { if (!nuvemVerificada) { nuvemVerificada = true; atualizarLogin(); } }, 8000);
// No claude.ai a página corre numa moldura que bloqueia o envio nativo de formulários:
// o clique em "Pago ✓", "Adicionar", etc. não fazia nada. Aqui o próprio app trata o clique e o Enter.
function enviarForm(form) {
  if (!form.checkValidity()) { form.reportValidity(); return; }
  form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
}
if (NO_CLAUDE) {
  document.addEventListener("click", (e) => {
    const b = e.target.closest('button[type="submit"], button:not([type]), input[type="submit"]');
    const form = b && b.closest("form");
    if (!form) return;
    e.preventDefault(); enviarForm(form);
  }, true);
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.isComposing) return;
    const el = e.target; if (!el.matches || !el.matches("input:not([type=checkbox]):not([type=radio])")) return;
    const form = el.closest("form"); if (!form) return;
    e.preventDefault(); enviarForm(form);
  }, true);
}
// Versão à venda: sem nuvem — os dados ficam só neste aparelho (use Exportar para cópias).

// Ao voltar ao app depois de um tempo, abre de novo no Resumo do mês atual.
let escondidoDesde = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) escondidoDesde = Date.now();
  else if (escondidoDesde && Date.now() - escondidoDesde > 10 * 60 * 1000 && desbloqueado) bloquear();
});
window.addEventListener("pageshow", (e) => { if (e.persisted && desbloqueado) bloquear(); });



/* ---------- Enviar resumo do dia (WhatsApp / e-mail) ----------
   Monta o texto no aparelho e abre o WhatsApp ou o e-mail já escrito; nada passa por servidores nossos. */
const semHtml = (h) => { const d = document.createElement("div"); d.innerHTML = h; return (d.textContent || "").replace(/\s+/g, " ").trim(); };
function textoResumoDia() {
  const hoje = hojeISO(), nome = state.config.nome || "", h = new Date().getHours();
  const L = [];
  L.push(`${h < 12 ? "☀️ Bom dia" : h < 19 ? "🌤️ Boa tarde" : "🌙 Boa noite"}${nome ? ", " + nome : ""}!`);
  L.push(`Resumo de ${new Date().toLocaleDateString("pt-PT", { weekday: "long", day: "numeric", month: "long" })}`);
  L.push("");
  if (temSaldoReal()) {
    L.push(`💰 Saldo real: ${fmt(state.config.saldoReal.valor)}`);
    L.push(`📅 Previsto no fim do mês: ${fmt(saldoPrevisto(fimDoMes(mesDe(hoje))))}`);
  } else L.push(`📅 Previsto no fim do mês: ${fmt(saldoAte(fimDoMes(mesDe(hoje))))}`);
  const pend = pendentesAte(somarDias(hoje, 3));
  const atras = pend.filter(t => dataVenc(t) < hoje), deHoje = pend.filter(t => dataVenc(t) === hoje), prox = pend.filter(t => dataVenc(t) > hoje);
  const linha = (t) => `• ${(window.zfT || (x => x))(t.descricao)}: ${t.tipo === "receita" ? "+" : "−"}${fmt(t.valor)}`;
  if (atras.length) { L.push(""); L.push(`⏰ Em atraso (${atras.length}):`); atras.slice(0, 5).forEach(t => L.push(linha(t) + ` (${dataCurta(dataVenc(t)).slice(0, 5)})`)); }
  L.push(""); L.push(deHoje.length ? `🧾 Hoje:` : `🧾 Hoje: nenhuma conta a vencer.`);
  deHoje.slice(0, 6).forEach(t => L.push(linha(t)));
  if (prox.length) { L.push(""); L.push(`🔜 Próximos 3 dias:`); prox.slice(0, 6).forEach(t => L.push(linha(t) + ` (${dataCurta(dataVenc(t)).slice(0, 5)})`)); }
  const cm = comprometimento(mesDe(hoje));
  if (cm && cm.fixo > 0) { L.push(""); L.push(`📊 Renda comprometida: ${cm.pct}%${cm.pct > 70 ? " ⚠️" : ""}`); }
  const { ins } = calcularInsights();
  // As contas já aparecem em cima: do Zuli entram só os outros alertas (gastos fora do normal, renda, etc.).
  const alertas = ins.filter(i => (i.tom === "alto" || i.tom === "medio") && !String(i.acao || "").includes("data-confirmar")).slice(0, 3);
  if (alertas.length) { L.push(""); L.push(`🐦 ${NOME_CONSELHEIRO} avisa:`); alertas.forEach(i => L.push(`• ${semHtml(i.txt)}`)); }
  L.push(""); L.push("— Zazzou's Finance");
  return L.join("\n");
}
function abrirEnvioResumo() {
  const txt = (window.zfT || (x => x))(textoResumoDia()), c = state.config.contato || {};
  const tel = String(c.tel || "").replace(/\D/g, ""), mail = String(c.email || "").trim();
  const assunto = `Resumo do dia · ${new Date().toLocaleDateString("pt-PT")}`;
  const waUrl = `https://wa.me/${tel}?text=${encodeURIComponent(txt)}`;
  const mailUrl = `mailto:${encodeURIComponent(mail)}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(txt)}`;
  abrirModal({ titulo: "Enviar resumo do dia", ok: "Fechar",
    sub: "O texto é montado aqui no seu telemóvel e abre já escrito no WhatsApp ou no e-mail.",
    campos: `<pre class="resumo-pre">${esc(txt)}</pre>
      <div class="resumo-envio">
        <a class="btn btn-wa" id="rs-wa" href="${esc(waUrl)}" target="_blank" rel="noopener">💬 Enviar no WhatsApp</a>
        <a class="btn btn-ghost" id="rs-mail" href="${esc(mailUrl)}" target="_blank" rel="noopener">✉️ Enviar por e-mail</a>
        <button type="button" class="btn btn-ghost" id="rs-copiar">📋 Copiar texto</button>
      </div>
      <details style="margin-top:10px"><summary class="muted small">O meu WhatsApp e e-mail (opcional)</summary>
        <div class="resumo-contato">
          <label class="small">WhatsApp (com indicativo)<input type="tel" id="rs-tel" value="${esc(c.tel || "")}" placeholder="351 9XX XXX XXX"></label>
          <label class="small">E-mail<input type="email" id="rs-email" value="${esc(mail)}" placeholder="eu@exemplo.pt"></label>
        </div>
        <p class="muted small" style="margin:6px 0 0">Com o número, o WhatsApp abre já na conversa consigo. Fica guardado só neste aparelho.</p>
      </details>`,
    onOk: () => true });
  $("modal-cancelar").hidden = true;
  const guardar = () => {
    const t = $("rs-tel").value.trim(), e = $("rs-email").value.trim();
    state.config.contato = { tel: t, email: e }; salvar();
    $("rs-wa").href = `https://wa.me/${t.replace(/\D/g, "")}?text=${encodeURIComponent(txt)}`;
    $("rs-mail").href = `mailto:${encodeURIComponent(e)}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(txt)}`;
  };
  $("rs-tel").addEventListener("change", guardar); $("rs-email").addEventListener("change", guardar);
  $("rs-copiar").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(txt); toast("Resumo copiado."); }
    catch (e) { const r = document.createRange(); r.selectNodeContents(document.querySelector(".resumo-pre")); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); toast("Selecionei o texto: copie com o menu."); }
  });
  contar("resumo-enviar", "Abriu Enviar resumo", true);
}
$("cons-enviar").addEventListener("click", abrirEnvioResumo);


/* ---------- Mudança de endereço ----------
   O app passou para impactforce.pt/zazzousfinance. Quem ainda abre o endereço antigo vê como levar os dados. */
const NOVO_ENDERECO = "https://impactforce.pt/zazzousfinance/";
function avisoNovoEndereco() {
  if (location.hostname !== "zazzouneto.github.io" || LS.get("zf_aviso_endereco") === hojeISO()) return;
  LS.set("zf_aviso_endereco", hojeISO());
  abrirModal({ titulo: "O Zazzou's Finance tem um endereço novo", ok: "Exportar os meus dados",
    sub: "A partir de agora, o endereço oficial é impactforce.pt/zazzousfinance. Este continua a funcionar, mas vale a pena mudar.",
    campos: `<ol class="small" style="margin:0 0 8px;padding-left:20px;line-height:1.6">
      <li>Toque em <b>Exportar os meus dados</b> e guarde o ficheiro.</li>
      <li>Abra <a href="${NOVO_ENDERECO}" target="_blank" rel="noopener"><b>impactforce.pt/zazzousfinance</b></a> e ative com o mesmo token.</li>
      <li>No app novo: <b>Dados → Importar</b>, escolha o ficheiro e marque <b>Substituir tudo</b>.</li>
      <li>Instale o app novo no ecrã do telemóvel e apague o ícone antigo.</li></ol>
      <p class="muted small" style="margin:0">Pode fazer isto quando quiser: o aviso volta amanhã.</p>`,
    onOk: () => { exportarJSON(); return true; } });
}


/* ---------- App Android: anúncios e código de recuperação ----------
   Os IDs do AdMob vêm de admob-config.js (gerado no projeto Android); sem ele usa os IDs de teste do Google. */
var anuncios = (() => {
  let plugin = null, iniciado = false, visivel = false;
  const cfg = () => Object.assign({ banner: "ca-app-pub-3940256099942544/6300978111", teste: true }, window.ZF_ADMOB || {});
  const altura = (h) => document.documentElement.style.setProperty("--anuncio-h", (h || 0) + "px");
  async function mostrar() {
    try {
      plugin = plugin || (window.Capacitor.registerPlugin ? window.Capacitor.registerPlugin("AdMob") : window.Capacitor.Plugins?.AdMob);
      if (!plugin) return;
      if (!iniciado) {
        iniciado = true;
        await plugin.initialize({});
        // Consentimento (RGPD): o formulário do Google aparece quando é obrigatório.
        let info = await plugin.requestConsentInfo();
        if (!info.canRequestAds && info.isConsentFormAvailable) info = await plugin.showConsentForm();
        if (info.canRequestAds === false) return;
        plugin.addListener("bannerAdSizeChanged", (t) => altura(t && t.height));
        const c = cfg();
        await plugin.showBanner({ adId: c.banner, adSize: "ADAPTIVE_BANNER", position: "BOTTOM_CENTER", margin: 0, isTesting: !!c.teste });
      } else if (!visivel) await plugin.resumeBanner();
      visivel = true;
    } catch (e) { console.warn("AdMob:", e); }
  }
  async function esconder() { try { if (plugin && visivel) { await plugin.hideBanner(); visivel = false; altura(0); } } catch (e) {} }
  return { mostrar, esconder };
})();
function appNativoAoEntrar() {
  if (PRO) { contarUmaVez("android", "app-pro", "Abriu o app Android (Hotmart)", true); return; }
  contarUmaVez("android", "app-android", "Abriu o app Android", true);
  anuncios.mostrar();
  if (LS.get("zf_mostrar_codigo")) {
    LS.del("zf_mostrar_codigo");
    const cod = "ZF-" + LS.get(TOKEN_KEY).slice(2);
    abrirModal({ titulo: "Guarde o seu código de recuperação", ok: "Já guardei",
      sub: "Se esquecer a senha, é com este código que cria uma nova. Tire uma captura de ecrã ou anote-o num sítio seguro.",
      campos: `<p style="font-size:24px;font-weight:800;letter-spacing:.06em;text-align:center;margin:6px 0 4px" data-sem-traducao>${esc(cod)}</p>
        <p class="muted small" style="margin:0;text-align:center">Também o encontra em Dados → Acesso.</p>`,
      onOk: () => true });
    $("modal-cancelar").hidden = true;
  }
  const el = $("codigo-recuperacao");
  if (el) { el.hidden = false; el.querySelector("b").textContent = "ZF-" + LS.get(TOKEN_KEY).slice(2); }
}
// No app da loja, o manual abre no navegador, sem as secções de compra.
if (NATIVO) {
  document.querySelectorAll('a[href="manual.html"]').forEach(a => { a.href = SITE + "manual.html?app=1"; a.target = "_blank"; });
  document.querySelectorAll('a[href="privacidade.html"]').forEach(a => { a.href = SITE + "privacidade.html"; a.target = "_blank"; });
}
