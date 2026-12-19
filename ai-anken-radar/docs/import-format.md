# JSON 取り込みフォーマット

配列、または `{ "jobs": [...] }`。1 案件 = 1 オブジェクト。**不明な項目は省略か null**（架空の値を入れない）。
英語キーと日本語キー（案件名・掲載サイト・契約報酬 など）のどちらも使えます。

| キー | 日本語キー | 内容 |
|---|---|---|
| title（必須） | 案件名 | 案件名 |
| client | 募集元 | 募集元 |
| source | 掲載サイト | クラウドワークス / ランサーズ / ココナラ / Indeed / 企業公式サイト / 政府調達ポータル / デジタル庁 / 自治体公募 / その他 |
| url | 案件URL | http(s) のみ。重複判定に使用 |
| category | カテゴリ | 13 カテゴリ（`src/lib/constants.ts`）。該当なしは「その他」 |
| start_date / deadline | 募集開始日 / 締切日 | YYYY-MM-DD（YYYY/MM/DD も可） |
| reward / reward_verified | 契約報酬 / 報酬確認済み | 円（"30万" "300,000円" も可）。**null なら未評価** |
| h_total | 総作業時間 | 時間。または h_sales / h_meeting / h_dev / h_test / h_fix / h_delivery の内訳（あれば合計を使用） |
| hours_verified | 作業時間確認済み | false（推定）が既定 |
| expenses / fee_rate / fee_amount | 想定経費 / 手数料率(0〜1) / 手数料 | 手数料不明時は設定の仮定率を使い「暫定」表示 |
| skills, difficulty(1-5), requirements, description | 必要スキル 等 | |
| continuation | 継続契約の可能性 | 高/中/低/不明 |
| fetched_at, source_checked | 情報取得日時 / 原文確認状況 | |

例: `docs/sample-import.json`（架空）。
