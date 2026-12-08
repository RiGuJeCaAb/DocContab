'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

process.env.DOC_CHAVE_API = 'chave-de-teste-0123456789';
const servidor = require('../server');

let base;
test.before(() => new Promise((ok) => servidor.listen(0, () => { base = `http://127.0.0.1:${servidor.address().port}`; ok(); })));
test.after(() => new Promise((ok) => servidor.close(ok)));

const pedir = (rota, corpo, chave) => fetch(base + rota, {
  method: corpo ? 'POST' : 'GET',
  headers: { 'Content-Type': 'application/json', ...(chave ? { 'x-api-key': chave } : {}) },
  body: corpo ? JSON.stringify(corpo) : undefined,
});

test('estado responde sem chave', async () => {
  const r = await pedir('/api/estado');
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { estado: 'ok' });
});

test('sem chave ou com chave errada: 401', async () => {
  assert.equal((await pedir('/api/ler', { conteudo: 'AA==' })).status, 401);
  assert.equal((await pedir('/api/ler', { conteudo: 'AA==' }, 'errada')).status, 401);
});

test('corpo sem conteúdo: 400', async () => {
  assert.equal((await pedir('/api/ler', { nome: 'x.pdf' }, process.env.DOC_CHAVE_API)).status, 400);
});

test('rota desconhecida: 404', async () => {
  assert.equal((await pedir('/api/outra', { conteudo: 'AA==' }, process.env.DOC_CHAVE_API)).status, 404);
});

test('ponta a ponta: fatura em PDF com o código QR', async () => {
  const conteudo = fs.readFileSync(path.join(__dirname, 'fixtures', 'pdf_qr_imagem.pdf')).toString('base64');
  const r = await pedir('/api/ler', { nome: 'fatura.pdf', conteudo }, process.env.DOC_CHAVE_API);
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.nome, 'fatura.pdf');
  assert.equal(j.metodo, 'qr');
  assert.equal(j.dados.nifEmitente, '999999991');
  assert.equal(j.atcud, 'JFM3K7PQ-1102');
});
