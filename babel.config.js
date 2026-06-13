module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      // Permite `import migration from './x.sql'` para as migrations do Drizzle.
      ['inline-import', { extensions: ['.sql'] }],
    ],
  };
};
