// 営業支援ドラフト生成（テンプレート）。実績の捏造はしない。不明な項目は【要入力】【要確認】と明示する。
// ここで作るのは下書きのみ。応募・メール送信・契約・正式見積書の提出は人間が承認して行う。
import type { DraftKind } from "./constants";
import { HOUR_PHASES } from "./constants";
import { CATEGORY_KNOWLEDGE } from "./analysis";
import type { Evaluation, Settings } from "./scoring";
import type { Job } from "./repo";

const yen = (n: number | null | undefined) => (n == null ? "【要確認】" : `${Math.round(n).toLocaleString("ja-JP")}円`);
const val = (v: string | number | null | undefined, ph = "【要確認】") => (v == null || v === "" ? ph : String(v));

export const DRAFT_NOTICE =
  "※ 下書きです。内容を人が確認・修正し、承認したうえで自分の手で送信・提出してください（本システムは自動送信しません）。";

export function generateDraft(kind: DraftKind, job: Job, ev: Evaluation, s: Settings): string {
  const k = CATEGORY_KNOWLEDGE[job.category] ?? CATEGORY_KNOWLEDGE["その他"];
  const me = s.my_name || "【屋号・氏名を設定画面で入力】";
  const achievements = s.my_achievements.trim()
    ? s.my_achievements.trim()
    : "【実績は設定画面で事実のみ入力してください。未入力のため記載していません】";

  switch (kind) {
    case "proposal":
      return `${DRAFT_NOTICE}

${val(job.client, "ご担当者")} 様

はじめまして、${me}と申します。
「${job.title}」の募集を拝見し、ご提案いたします。

■ 依頼内容の理解
${job.description ? job.description : "【依頼内容の原文を確認して要約してください】"}

■ ご提案内容（${job.category}）
${k.steps.map((x, i) => `${i + 1}. ${x}`).join("\n")}

■ 進め方・使用技術
${k.techs.map((x) => `・${x}`).join("\n")}
※ 生成 AI（ChatGPT / Claude Code）を作業の効率化に活用し、成果物は私が責任をもって確認します。

■ 自己紹介
${s.my_profile.trim() || "【自己紹介を設定画面で入力】"}

■ 実績
${achievements}

■ 納期・費用
・納期の目安: ${job.deadline ? `締切 ${job.deadline} までに間に合うよう調整します（詳細は要件確認後に確定）` : "【要確認】"}
・費用: 【見積書の下書きを確認のうえ、承認後に提示】

■ 確認させていただきたい点
${k.questions.slice(0, 4).map((x) => `・${x}`).join("\n")}

ご不明点がありましたら、お気軽にご連絡ください。
どうぞよろしくお願いいたします。

${me}`;

    case "estimate": {
      const rate = Math.round(s.target_daily / s.hours_per_day);
      const lines: string[] = [];
      const phases = HOUR_PHASES.map((p) => ({ label: p.label, h: job[p.key] as number | null }));
      if (phases.some((p) => p.h != null)) {
        for (const p of phases) if (p.h != null) lines.push(`| ${p.label} | ${p.h}h | ${yen(Math.round(p.h * rate))} |`);
      } else if (ev.totalHours) {
        lines.push(`| 作業一式（内訳【要入力】） | ${ev.totalHours}h | ${yen(Math.round(ev.totalHours * rate))} |`);
      } else lines.push("| 【項目を入力】 | 【時間】 | 【金額】 |");
      return `${DRAFT_NOTICE}
※ 正式な見積書ではありません。提出前に必ず人が確認・承認してください。

# 御見積書（下書き）
宛先: ${val(job.client, "【宛先】")} 御中
件名: ${job.title}
発行者: ${me}
有効期限: 【要入力】

| 項目 | 工数（推定） | 金額（参考） |
|---|---|---|
${lines.join("\n")}

- 参考単価: 目標日当 ${yen(s.target_daily)} ÷ 1日 ${s.hours_per_day}h = ${yen(rate)}/h（社内の目安。顧客提示単価ではありません）
- 先方掲載の報酬: ${yen(job.reward)}${job.reward_verified ? "（原文確認済み）" : "（未確認）"}
- 提出金額: 【人が決定】（税区分・源泉徴収・インボイス番号の扱いも【要確認】）
- 想定経費: ${job.expenses == null ? "【不明】" : yen(job.expenses)}（顧客負担とするか【要確認】）
- 支払条件: 【要確認】
- 前提条件: 修正回数【要確認】／素材支給【要確認】／検収方法【要確認】`;
    }

    case "hearing":
      return `# ヒアリング項目（${job.title}）

## 共通
- 依頼の背景・目的（解決したい課題は何か）
- 成果物の完成イメージ・受け入れ（検収）条件
- 希望納期と、その理由
- 予算と、報酬の支払条件（時期・税区分）
- 意思決定者・やり取りの窓口・連絡手段
- 修正対応の範囲と回数
- 納品後の運用・保守・追加依頼の見込み（継続契約）
${job.reward_verified ? "" : "- 掲載されている報酬額の正確な条件（原文との差異がないか）\n"}
## ${job.category}向け
${k.questions.map((x) => `- ${x}`).join("\n")}

## 情報セキュリティ
- 取り扱うデータの機密性・個人情報の有無
- 秘密保持契約（NDA）の要否
- アクセス権限・認証情報の受け渡し方法`;

    case "deck":
      return `# 商談用資料の構成案（${job.title}）
${DRAFT_NOTICE}

1. 表紙: ${job.title} ／ ${me}
2. 本日の目的とアジェンダ
3. 課題の理解（${job.description ? "掲載内容の要約を記入" : "【ヒアリング結果を記入】"}）
4. ご提案: ${job.category} の進め方
${k.steps.map((x, i) => `   - 工程${i + 1}: ${x}`).join("\n")}
5. 使用技術・体制（生成 AI 活用 + 人による品質確認）
${k.techs.map((x) => `   - ${x}`).join("\n")}
6. スケジュール案: ${job.deadline ? `締切 ${job.deadline} から逆算【要確認】` : "【要確認】"}
7. 費用・お支払い条件: 【承認済みの見積書に基づき記載】
8. 実績: ${achievements}
9. リスクと対策
${k.risks.map((x) => `   - ${x}`).join("\n")}
10. 納品後のご提案: ${k.continuation}
11. 次のステップ（確認事項・決定事項）`;

    case "spec":
      return `# 開発仕様書（ドラフト）: ${job.title}

> 状態: 下書き（顧客との合意前）。不明点は【要確認】のまま残し、推測で埋めない。

## 1. 目的・背景
${job.description ?? "【要確認】"}

## 2. スコープ
- 対象（やること）: 【要確認】
- 対象外（やらないこと）: 【要確認】

## 3. 機能要件
【ヒアリング結果から記入】
参考（${job.category} の一般的な論点）:
${k.questions.map((x) => `- ${x}`).join("\n")}

## 4. 非機能要件
- セキュリティ: 個人情報・認証情報の扱い【要確認】
- 性能・可用性: 【要確認】
- 運用・保守: 【要確認】

## 5. 技術構成（案）
${k.techs.map((x) => `- ${x}`).join("\n")}

## 6. 工程
${k.steps.map((x, i) => `${i + 1}. ${x}`).join("\n")}

## 7. 納期・体制
- 締切: ${val(job.deadline)}
- 推定総工数: ${ev.totalHours ? `${ev.totalHours}h（${job.hours_verified ? "確認済み" : "推定"}）` : "【未見積り】"}

## 8. 受け入れ条件
【検収基準を顧客と合意】

## 9. リスク
${k.risks.map((x) => `- ${x}`).join("\n")}`;

    case "claude_prompt":
      return `あなたは熟練のシニアエンジニアです。次の案件を開発してください。まず計画を提示し、私の承認後に実装してください。

# 案件
- 名称: ${job.title}
- 種別: ${job.category}
- 依頼内容: ${job.description ?? "【要確認】"}
- 応募条件・要件: ${job.requirements ?? "【要確認】"}
- 必要スキル: ${job.skills.length ? job.skills.join("、") : "【要確認】"}
- 締切: ${val(job.deadline)}
- 推定総工数: ${ev.totalHours ? `${ev.totalHours}h` : "未見積り"}

# 進め方
${k.steps.map((x, i) => `${i + 1}. ${x}`).join("\n")}

# 守ること
- 仕様に書かれていないことは推測で実装せず、確認事項として列挙して私に質問する。
- 認証情報・顧客データはコードやログに含めない（環境変数で管理）。
- 入力検証・エラー処理・ログを実装する。
- 変更後は実際に動かして確認し、テスト結果を報告する。架空のデータはサンプルと明記する。
- 外部サービスへの送信・課金・本番公開が必要になったら、実行前に私へ確認する。

# 技術候補
${k.techs.map((x) => `- ${x}`).join("\n")}

# 完了条件
- README に起動方法・実装済み機能・未実装機能を記載
- 主要機能のテストが通る
- 受け入れ条件を満たすことを手順つきで示す`;
  }
}
