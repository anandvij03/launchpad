import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

const eslintConfig = [
  ...nextCoreWebVitals,
  {
    ignores: [".next/**", "node_modules/**", "convex/_generated/**"],
  },
  {
    rules: {
      "react/no-unescaped-entities": "off",
      // Downgrade React Compiler / React Hooks 7 advisory rules to warnings while legacy effects are cleaned up
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
    },
  },
];

export default eslintConfig;
