export type Viseme = "aa" | "E" | "I" | "O" | "U" | "PP" | "SS" | "TH" | "DD" | "FF" | "kk" | "nn" | "RR" | "CH";
export class LipsyncEn {
  preProcessText(text: string): string;
  wordsToVisemes(word: string): { words: string; visemes: Viseme[]; times: number[]; durations: number[] };
}
