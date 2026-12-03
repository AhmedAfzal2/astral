const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const config = withNativeWind(getDefaultConfig(__dirname), {
  input: "./global.css",
});

config.resolver.assetExts.push("bin");

console.log("METRO ASSET EXTS:", config.resolver.assetExts);
console.log("METRO ROOT:", __dirname);

module.exports = config;
