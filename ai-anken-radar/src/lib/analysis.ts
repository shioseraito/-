// 案件分析（ルールベース）。外部 AI API には接続しない（Phase 1）。
// 原文にない数値・事実は作らない。推定は必ず「推定」と明示する。
import { HOUR_PHASES } from "./constants";
import { daysBetween, jstDate } from "./dates";
import type { Evaluation, Settings } from "./scoring";
import { totalHoursOf } from "./scoring";
import type { Job } from "./repo";

interface CategoryKnowledge {
  techs: string[];
  steps: string[];
  questions: string[];
  continuation: string;
  chatgpt: string[];
  claude: string[];
  risks: string[];
}

const K: Record<string, CategoryKnowledge> = {
  AIシステム開発: {
    techs: ["LLM API（OpenAI / Anthropic）", "Python または TypeScript", "ベクトル検索（必要な場合）", "評価データの作成"],
    steps: ["要件定義・ユースケース整理", "プロンプト/データ設計", "プロトタイプ", "評価・精度改善", "本実装", "テスト", "納品・運用説明"],
    questions: ["AI に任せる範囲と人が確認する範囲", "利用データの機密性・外部送信の可否", "精度の合格基準", "API 利用料の負担者"],
    continuation: "精度改善・運用保守・利用ログ分析レポートの月額プラン",
    chatgpt: ["要件の言語化・壁打ち", "プロンプト案とテストケース案の作成", "提案文・ドキュメントの下書き"],
    claude: ["実装・リファクタ・テスト作成", "評価スクリプトの作成", "READMEと運用手順書の整備"],
    risks: ["精度要件が曖昧だと終わりがない", "API 従量課金の見積り漏れ", "機密データの取り扱い"],
  },
  ホームページ制作: {
    techs: ["HTML/CSS/JavaScript", "Next.js または静的サイト", "WordPress（指定がある場合）", "SEO・表示速度の基本対応"],
    steps: ["ヒアリング・構成案", "デザイン/ワイヤー", "コーディング", "スマホ対応・表示確認", "修正対応", "公開・引き渡し"],
    questions: ["ページ数・必要機能（フォーム等）", "素材（文章・写真・ロゴ）の支給有無", "ドメイン・サーバーの有無と管理者", "修正回数の上限"],
    continuation: "更新代行・アクセス解析・MEO/SNS 連携の月額運用",
    chatgpt: ["構成案・コピー案の作成", "SEO タイトル/説明文の案"],
    claude: ["コーディング・レスポンシブ対応", "表示確認の自動化", "公開手順書の作成"],
    risks: ["素材支給の遅れによる遅延", "修正回数が無制限になりやすい", "デザインの好みの食い違い"],
  },
  Webアプリ開発: {
    techs: ["Next.js / TypeScript", "SQLite または PostgreSQL", "認証・権限管理", "入力検証・ログ"],
    steps: ["要件定義", "画面・DB 設計", "実装", "テスト", "受け入れ確認・修正", "デプロイ・引き渡し"],
    questions: ["利用者数と権限の種類", "既存システム・データの移行有無", "ホスティング先と運用担当", "優先機能（MVP の範囲）"],
    continuation: "機能追加の準委任契約・保守運用",
    chatgpt: ["要件の整理と受け入れ条件の文章化", "画面項目の洗い出し"],
    claude: ["設計に沿った実装", "テストコード・E2E 確認", "デプロイ手順書"],
    risks: ["要件追加（スコープ拡大）", "既存データ移行の手間", "運用フェーズの責任範囲"],
  },
  業務自動化: {
    techs: ["Python / Google Apps Script", "API 連携・スケジュール実行", "ログ・エラー通知"],
    steps: ["現行業務の確認", "自動化範囲の合意", "実装", "テスト（実データの写し）", "引き渡し・手順書"],
    questions: ["現状の手順と所要時間", "入力データの形式・件数", "失敗時の対応と通知先", "実行環境（誰の PC / クラウド）"],
    continuation: "対象業務の拡大・運用保守",
    chatgpt: ["現行手順の整理", "例外パターンの洗い出し"],
    claude: ["スクリプト実装・テスト", "エラー通知とログ", "手順書作成"],
    risks: ["例外パターンの見落とし", "先方環境の権限不足", "仕様変更時の保守責任"],
  },
  AIチャットボット: {
    techs: ["LLM API", "FAQ/ナレッジ整備（RAG）", "Web 埋め込み or LINE 連携", "回答ログ・管理画面"],
    steps: ["FAQ・ナレッジの整理", "回答方針/禁止事項の設計", "実装", "回答品質テスト", "改善・公開", "運用説明"],
    questions: ["回答の根拠とする資料の範囲", "回答できない質問の扱い（有人対応への引継ぎ）", "個人情報の入力可否", "月間想定利用数と API 費用負担"],
    continuation: "FAQ 更新・回答品質レポート・利用状況分析の月額運用",
    chatgpt: ["FAQ の整理・言い換え", "テスト質問の作成", "回答トーンの検討"],
    claude: ["実装・管理画面", "回答評価スクリプト", "デプロイ手順"],
    risks: ["誤回答（もっともらしい誤情報）", "個人情報の混入", "API 費用の膨張"],
  },
  "Excel・スプレッドシート自動化": {
    techs: ["Google Apps Script / Excel VBA / Python", "データ検証・集計", "権限設定"],
    steps: ["現行シートの確認", "集計仕様の合意", "実装", "テスト", "引き渡し・説明"],
    questions: ["元データのレイアウトと件数", "集計ルール（例外の扱い）", "利用者と権限", "既存ファイルのバックアップ"],
    continuation: "追加集計・レポート自動化の継続依頼",
    chatgpt: ["集計ルールの文章化", "関数・スクリプトの叩き台"],
    claude: ["スクリプト実装・テスト", "エラー処理", "操作マニュアル"],
    risks: ["元データの表記ゆれ", "先方のシート構造変更", "アクセス権限の制約"],
  },
  SNS運用: {
    techs: ["投稿企画・文面作成", "画像制作（Canva 等）", "分析（インサイト）"],
    steps: ["アカウント方針の合意", "投稿カレンダー作成", "制作・承認", "投稿・反応対応", "月次レポート"],
    questions: ["目的（認知/来店/採用）と KPI", "投稿の承認フロー", "素材・撮影の可否", "炎上時の対応方針"],
    continuation: "月額運用そのものが継続契約",
    chatgpt: ["投稿案・ハッシュタグ案", "月次レポートの文章"],
    claude: ["レポート自動集計スクリプト", "投稿カレンダー管理"],
    risks: ["成果（フォロワー数等）の期待値ずれ", "承認遅延", "著作権・肖像権"],
  },
  MEO対策: {
    techs: ["Google ビジネスプロフィール", "口コミ対応方針", "順位・閲覧数の計測"],
    steps: ["現状調査", "情報整備", "投稿・写真運用", "口コミ対応", "月次レポート"],
    questions: ["アカウントの管理権限", "対象キーワード・エリア", "口コミ返信の承認フロー", "成果の定義"],
    continuation: "月額運用が前提",
    chatgpt: ["投稿文・口コミ返信案", "レポート文面"],
    claude: ["レポート集計の自動化"],
    risks: ["順位保証の要求", "アカウント権限の未取得", "ガイドライン違反による停止"],
  },
  営業リスト作成: {
    techs: ["公開情報の収集（規約順守）", "スプレッドシート整理", "重複・正規化"],
    steps: ["条件定義", "収集方法の確認（規約・法令）", "作成", "品質確認", "納品"],
    questions: ["対象業種・地域・件数", "取得元の指定と利用可否", "個人情報の扱い", "納品形式"],
    continuation: "定期更新・追加リストの継続依頼",
    chatgpt: ["条件の整理", "重複判定ルール案"],
    claude: ["整形・重複排除スクリプト"],
    risks: ["サイト規約・個人情報保護法への抵触", "情報の古さ", "スクレイピング禁止サイトの混入"],
  },
  データ分析: {
    techs: ["Python（pandas）/ SQL / スプレッドシート", "可視化（グラフ・ダッシュボード）", "レポート作成"],
    steps: ["目的・指標の確認", "データ確認・整形", "分析", "可視化", "レポート・報告会", "修正"],
    questions: ["分析の目的と意思決定", "データの量・形式・欠損", "機密/個人情報の有無", "報告形式"],
    continuation: "定期レポート化・ダッシュボード運用",
    chatgpt: ["分析観点の整理", "レポートの文章化"],
    claude: ["分析スクリプト・可視化の実装", "再現手順の整備"],
    risks: ["データ品質不良", "目的が曖昧で結論が出ない", "機密データの取り扱い"],
  },
  API連携: {
    techs: ["REST/Webhook", "認証（OAuth/APIキー）", "再実行・エラー通知", "ログ"],
    steps: ["API 仕様の確認", "連携設計", "実装", "テスト環境での検証", "本番切替・監視"],
    questions: ["双方の API 仕様書とテスト環境の有無", "実行頻度とデータ量", "失敗時の通知・再実行", "認証情報の受け渡し方法"],
    continuation: "連携先追加・監視運用",
    chatgpt: ["仕様のすり合わせ文書", "異常系の洗い出し"],
    claude: ["連携実装・テスト", "リトライ/ログ設計", "運用手順書"],
    risks: ["先方 API の仕様変更・制限", "認証情報の管理", "本番切替時の障害"],
  },
  DX支援: {
    techs: ["業務フロー整理", "ツール選定（既存SaaS優先）", "小規模自動化"],
    steps: ["現状ヒアリング", "課題の優先順位付け", "改善提案", "小さく導入", "定着支援"],
    questions: ["解決したい課題と効果指標", "関係者・意思決定者", "既存ツールと予算", "社内の担当者"],
    continuation: "伴走支援・追加の自動化案件",
    chatgpt: ["ヒアリング設計・提案資料の下書き"],
    claude: ["小規模ツールの実装"],
    risks: ["期待が大きく成果の定義が曖昧", "社内の協力不足", "ツール費用の負担"],
  },
  自治体向けシステム開発: {
    techs: ["仕様書準拠の開発", "セキュリティ要件（自治体ガイドライン）", "ドキュメント整備", "アクセシビリティ"],
    steps: ["仕様書の精読・参加資格の確認", "見積・提案書", "設計", "実装", "検査対応", "納品・保守"],
    questions: ["入札参加資格・提出書類", "セキュリティ要件・設置場所", "検収条件と支払条件", "保守期間・範囲"],
    continuation: "保守契約・次年度の更新案件",
    chatgpt: ["仕様書の要約・論点整理", "提案書の下書き"],
    claude: ["実装・テスト・ドキュメント"],
    risks: ["書類・手続きの工数が大きい", "検収まで入金が遅い", "仕様変更の扱い"],
  },
  その他: {
    techs: ["要件に応じて選定"],
    steps: ["要件確認", "見積・合意", "実施", "確認・修正", "納品"],
    questions: ["依頼の目的と成果物", "納期・予算", "確認・承認の担当者"],
    continuation: "初回成果を踏まえた追加提案",
    chatgpt: ["要件整理・文書の下書き"],
    claude: ["実装・自動化できる部分の作成"],
    risks: ["要件が不明確"],
  },
};

export interface Analysis {
  generatedBy: string;
  recommendReasons: string[];
  passReasons: string[];
  techs: string[];
  steps: { name: string; hours: number | null }[];
  delivery: string;
  questions: string[];
  risks: string[];
  profit: { reward: number | null; fee: number | null; expenses: number | null; net: number | null; hours: number | null; daily: number | null; label: string };
  continuationIdea: string;
  roles: { chatgpt: string[]; claude: string[]; human: string[] };
  winProbability: string;
}

const yen = (n: number | null | undefined) => (n == null ? "不明" : `${Math.round(n).toLocaleString("ja-JP")}円`);

export function analyze(job: Job, ev: Evaluation, s: Settings): Analysis {
  const k = K[job.category] ?? K["その他"];
  const today = jstDate();
  const recommend: string[] = [];
  const pass: string[] = [];

  if (ev.evaluated) {
    if (ev.dailyRate! >= s.target_daily) recommend.push(`実質日当 ${yen(ev.dailyRate)} が目標 ${yen(s.target_daily)} 以上${ev.provisional ? "（暫定）" : ""}`);
    else if (ev.dailyRate! >= s.target_daily * 0.65) recommend.push(`実質日当 ${yen(ev.dailyRate)} は目標の 65% 以上${ev.provisional ? "（暫定）" : ""}`);
    else pass.push(`実質日当 ${yen(ev.dailyRate)} が目標 ${yen(s.target_daily)} を大きく下回る`);
    if (ev.breakdown!.fit >= 20) recommend.push("得意領域で、ChatGPT と Claude Code を使って少人数で対応しやすい");
    else if (ev.breakdown!.fit < 14) pass.push("対応可能性の点数が低い（難易度・スキル不一致の可能性）");
    if (ev.breakdown!.clarity >= 12) recommend.push("依頼内容が比較的明確");
    else if (ev.breakdown!.clarity < 8) pass.push("依頼内容が不明確で、手戻りの恐れ");
  } else {
    pass.push(ev.unevaluatedReason ?? "評価できる情報が不足");
  }
  if (job.continuation === "高") recommend.push("継続契約の可能性が高い（入力値）");
  if (job.continuation === "不明") recommend.push("継続契約の可能性は不明（確認事項に追加）");
  if (ev.majorRisk) pass.push("重大リスクあり: " + ev.riskReasons.join(" / "));
  else for (const r of ev.riskReasons) pass.push(r);
  if (job.skip_recommended) pass.push("見送り推奨に設定済み");

  // 工程（ユーザーが内訳を入れている場合のみ工数を表示）
  const hasBreakdown = HOUR_PHASES.some((p) => typeof job[p.key] === "number");
  const steps = k.steps.map((name) => ({ name, hours: null as number | null }));
  const phases = HOUR_PHASES.map((p) => ({ label: p.label, h: job[p.key] as number | null }));

  const total = totalHoursOf(job);
  let delivery = "総作業時間が不明のため想定納期は出せません。";
  if (total != null && total > 0) {
    const days = Math.ceil(total / s.hours_per_day);
    delivery = `作業時間のみで約 ${days} 営業日（総 ${total}h ÷ 1日 ${s.hours_per_day}h）。先方の確認待ち・修正期間は含みません（推定）。`;
    if (job.deadline) {
      const left = daysBetween(today, job.deadline);
      delivery += left >= 0 ? ` 締切まで ${left} 日。` : ` 締切を ${-left} 日過ぎています。`;
      if (left >= 0 && days > left) pass.push(`作業日数（約${days}日）が締切までの日数（${left}日）を超える見込み`);
    }
  }

  const questions = [...k.questions];
  if (!job.reward_verified) questions.unshift("契約報酬・支払条件（税込/税抜、支払時期）の確認");
  if (job.expenses == null) questions.push("追加経費（API 利用料・ツール費用など）の負担者");
  if (job.continuation === "不明") questions.push("納品後の運用・保守・追加依頼の見込み");
  if (!job.source_checked) questions.unshift("掲載原文の再確認（本システムの登録内容との差異）");

  const risks = [...k.risks];
  if (ev.provisional) risks.push("評価に推定値・仮定値を含む（" + ev.assumptions.length + " 件）。確定前に原文で確認すること");

  return {
    generatedBy: "ルールベース生成（外部 AI 未接続）。入力済みの情報とカテゴリ別の定型知識のみから作成した推定です。",
    recommendReasons: recommend.length ? recommend : ["現時点で明確な推奨理由なし（情報不足）"],
    passReasons: pass.length ? pass : ["現時点で明確な見送り理由なし"],
    techs: k.techs,
    steps: hasBreakdown
      ? phases.filter((p) => p.h != null).map((p) => ({ name: p.label, hours: p.h }))
      : steps,
    delivery,
    questions,
    risks,
    profit: {
      reward: ev.reward, fee: ev.fee, expenses: ev.expenses, net: ev.net, hours: ev.totalHours, daily: ev.dailyRate,
      label: ev.evaluated ? (ev.provisional ? "暫定（推定値・仮定値を含む）" : "確定値ベース") : "未評価",
    },
    continuationIdea: k.continuation,
    roles: {
      chatgpt: k.chatgpt,
      claude: k.claude,
      human: ["応募・契約・正式見積書の提出の最終承認", "顧客とのやり取り・合意", "成果物の最終確認", "請求・入金確認"],
    },
    winProbability:
      "受注確率は実績データが蓄積されるまで算出しません（現在は確定値として扱わない）。受注管理に応募・受注の実績を記録すると、ダッシュボードの受注率に反映されます。",
  };
}

export { K as CATEGORY_KNOWLEDGE };
