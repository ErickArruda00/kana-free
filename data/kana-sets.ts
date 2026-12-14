import { kanaByMode, type KanaMode } from "@/data/kana";

export type KanaSet = "all" | "basic" | "dakuten" | "yoon" | "rows";
export type KanaRowId =
  | "a"
  | "ka"
  | "sa"
  | "ta"
  | "na"
  | "ha"
  | "ma"
  | "ya"
  | "ra"
  | "wa";

export const KANA_ROWS: {
  id: KanaRowId;
  label: string;
  hiragana: string[];
  katakana: string[];
}[] = [
  {
    id: "a",
    label: "A",
    hiragana: ["あ", "い", "う", "え", "お"],
    katakana: ["ア", "イ", "ウ", "エ", "オ"],
  },
  {
    id: "ka",
    label: "Ka",
    hiragana: ["か", "き", "く", "け", "こ"],
    katakana: ["カ", "キ", "ク", "ケ", "コ"],
  },
  {
    id: "sa",
    label: "Sa",
    hiragana: ["さ", "し", "す", "せ", "そ"],
    katakana: ["サ", "シ", "ス", "セ", "ソ"],
  },
  {
    id: "ta",
    label: "Ta",
    hiragana: ["た", "ち", "つ", "て", "と"],
    katakana: ["タ", "チ", "ツ", "テ", "ト"],
  },
  {
    id: "na",
    label: "Na",
    hiragana: ["な", "に", "ぬ", "ね", "の"],
    katakana: ["ナ", "ニ", "ヌ", "ネ", "ノ"],
  },
  {
    id: "ha",
    label: "Ha",
    hiragana: ["は", "ひ", "ふ", "へ", "ほ"],
    katakana: ["ハ", "ヒ", "フ", "ヘ", "ホ"],
  },
  {
    id: "ma",
    label: "Ma",
    hiragana: ["ま", "み", "む", "め", "も"],
    katakana: ["マ", "ミ", "ム", "メ", "モ"],
  },
  {
    id: "ya",
    label: "Ya",
    hiragana: ["や", "ゆ", "よ"],
    katakana: ["ヤ", "ユ", "ヨ"],
  },
  {
    id: "ra",
    label: "Ra",
    hiragana: ["ら", "り", "る", "れ", "ろ"],
    katakana: ["ラ", "リ", "ル", "レ", "ロ"],
  },
  {
    id: "wa",
    label: "Wa",
    hiragana: ["わ", "を", "ん"],
    katakana: ["ワ", "ヲ", "ン"],
  },
];

const HIRA_DAKUTEN = [
  "が",
  "ぎ",
  "ぐ",
  "げ",
  "ご",
  "ざ",
  "じ",
  "ず",
  "ぜ",
  "ぞ",
  "だ",
  "ぢ",
  "づ",
  "で",
  "ど",
  "ば",
  "び",
  "ぶ",
  "べ",
  "ぼ",
  "ぱ",
  "ぴ",
  "ぷ",
  "ぺ",
  "ぽ",
];

const KATA_DAKUTEN = [
  "ガ",
  "ギ",
  "グ",
  "ゲ",
  "ゴ",
  "ザ",
  "ジ",
  "ズ",
  "ゼ",
  "ゾ",
  "ダ",
  "ヂ",
  "ヅ",
  "デ",
  "ド",
  "バ",
  "ビ",
  "ブ",
  "ベ",
  "ボ",
  "パ",
  "ピ",
  "プ",
  "ペ",
  "ポ",
];

const HIRA_YOON = [
  "きゃ",
  "きゅ",
  "きょ",
  "しゃ",
  "しゅ",
  "しょ",
  "ちゃ",
  "ちゅ",
  "ちょ",
  "にゃ",
  "にゅ",
  "にょ",
  "ひゃ",
  "ひゅ",
  "ひょ",
  "みゃ",
  "みゅ",
  "みょ",
  "りゃ",
  "りゅ",
  "りょ",
  "ぎゃ",
  "ぎゅ",
  "ぎょ",
  "じゃ",
  "じゅ",
  "じょ",
  "びゃ",
  "びゅ",
  "びょ",
  "ぴゃ",
  "ぴゅ",
  "ぴょ",
];

const KATA_YOON = [
  "キャ",
  "キュ",
  "キョ",
  "シャ",
  "シュ",
  "ショ",
  "チャ",
  "チュ",
  "チョ",
  "ニャ",
  "ニュ",
  "ニョ",
  "ヒャ",
  "ヒュ",
  "ヒョ",
  "ミャ",
  "ミュ",
  "ミョ",
  "リャ",
  "リュ",
  "リョ",
  "ギャ",
  "ギュ",
  "ギョ",
  "ジャ",
  "ジュ",
  "ジョ",
  "ビャ",
  "ビュ",
  "ビョ",
  "ピャ",
  "ピュ",
  "ピョ",
];

function charsForMode(mode: KanaMode, list: string[]) {
  const dict = kanaByMode[mode];
  const out: Record<string, string> = {};
  for (const ch of list) {
    if (dict[ch]) out[ch] = dict[ch];
  }
  return out;
}

export function buildKanaPool(
  modes: KanaMode[],
  set: KanaSet,
  rows: KanaRowId[],
): Record<string, string> {
  const out: Record<string, string> = {};

  for (const mode of modes) {
    let part: Record<string, string> = {};

    if (set === "all") {
      part = { ...kanaByMode[mode] };
    } else if (set === "basic") {
      const basic = KANA_ROWS.flatMap((r) =>
        mode === "hiragana" ? r.hiragana : r.katakana,
      );
      part = charsForMode(mode, basic);
    } else if (set === "dakuten") {
      part = charsForMode(
        mode,
        mode === "hiragana" ? HIRA_DAKUTEN : KATA_DAKUTEN,
      );
    } else if (set === "yoon") {
      part = charsForMode(mode, mode === "hiragana" ? HIRA_YOON : KATA_YOON);
    } else if (set === "rows") {
      const selected = KANA_ROWS.filter((r) => rows.includes(r.id));
      const list = selected.flatMap((r) =>
        mode === "hiragana" ? r.hiragana : r.katakana,
      );
      part = charsForMode(mode, list);
    }

    Object.assign(out, part);
  }

  return out;
}
