// Word filter for leaderboard names (App Store guideline 1.2: apps that show player-made text must filter it).
// Two lists, so ordinary names are not caught by accident:
//   STRONG: words with no innocent use. Blocked anywhere in the name, even run together ("xxfuckxx"),
//           spelled with numbers or symbols ("sh1t", "f.u.c.k") or with stretched letters ("fuuuck").
//   WHOLE:  words that hide inside ordinary words ("Dickens", "grape", "Hancock", "class"). Blocked only
//           as a whole word of the name, where a word break is a space, punctuation, a digit or a capital
//           letter ("BigDick" is the two words Big and Dick).
// The filter is a first line. Players can still report a name, and a reported name is hidden until reviewed.

const STRONG = [
  "fuck", "fvck", "phuck", "motherf", "shit", "cunt", "nigger", "nigga", "niggr", "faggot", "fagot",
  "retard", "whore", "bitch", "slut", "pussy", "penis", "vagina", "porn", "hitler", "asshole", "arsehole",
  "bastard", "wanker", "twat", "jizz", "dildo", "hentai", "wetback", "tranny", "blowjob", "handjob", "cocksuck",
  "pedophile", "paedophile", "molest", "killyourself", "bollock", "clit", "cumshot", "boner", "orgasm",
  "kkk", "goatse",
];

const WHOLE = [
  "ass", "asses", "arse", "cock", "cocks", "dick", "dicks", "anal", "anus", "cum", "rape", "raped", "fag", "fags",
  "kike", "spic", "chink", "dyke", "coon", "paki", "negro", "nazi", "nazis", "heil", "sex", "sexy", "tit", "tits",
  "titty", "titties", "boob", "boobs", "hoe", "hoes", "jap", "homo", "wop", "pedo", "kys", "nude", "nudes", "piss",
  "prick", "slag", "skank", "gook", "rapist", "wank",
];

// Numbers and symbols people swap in for letters.
const LEET = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "9": "g", "@": "a", "$": "s", "!": "i", "|": "i", "+": "t" };

const deaccent = (s) => String(s || "").normalize("NFKD").replace(/\p{M}/gu, "");
const unleet = (s) => s.replace(/[01345789@$!|+]/g, (c) => LEET[c] ?? c);
const squash = (s) => unleet(deaccent(s).toLowerCase()).replace(/[^a-z]/g, "");
const collapse = (s) => s.replace(/(.)\1+/g, "$1");

const STRONG_SQ = STRONG.map(squash);
// Stretched letters ("fuuuck") are caught by comparing with doubles removed. Only words that have no
// double letter of their own are compared that way: "nigger" would shrink to "niger" and block the
// country, and "kkk" would shrink to "k" and block nearly every name.
const STRONG_COLLAPSED = STRONG_SQ.filter((w) => collapse(w) === w);
// Real places that contain a strong word.
const ALLOW = ["scunthorpe", "penistone", "clitheroe"];
const WHOLE_SET = new Set(WHOLE);

// Split into words: on anything that is not a letter, and between a lower-case and an upper-case letter.
export function words(name) {
  return [...new Set(deaccent(name)
    .replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2")
    .split(/[^\p{L}0-9@$!|+]+/u)
    .flatMap((w) => {
      // A word made only of letters and swapped-in symbols is read as letters ("4ss" -> "ass");
      // otherwise digits break words ("Ace99" -> "Ace").
      const lw = w.toLowerCase();
      if (/[a-z]/.test(lw) && /^[a-z0-9@$!|+]+$/.test(lw)) return [unleet(lw), ...lw.split(/[^a-z]+/)];
      return lw.split(/[^\p{L}]+/u);
    })
    .filter(Boolean))];
}

export function isOffensive(name) {
  const sq = ALLOW.reduce((s, a) => s.split(a).join(" "), squash(name)).replace(/ /g, "_");
  if (!sq.replace(/_/g, "")) return false;
  const col = collapse(sq);
  if (STRONG_SQ.some((w) => sq.includes(w)) || STRONG_COLLAPSED.some((w) => col.includes(w))) return true;
  return words(name).some((w) => WHOLE_SET.has(w));
}
