const CHOSEONG = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const SYLLABLE_START = 0xac00;
const SYLLABLE_END = 0xd7a3;

// 한 글자의 초성. 한글 음절이 아니면 그대로
function initialOf(ch: string) {
  const code = ch.charCodeAt(0);
  if (code < SYLLABLE_START || code > SYLLABLE_END) return ch;
  return CHOSEONG[Math.floor((code - SYLLABLE_START) / 588)];
}

// 입력 한 글자가 후보 한 글자에 맞는지. 초성만 친 글자(ㅇ)는 초성으로 비교
function charMatches(input: string, target: string) {
  return CHOSEONG.includes(input)
    ? initialOf(target) === input
    : input === target;
}

const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, "");

// "ㅇㅅ", "우ㅅ", "우사" 모두 "우사기"에 맞는다. 단어 중간부터 쳐도 됨
export function hangulIncludes(target: string, query: string) {
  const t = [...normalize(target)];
  const q = [...normalize(query)];
  if (q.length === 0) return true;
  for (let start = 0; start + q.length <= t.length; start++) {
    if (q.every((ch, i) => charMatches(ch, t[start + i]))) return true;
  }
  return false;
}
