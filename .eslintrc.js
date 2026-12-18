module.exports = {
  root: true,
  extends: '@react-native',
  rules: {
    // `void` como instrução é a forma de dizer "esta promise fica ao acaso,
    // de propósito". Sem esta opção, cada uma dessas vinte e tal chamadas
    // penduradas daria um aviso — e trocar por `.catch(() => {})` esconderia
    // rejeições que são bugs.
    'no-void': ['warn', { allowAsStatement: true }],
  },
  overrides: [
    {
      // O setup roda fora do ambiente de teste, mas usa o global `jest`.
      files: ['jest.setup.js'],
      env: { jest: true },
    },
    {
      // `no-floating-promises` só sabe o que é uma promise se tiver os tipos:
      // sem `project`, o parser não tem informação de tipo nenhuma e a regra
      // nem chega a avaliar. O `tsconfig.json` inclui todos os `.ts`/`.tsx` do
      // repositório, por isso serve de projeto para eles.
      //
      // O `tsconfigRootDir` fica preso ao ficheiro de configuração para que
      // o caminho valha igual, venha o eslint de onde vier.
      files: ['**/*.ts', '**/*.tsx'],
      parserOptions: {
        project: './tsconfig.json',
        tsconfigRootDir: __dirname,
      },
      rules: {
        // Erro, não aviso: uma promise pendurada é um bug silencioso — o
        // `.catch` some e a rejeição morre sem ninguém a ver.
        '@typescript-eslint/no-floating-promises': 'error',
      },
    },
  ],
};
