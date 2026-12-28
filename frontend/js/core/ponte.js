/* RIOSFARMA — Pasta da Ponte WMS para baixar pelo próprio sistema.
 * Os arquivos vêm de ponte/ (embutidos por scripts/build.js em ponte-arquivos.js). O ZIP é montado no navegador
 * com o endereço deste site em site.txt, para o instalador não precisar perguntar. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const PASTA = 'RIOSFARMA Ponte WMS';
  const ARQUIVO = PASTA + '.zip';

  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

  /** ZIP sem compressão a partir de { nome: texto }. */
  function zip(arquivos) {
    const enc = new TextEncoder(), partes = [], central = [];
    const d = new Date();
    const hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const data = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    let pos = 0;
    const cab = (campos) => {
      const b = new Uint8Array(campos.reduce((s, c) => s + c[0], 0)), v = new DataView(b.buffer);
      let o = 0;
      for (const [n, x] of campos) { if (n === 2) v.setUint16(o, x, true); else v.setUint32(o, x, true); o += n; }
      return b;
    };
    for (const [nome, texto] of Object.entries(arquivos)) {
      const n = enc.encode(nome), c = enc.encode(texto);
      const comum = [[2, 20], [2, 0x0800], [2, 0], [2, hora], [2, data], [4, crc32(c)], [4, c.length], [4, c.length], [2, n.length], [2, 0]];
      partes.push(cab([[4, 0x04034b50], ...comum]), n, c);
      central.push(cab([[4, 0x02014b50], [2, 20], ...comum, [2, 0], [2, 0], [2, 0], [4, 0], [4, pos]]), n);
      pos += 30 + n.length + c.length;
    }
    const tam = central.reduce((s, b) => s + b.length, 0), q = Object.keys(arquivos).length;
    const tudo = [...partes, ...central, cab([[4, 0x06054b50], [2, 0], [2, 0], [2, q], [2, q], [4, tam], [4, pos], [2, 0]])];
    const out = new Uint8Array(tudo.reduce((s, b) => s + b.length, 0));
    let o = 0;
    for (const b of tudo) { out.set(b, o); o += b.length; }
    return out;
  }

  const siteOk = (o) => /^(https:\/\/[^/\s]+|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/.test(o || '');

  /** Conteúdo do ZIP: a pasta da ponte com o endereço deste site. */
  function montar(origem) {
    if (!siteOk(origem)) throw new Error('Abra o sistema pelo endereço do site (https://…) para baixar a pasta. A Ponte só funciona com o site, não com o arquivo aberto do computador.');
    const arqs = {};
    for (const [n, t] of Object.entries(RF.PONTE_ARQUIVOS || {})) arqs[`${PASTA}/${n}`] = t;
    if (!Object.keys(arqs).length) throw new Error('Os arquivos da Ponte não estão nesta versão do sistema.');
    arqs[`${PASTA}/site.txt`] = origem + '\r\n';
    return zip(arqs);
  }

  /** Salva o ZIP. No Chrome e no Edge abre a janela "Salvar" já na Área de Trabalho. Devolve 'escolhido', 'downloads' ou false (cancelou). */
  async function baixar() {
    const dados = montar(g.location.origin);
    if (typeof g.showSaveFilePicker === 'function') {
      let h = null;
      try {
        h = await g.showSaveFilePicker({ id: 'riosfarma-ponte', startIn: 'desktop', suggestedName: ARQUIVO, types: [{ description: 'Pasta compactada', accept: { 'application/zip': ['.zip'] } }] });
      } catch (e) {
        if (e && e.name === 'AbortError') return false;
      }
      if (h) {
        const w = await h.createWritable();
        await w.write(dados);
        await w.close();
        return 'escolhido';
      }
    }
    RF.ui.download(ARQUIVO, dados, 'application/zip');
    return 'downloads';
  }

  RF.ponte = { montar, baixar, PASTA, ARQUIVO };
})(typeof window !== 'undefined' ? window : globalThis);
