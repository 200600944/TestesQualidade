import globals from "globals";
import pluginJs from "@eslint/js";

export default [
  // 1. Bloqueia a análise de arquivos de terceiros e bibliotecas minificadas
  {
    ignores: [
      "**/dataTables.bootstrap4.min.js",
      "**/jquery.dataTables.min.js",
      "**/bootstrap.bundle.js",
      "**/bootstrap.bundle.min.js",
      "**/bootstrap.min.js",
      "**/popper.min.js",
      "**/jquery-3.6.0.min.js", // Adicionado conforme solicitado
      "node_modules/**"
    ],
  },

  // 2. Aplica as regras recomendadas do ESLint
  pluginJs.configs.recommended,

  // 3. Define as variáveis globais (jQuery e Browser)
  {
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.jquery
      }
    },
    rules: {
      // Suas regras personalizadas (opcional)
    }
  }
];