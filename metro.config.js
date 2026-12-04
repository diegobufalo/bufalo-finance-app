const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Permite o Metro empacotar os arquivos .sql gerados pelo Drizzle como assets/source.
config.resolver.sourceExts.push('sql');

// Na web o expo-sqlite carrega o SQLite como WebAssembly e usa SharedArrayBuffer, que o
// navegador só libera com os cabeçalhos de isolamento abaixo.
if (!config.resolver.assetExts.includes('wasm')) config.resolver.assetExts.push('wasm');

// O servidor de desenvolvimento do Expo entrega a página HTML antes de passar pelos middlewares
// do Metro, então os cabeçalhos são aplicados a toda resposta HTTP deste processo. Este arquivo
// só roda no `expo start`/`expo export`; em produção quem envia os cabeçalhos é a hospedagem.
const http = require('node:http');
const writeHead = http.ServerResponse.prototype.writeHead;
http.ServerResponse.prototype.writeHead = function (...args) {
  if (!this.headersSent) {
    this.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
    this.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  }
  return writeHead.apply(this, args);
};

module.exports = config;
