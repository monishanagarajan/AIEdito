import nspell from "nspell";

export function createWordChecker(dictionary) {
  const spell = nspell(dictionary);
  return word => {
    if (!/^[a-z]{2,32}$/i.test(word) || spell.correct(word)) return [];
    return spell.suggest(word).filter(value=>/^[a-z]+$/i.test(value)).slice(0,4);
  };
}
