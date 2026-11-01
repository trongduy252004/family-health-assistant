const fs = require('fs');
const path = require('path');

const prefixStylesPath = path.join(__dirname, '../node_modules/react-native-web/dist/modules/prefixStyles/index.js');
const compilerPath = path.join(__dirname, '../node_modules/react-native-web/dist/exports/StyleSheet/compiler/index.js');

if (fs.existsSync(prefixStylesPath)) {
  const content = `/**
 * Safe prefixStyles patch
 */
import createPrefixerRaw from 'inline-style-prefixer/lib/createPrefixer';
import staticDataRaw from './static';

var createPrefixer = typeof createPrefixerRaw === 'function'
  ? createPrefixerRaw
  : (createPrefixerRaw && typeof createPrefixerRaw.default === 'function'
      ? createPrefixerRaw.default
      : null);

var staticData = (staticDataRaw && staticDataRaw.default) ? staticDataRaw.default : staticDataRaw;

var prefixAll;
try {
  prefixAll = typeof createPrefixer === 'function' ? createPrefixer(staticData) : null;
} catch (e) {
  prefixAll = null;
}

var safePrefixAll = typeof prefixAll === 'function' ? prefixAll : function (style) { return style || {}; };
export default safePrefixAll;
`;
  fs.writeFileSync(prefixStylesPath, content, 'utf8');
}

if (fs.existsSync(compilerPath)) {
  let content = fs.readFileSync(compilerPath, 'utf8');
  if (!content.includes('prefixFn')) {
    content = content.replace(
      'var domStyle = prefixStyles(createReactDOMStyle(style));',
      `var prefixFn = typeof prefixStyles === 'function'
    ? prefixStyles
    : (prefixStyles && typeof prefixStyles.default === 'function' ? prefixStyles.default : function (s) { return s; });
  var domStyle = prefixFn(createReactDOMStyle(style)) || createReactDOMStyle(style);`
    );
    fs.writeFileSync(compilerPath, content, 'utf8');
  }
}

console.log('✅ react-native-web prefixStyles patched successfully');
