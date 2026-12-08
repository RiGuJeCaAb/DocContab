'use strict';
// DocContab · serviço de leitura de documentos (Azure App Service, Node.js).
//   POST /api/ler     {"nome","conteudo"}  conteudo em Base64  → {"sha256","tamanho","tipoFicheiro","metodo","atcud","dados","mensagemQR","avisos"}
//   GET  /api/estado                                          → {"estado":"ok"}  (sem chave, para a verificação de saúde)
// Autenticação: cabeçalho x-api-key igual à definição DOC_CHAVE_API da aplicação web (nunca no código nem no git).
// É um serviço separado do serviço de hash das palavras-passe, para esse continuar mínimo e sem dependências.
// Os registos não guardam o conteúdo nem os dados lidos, só o tamanho, o tipo e o método.
const http = require('node:http');
const crypto = require('node:crypto');
const { ler } = require('./leitura');

const CHAVE = process.env.DOC_CHAVE_API || '';
const PORTA = process.env.PORT || 8080;
const MAX_CORPO = Number(process.env.DOC_MAX_CORPO || 40 * 1024 * 1024); // 40 MB de JSON, cerca de 30 MB de ficheiro

function responder(res, status, corpo) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(corpo));
}

function chaveValida(req) {
  const recebida = Buffer.from(String(req.headers['x-api-key'] || ''));
  const esperada = Buffer.from(CHAVE);
  if (!CHAVE || recebida.length !== esperada.length) return false;
  return crypto.timingSafeEqual(recebida, esperada);
}

function lerCorpo(req) {
  return new Promise((resolve) => {
    const partes = [];
    let total = 0;
    req.on('data', (p) => {
      total += p.length;
      if (total > MAX_CORPO) { req.destroy(); resolve({ grande: true }); return; }
      partes.push(p);
    });
    req.on('end', () => { try { resolve({ json: JSON.parse(Buffer.concat(partes).toString('utf8')) }); } catch { resolve({}); } });
    req.on('error', () => resolve({}));
  });
}

async function tratar(req, res) {
  const rota = (req.url || '').split('?')[0];
  if (req.method === 'GET' && rota === '/api/estado') return responder(res, 200, { estado: 'ok' });
  if (req.method !== 'POST' || rota !== '/api/ler') return responder(res, 404, { erro: 'Rota inexistente.' });
  if (!chaveValida(req)) return responder(res, 401, { erro: 'Chave em falta ou inválida.' });
  const corpo = await lerCorpo(req);
  if (corpo.grande) return responder(res, 413, { erro: `O pedido excede ${Math.round(MAX_CORPO / 1048576)} MB.` });
  const c = corpo.json;
  if (!c || typeof c.conteudo !== 'string' || !c.conteudo) return responder(res, 400, { erro: 'O corpo tem de ser JSON com o conteúdo do ficheiro em Base64.' });
  const b = Buffer.from(c.conteudo, 'base64');
  if (!b.length) return responder(res, 400, { erro: 'O conteúdo não é Base64 válido.' });
  const t0 = Date.now();
  const r = await ler(b);
  console.log(`leitura: ${r.tipoFicheiro}, ${r.tamanho} bytes, método ${r.metodo}, ${Date.now() - t0} ms`);
  return responder(res, 200, { nome: typeof c.nome === 'string' ? c.nome : null, ...r });
}

const servidor = http.createServer((req, res) => {
  tratar(req, res).catch(() => responder(res, 500, { erro: 'Erro interno.' }));
});
servidor.requestTimeout = 120000;
if (require.main === module) {
  if (!CHAVE) console.warn('Aviso: DOC_CHAVE_API não está definida, todas as chamadas a /api/ler devolvem 401.');
  servidor.listen(PORTA, () => console.log(`servico-leitura à escuta na porta ${PORTA}`));
}
module.exports = servidor;
