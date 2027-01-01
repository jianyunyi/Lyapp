const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// The mobile and desktop views share the original board without duplicating it in the app.
config.watchFolders = [...new Set([...config.watchFolders, path.resolve(__dirname, '../../design')])];
module.exports = config;
