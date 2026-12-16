const WORDS = [
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty',
];

/** Values for {{kinds}} and {{kindsLower}}. "Many" covers the time before services load. */
export function careKinds(count: number | undefined): { kinds: string; kindsLower: string } {
  const word = count ? (WORDS[count - 1] ?? String(count)) : 'many';
  return { kinds: word.charAt(0).toUpperCase() + word.slice(1), kindsLower: word };
}
