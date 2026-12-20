# CLAUDE.md — AI案件レーダー

Claude Code 向けガイド。経営者1名＋ChatGPT＋Claude Code で日当5万円→年商1億円を目指す、自社専用の案件検索・採算評価・受注管理システム。

## 構成（Next.js 16 / TypeScript / Tailwind 4 / node:sqlite）
- `src/lib/scoring.ts` — 100点評価・実質日当・S/A/B/C 判定（純粋関数。ここが中核）
- `src/lib/schema.ts` — 入力検証（zod）・日本語キー対応・金額表記ゆれ
- `src/lib/repo.ts` — DB アクセス・取り込み・ダッシュボード集計・承認チェック
- `src/lib/analysis.ts` / `drafts.ts` — ルールベース分析・営業ドラフト（外部 AI 未接続）
- `src/lib/sources/` — `fetcher.ts`（SSRF対策つき取得）/ `feed.ts`（RSS・Atom解析）/ `runner.ts`（情報源CRUD・巡回・キーワード・募集終了更新）
- `src/lib/csv.ts` — CSV 解析・列の自動推測（取り込み画面 `CsvImportPanel`、API 仕様に非依存）
- `src/lib/daily.ts` — 日次処理・ダイジェスト、`src/instrumentation.ts` — スケジューラー（RADAR_SCHEDULER=1）
- `src/lib/ai.ts` — 外部AI。設定許可＋APIキー＋画面確認が揃わない限り送信しない
- `src/lib/samples.ts` — 架空サンプル（`is_sample`）
- `src/proxy.ts` — Basic 認証（任意）・同一オリジン検査
- `src/app/**` 画面と API、`tests/` Vitest、`scripts/e2e.mjs` Playwright E2E
- DB: `data/radar.db`（Git 管理外）。Node ≥22.13 の `node:sqlite`（実験的警告が出る）

## コマンド
`npm run dev` / `npm run build && npm start` / `npm test` / `npm run typecheck` / `npm run e2e` / `npm run e2e:phase2`（要 build）/ `npm run backup`

## 厳守ルール（事業要件）
- 確認できない項目は **null=不明**。架空の案件・数値を作らない。サンプルは必ず `is_sample` で明示。
- 報酬不明・作業時間不明は **未評価**。推定・仮定値を含む評価は「暫定」と表示。
- 応募・メール送信・契約・正式見積書の提出は**人間の承認必須**。`setStatus` は承認なしの「応募済み」「受注」を拒否。自動送信機能を作らない。
- 実績の捏造禁止（提案文は設定の実績が空なら【要入力】）。
- 規約違反のスクレイピング・アクセス制限回避は禁止。公式 API/RSS/許可された公開情報を優先。
- 有料 API・クラウドの契約/課金、外部送信、本番公開は事前にユーザーへ確認。認証情報は環境変数（`.env` は Git 管理外）。
- 情報源は規約確認チェック必須・https のみ。取得先を増やすときは SSRF ガード（fetcher.ts）を必ず通す。個別サイトは公式 API/RSS/許可された公開情報のみ（ログイン回避・アクセス制限回避は禁止）。
- 外部 AI・メール・LINE 等の外部送信/課金は、ユーザーの承認なしに有効化しない。
- ランク基準を変えるときは `scoring.ts`・`tests/scoring.test.ts`・ダッシュボードの説明文を同時に更新。
- UI テキスト・コメントは日本語。変更後は `npm test` と `npm run e2e` を実行。

## 開発状況
Phase 1 完了、Phase 2（汎用フィード巡回・日次処理・通知・AI ゲート）完了。CSV取り込み（手動DL→列割当）済み。個別サイト専用コネクタ（政府調達API等）・メール/LINE は未着手。政府調達: API仕様ページはメンテナンス中で未確認／調達ポータルの検索は画面操作型（自動取得しない）／落札実績オープンデータ(CSV)は公式提供だがDLは画面操作（手動DL→CSV取り込み）（README 参照）。
