export const personalNamePattern = /^[\p{L}\p{M} ]*$/u;
export const personalNameMessage = "Use letters and spaces only.";

const removeOtherCharacters = (value: string) => value.replace(/[^\p{L}\p{M} ]/gu, "");

/** Clean typed and pasted text before notifying the form, preserving the edit position. */
export function cleanPersonalNameInput(input: HTMLInputElement) {
  const original = input.value;
  const cleaned = removeOtherCharacters(original);
  if (original !== cleaned) {
    const cursor = input.selectionStart;
    input.value = cleaned;
    if (cursor !== null) {
      const position = removeOtherCharacters(original.slice(0, cursor)).length;
      input.setSelectionRange(position, position);
    }
  }
  return cleaned;
}
