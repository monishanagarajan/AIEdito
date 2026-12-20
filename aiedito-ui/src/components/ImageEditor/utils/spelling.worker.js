import { createWordChecker } from "./englishSpelling.js";
// The package entry point reads files with node:fs. Bundle its data for the browser.
import aff from "../../../../node_modules/dictionary-en/index.aff?raw";
import dic from "../../../../node_modules/dictionary-en/index.dic?raw";

const check = createWordChecker({aff,dic});
self.onmessage = ({data:word}) => {
  self.postMessage({word,choices:check(word)});
};
