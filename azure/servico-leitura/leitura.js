'use strict';
// Leitura de um ficheiro submetido ao DocContab: hash SHA-256, código QR (imagens, imagens dentro de PDF e,
// quando não há imagem, a própria página desenhada) e, em PDF com camada de texto, o ATCUD impresso.
// O desenho das páginas usa o @napi-rs/canvas, o único módulo nativo do serviço.
const crypto = require('node:crypto');
const jsQR = require('jsqr');
const jpeg = require('jpeg-js');
const { PNG } = require('pngjs');
const qr = require('./qr');

const MAX_PAGINAS = 3;     // o código QR e o ATCUD estão sempre na primeira página, mas há faturas com anexos à frente
const MAX_LADO = 2000;     // fotografias grandes são reduzidas antes da primeira tentativa (mais rápido, e chega)
const ESCALA_DESENHO = 2;  // páginas A4 desenhadas a 144 ppp (1191 × 1684), o bastante para um QR de 2,5 cm

function tipoPorAssinatura(b) {
  if (b.length >= 4 && b.toString('latin1', 0, 4) === '%PDF') return 'pdf';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.length >= 8 && b.readUInt32BE(0) === 0x89504e47) return 'png';
  if (b.length >= 12 && b.toString('latin1', 4, 8) === 'ftyp' && /hei|mif/.test(b.toString('latin1', 8, 12))) return 'heic';
  return 'outro';
}

// Redução por vizinho mais próximo: suficiente para um código QR, que é feito de quadrados.
function reduzir(rgba, w, h, maxLado) {
  const f = Math.max(w, h) / maxLado;
  if (f <= 1) return { data: rgba, width: w, height: h };
  const nw = Math.round(w / f), nh = Math.round(h / f);
  const out = new Uint8ClampedArray(nw * nh * 4);
  for (let y = 0; y < nh; y++) {
    const sy = Math.min(h - 1, Math.floor(y * f));
    for (let x = 0; x < nw; x++) {
      const sx = Math.min(w - 1, Math.floor(x * f));
      const s = (sy * w + sx) * 4, d = (y * nw + x) * 4;
      out[d] = rgba[s]; out[d + 1] = rgba[s + 1]; out[d + 2] = rgba[s + 2]; out[d + 3] = 255;
    }
  }
  return { data: out, width: nw, height: nh };
}

function procurarQR(rgba, w, h) {
  for (const lado of [MAX_LADO, Math.max(w, h)]) {
    const img = reduzir(rgba, w, h, lado);
    const r = jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
    if (r && r.data) return r.data;
    if (lado >= Math.max(w, h)) break;
  }
  return null;
}

function decodificarImagem(b, tipo) {
  if (tipo === 'jpeg') { const j = jpeg.decode(b, { useTArray: true, maxMemoryUsageInMB: 512 }); return { data: j.data, width: j.width, height: j.height }; }
  const p = PNG.sync.read(b); return { data: p.data, width: p.width, height: p.height };
}

// Converte as imagens que o pdf.js entrega (cinzento de 1 bit, RGB ou RGBA) para RGBA.
function paraRGBA(img) {
  const { width: w, height: h, data, kind } = img;
  if (kind === 3) return data;
  const out = new Uint8ClampedArray(w * h * 4);
  if (kind === 2) {
    for (let i = 0, j = 0; i < w * h; i++, j += 3) { out[i * 4] = data[j]; out[i * 4 + 1] = data[j + 1]; out[i * 4 + 2] = data[j + 2]; out[i * 4 + 3] = 255; }
  } else {
    const linha = (w + 7) >> 3;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const bit = (data[y * linha + (x >> 3)] >> (7 - (x & 7))) & 1;
      const v = bit ? 255 : 0, d = (y * w + x) * 4;
      out[d] = out[d + 1] = out[d + 2] = v; out[d + 3] = 255;
    }
  }
  return out;
}

let pdfjs;
let canvas;          // @napi-rs/canvas, carregado só quando é preciso desenhar uma página
function criarCanvas(w, h) {
  if (canvas === undefined) { try { canvas = require('@napi-rs/canvas'); } catch { canvas = null; } }
  return canvas ? canvas.createCanvas(w, h) : null;
}

// Procura códigos QR numa imagem inteira e, se o que encontrar não for da AT, em partes dela:
// o jsQR devolve um código de cada vez, e há faturas com um QR de pagamento antes do QR fiscal.
function qrsNaImagem(rgba, w, h) {
  const achados = [];
  const tentar = (x0, y0, cw, ch) => {
    const parte = new Uint8ClampedArray(cw * ch * 4);
    for (let y = 0; y < ch; y++) parte.set(rgba.subarray(((y0 + y) * w + x0) * 4, ((y0 + y) * w + x0 + cw) * 4), y * cw * 4);
    const m = procurarQR(parte, cw, ch);
    if (m && !achados.includes(m)) achados.push(m);
  };
  tentar(0, 0, w, h);
  if (achados.some((m) => qr.interpretar(m))) return achados;
  const hw = Math.floor(w / 2), hh = Math.floor(h / 2);
  for (const [x, y] of [[0, 0], [hw, 0], [0, hh], [hw, hh]]) tentar(x, y, w - hw, h - hh);
  return achados;
}

// Desenha a página e procura o código QR no desenho. É o caminho para os QR que não são imagens:
// desenhados com retângulos ou, como nas faturas da EDP, escritos com uma fonte de código de barras.
async function qrsDesenhando(pagina) {
  const vp = pagina.getViewport({ scale: ESCALA_DESENHO });
  const cv = criarCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
  await pagina.render({ canvasContext: ctx, viewport: vp }).promise;
  const img = ctx.getImageData(0, 0, cv.width, cv.height);
  return qrsNaImagem(img.data, img.width, img.height);
}

async function lerPdf(b, avisos) {
  pdfjs = pdfjs || (await import('pdfjs-dist/legacy/build/pdf.mjs'));
  const doc = await pdfjs.getDocument({ data: new Uint8Array(b), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 }).promise;
  let texto = '';
  const fiscais = [];   // mensagens de códigos QR da AT, pela ordem das páginas
  let outros = 0;       // códigos QR lidos que não são da AT (pagamento, endereços)
  let desenhou = false;
  const guardar = (m) => {
    if (!m) return;
    if (qr.interpretar(m)) { if (!fiscais.includes(m)) fiscais.push(m); } else outros++;
  };
  const paginas = Math.min(doc.numPages, MAX_PAGINAS);
  for (let n = 1; n <= paginas; n++) {
    const pagina = await doc.getPage(n);
    const tc = await pagina.getTextContent();
    const textoPagina = tc.items.map((i) => i.str).join(' ');
    texto += ' ' + textoPagina;
    const antes = fiscais.length;
    // Às vezes o próprio texto do código QR vem na camada de texto (A:…*B:…*…*H:…)
    const noTexto = textoPagina.match(/A:\d{9}\*B:[^\s]*?\*H:[^*\s]+[^\s]*/);
    if (noTexto) guardar(noTexto[0]);
    if (fiscais.length === antes) {
      const ops = await pagina.getOperatorList();
      for (let i = 0; i < ops.fnArray.length; i++) {
        const fn = ops.fnArray[i];
        let img = null;
        if (fn === pdfjs.OPS.paintImageXObject) {
          const id = ops.argsArray[i][0];
          img = await new Promise((resolve) => { try { pagina.objs.get(id, resolve); } catch { resolve(null); } });
        } else if (fn === pdfjs.OPS.paintInlineImageXObject) {
          img = ops.argsArray[i][0];
        }
        if (!img || !img.data || !img.width || img.width < 40 || img.height < 40) continue;
        try { qrsNaImagem(paraRGBA(img), img.width, img.height).forEach(guardar); } catch { /* imagem num formato que o pdf.js não entrega em bruto */ }
      }
    }
    if (fiscais.length === antes) {
      try {
        const r = await qrsDesenhando(pagina);
        if (r) { desenhou = true; r.forEach(guardar); }
      } catch (e) { avisos.push(`Não foi possível desenhar a página ${n}: ${e.message}`); }
    }
    pagina.cleanup();
  }
  await doc.destroy();
  if (!texto.trim()) avisos.push('O PDF não tem camada de texto (digitalização): só o código QR pode ser lido.');
  if (fiscais.length > 1) avisos.push(`O PDF tem ${fiscais.length} códigos QR fiscais (vários documentos no mesmo ficheiro): foi usado o primeiro, e o funcionário confirma os outros.`);
  if (!fiscais.length && outros) avisos.push('Foi lido um código QR, mas não é o código QR de uma fatura portuguesa.');
  return { mensagem: fiscais[0] || null, texto, documentosQR: fiscais.length, desenhou };
}

// Resultado: sha256 e tamanho sempre; dados quando o código QR foi lido; atcud também quando só o texto o tinha.
async function ler(b) {
  const avisos = [];
  const res = { sha256: crypto.createHash('sha256').update(b).digest('hex'), tamanho: b.length, tipoFicheiro: tipoPorAssinatura(b), metodo: 'nenhum', atcud: null, dados: null, mensagemQR: null, avisos };
  try {
    if (res.tipoFicheiro === 'pdf') {
      const { mensagem, texto, documentosQR } = await lerPdf(b, avisos);
      res.documentosQR = documentosQR;
      const dados = mensagem && qr.interpretar(mensagem);
      if (dados) Object.assign(res, { metodo: 'qr', dados, atcud: dados.atcud, mensagemQR: mensagem });
      else {
        const atcud = qr.atcudNoTexto(texto);
        if (atcud) Object.assign(res, { metodo: 'texto', atcud });
      }
    } else if (res.tipoFicheiro === 'jpeg' || res.tipoFicheiro === 'png') {
      const img = decodificarImagem(b, res.tipoFicheiro);
      const mensagem = procurarQR(img.data, img.width, img.height);
      const dados = mensagem && qr.interpretar(mensagem);
      if (dados) Object.assign(res, { metodo: 'qr', dados, atcud: dados.atcud, mensagemQR: mensagem });
      else if (mensagem) avisos.push('Foi lido um código QR, mas não é o código QR de uma fatura portuguesa.');
    } else if (res.tipoFicheiro === 'heic') {
      avisos.push('Fotografia HEIC (iPhone): o serviço não a descodifica. Na app do telemóvel, o leitor de códigos lê o QR diretamente.');
    } else {
      avisos.push('Formato sem leitura automática: o funcionário completa os dados na validação.');
    }
  } catch (e) {
    avisos.push('Não foi possível analisar o ficheiro: ' + e.message);
  }
  if (res.metodo === 'nenhum' && !avisos.length) avisos.push('Não foi encontrado código QR nem ATCUD: o funcionário completa os dados na validação.');
  return res;
}

module.exports = { ler, tipoPorAssinatura };
