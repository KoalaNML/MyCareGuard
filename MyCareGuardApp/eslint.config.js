// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
    rules: {
      // React Native keeps mutable animation drivers (`Animated.Value`) and
      // gesture state in refs by design. The compiler-oriented rule reports
      // those values even when they are only read inside event handlers or
      // animated styles, so it cannot be satisfied without dropping the
      // Animated/PanResponder APIs this app relies on.
      'react-hooks/refs': 'off',
    },
  },
]);
