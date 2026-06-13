const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Permite o Metro empacotar os arquivos .sql gerados pelo Drizzle como assets/source.
config.resolver.sourceExts.push('sql');

module.exports = config;
