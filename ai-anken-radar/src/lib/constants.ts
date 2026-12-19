// 共通の定数（ステータス・カテゴリ・情報源など）

export const STATUSES = [
  "未応募",
  "提案準備",
  "応募済み",
  "商談中",
  "受注",
  "開発中",
  "納品済み",
  "入金済み",
  "見送り",
] as const;
export type Status = (typeof STATUSES)[number];

/** 人間の承認（確認ダイアログ）が必須のステータス遷移先 */
export const APPROVAL_REQUIRED: Status[] = ["応募済み", "受注"];

export const CATEGORIES = [
  "AIシステム開発",
  "ホームページ制作",
  "Webアプリ開発",
  "業務自動化",
  "AIチャットボット",
  "Excel・スプレッドシート自動化",
  "SNS運用",
  "MEO対策",
  "営業リスト作成",
  "データ分析",
  "API連携",
  "DX支援",
  "自治体向けシステム開発",
  "その他",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const SOURCES = [
  "クラウドワークス",
  "ランサーズ",
  "ココナラ",
  "Indeed",
  "企業公式サイト",
  "政府調達ポータル",
  "デジタル庁",
  "自治体公募",
  "その他",
] as const;

/** 発注者と直接契約でき、プラットフォーム手数料が原則かからない情報源（設定で変更可） */
export const DIRECT_SOURCES = ["企業公式サイト", "政府調達ポータル", "デジタル庁", "自治体公募"];

export const CONTINUATIONS = ["高", "中", "低", "不明"] as const;
export const RECRUIT_STATES = ["募集中", "終了", "不明"] as const;

export const RANKS = ["S", "A", "B", "C", "未評価"] as const;
export type Rank = (typeof RANKS)[number];

export const DRAFT_KINDS = [
  { key: "proposal", label: "応募用提案文" },
  { key: "estimate", label: "見積書の下書き" },
  { key: "hearing", label: "ヒアリング項目" },
  { key: "deck", label: "商談用資料" },
  { key: "spec", label: "開発仕様書" },
  { key: "claude_prompt", label: "Claude Code用プロンプト" },
] as const;
export type DraftKind = (typeof DRAFT_KINDS)[number]["key"];

export const HOUR_PHASES = [
  { key: "h_sales", label: "営業・提案" },
  { key: "h_meeting", label: "打ち合わせ" },
  { key: "h_dev", label: "開発" },
  { key: "h_test", label: "テスト" },
  { key: "h_fix", label: "修正" },
  { key: "h_delivery", label: "納品" },
] as const;

/** 「工数の目安を入力」ボタン用。カテゴリごとの仮の総時間（営業〜納品を含む）。必ず案件ごとに見直すこと。 */
export const HOURS_HINT: Record<string, number> = {
  AIシステム開発: 60,
  ホームページ制作: 24,
  Webアプリ開発: 60,
  業務自動化: 20,
  AIチャットボット: 40,
  "Excel・スプレッドシート自動化": 16,
  SNS運用: 20,
  MEO対策: 20,
  営業リスト作成: 12,
  データ分析: 30,
  API連携: 30,
  DX支援: 24,
  自治体向けシステム開発: 80,
  その他: 20,
};
