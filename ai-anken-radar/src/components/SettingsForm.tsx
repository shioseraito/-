"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { SOURCES } from "@/lib/constants";
import { Field } from "./ui";
import { api } from "./api-client";

export interface SettingsView {
  target_daily: number; hours_per_day: number; assumed_fee_rate: number; platform_fee_rates: Record<string, number>;
  my_skills: string[]; apply_hours_correction: boolean; ai_enabled: boolean; schedule_time: string; notify_channel: string;
  my_name: string; my_profile: string; my_achievements: string;
}

export default function SettingsForm({ initial }: { initial: SettingsView }) {
  const router = useRouter();
  const [v, setV] = useState({
    ...initial,
    my_skills: initial.my_skills.join(", "),
    assumed_fee_rate: String(Math.round(initial.assumed_fee_rate * 1000) / 10),
    rates: Object.fromEntries(SOURCES.map((s) => [s, initial.platform_fee_rates[s] == null ? "" : String(Math.round(initial.platform_fee_rates[s] * 1000) / 10)])),
  });
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState(true);
  const set = (k: string, val: unknown) => setV((p) => ({ ...p, [k]: val }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const rates: Record<string, number> = {};
    for (const [k, val] of Object.entries(v.rates)) if (val !== "") rates[k] = Number(val) / 100;
    const body = {
      target_daily: v.target_daily, hours_per_day: v.hours_per_day, assumed_fee_rate: Number(v.assumed_fee_rate) / 100,
      platform_fee_rates: rates, my_skills: v.my_skills, apply_hours_correction: v.apply_hours_correction, ai_enabled: v.ai_enabled,
      schedule_time: v.schedule_time, notify_channel: v.notify_channel, my_name: v.my_name, my_profile: v.my_profile, my_achievements: v.my_achievements,
    };
    const r = await api("/api/settings", "PUT", body);
    setOk(r.ok);
    setMsg(r.ok ? "保存しました（ランク・日当は即時に再計算されます）" : r.data.error ?? "保存に失敗しました");
    if (r.ok) router.refresh();
  }

  return (
    <form onSubmit={save} className="space-y-5">
      <section className="card grid gap-4 p-4 md:grid-cols-3 md:p-5">
        <h2 className="font-serif text-lg font-bold text-navy md:col-span-3">目標・計算条件</h2>
        <Field label="目標日当（円）" hint="S ランク基準。A は65%、B は35%に連動">
          <input className="input" type="number" min={1000} value={v.target_daily} onChange={(e) => set("target_daily", Number(e.target.value))} />
        </Field>
        <Field label="1日の作業時間(h)"><input className="input" type="number" step="0.5" min={1} max={24} value={v.hours_per_day} onChange={(e) => set("hours_per_day", Number(e.target.value))} /></Field>
        <Field label="手数料が不明なときの仮定率（%）" hint="仮定値として「暫定」表示になります">
          <input className="input" type="number" step="0.1" min={0} max={100} value={v.assumed_fee_rate} onChange={(e) => set("assumed_fee_rate", e.target.value)} />
        </Field>
      </section>

      <section className="card p-4 md:p-5">
        <h2 className="font-serif text-lg font-bold text-navy">掲載サイト別の手数料率（%）</h2>
        <p className="mb-3 text-xs text-muted">各サイトの現行の手数料は公式ページで確認して入力してください。空欄は「不明」（仮定率を使用）。企業直接契約・官公庁は 0% が初期値です。</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {SOURCES.map((s) => (
            <Field key={s} label={s}>
              <input className="input" type="number" step="0.1" min={0} max={100} value={v.rates[s]} onChange={(e) => set("rates", { ...v.rates, [s]: e.target.value })} />
            </Field>
          ))}
        </div>
      </section>

      <section className="card space-y-4 p-4 md:p-5">
        <h2 className="font-serif text-lg font-bold text-navy">自社情報（提案文・見積書の下書きに使用）</h2>
        <Field label="屋号・氏名"><input className="input" value={v.my_name} onChange={(e) => set("my_name", e.target.value)} /></Field>
        <Field label="得意スキル（カンマ区切り・対応可能性の採点に使用）"><input className="input" value={v.my_skills} onChange={(e) => set("my_skills", e.target.value)} /></Field>
        <Field label="自己紹介"><textarea className="input min-h-20" value={v.my_profile} onChange={(e) => set("my_profile", e.target.value)} /></Field>
        <Field label="実績（事実のみ）" hint="未入力の場合、提案文には実績を書きません。実績の捏造は行いません。">
          <textarea className="input min-h-24" value={v.my_achievements} onChange={(e) => set("my_achievements", e.target.value)} />
        </Field>
      </section>

      <section className="card grid gap-4 p-4 md:grid-cols-3 md:p-5">
        <h2 className="font-serif text-lg font-bold text-navy md:col-span-3">自動実行・通知・AI</h2>
        <Field label="毎日の自動実行時刻（日本時間）" hint="サーバー起動中に RADAR_SCHEDULER=1 で有効（README参照）">
          <input className="input" type="time" value={v.schedule_time} onChange={(e) => set("schedule_time", e.target.value)} />
        </Field>
        <Field label="通知方法（予定）">
          <select className="input" value={v.notify_channel} onChange={(e) => set("notify_channel", e.target.value)}>
            <option value="none">なし</option><option value="file">ファイル＋画面通知</option><option value="email" disabled>メール（未実装）</option><option value="line" disabled>LINE（未実装）</option>
          </select>
        </Field>
        <label className="flex items-end gap-2 pb-2 text-sm">
          <input type="checkbox" checked={v.apply_hours_correction} onChange={(e) => set("apply_hours_correction", e.target.checked)} />
          実績に基づく工数補正を評価に使う（実績3件以上で有効）
        </label>
        <label className="flex items-end gap-2 pb-2 text-sm md:col-span-3">
          <input type="checkbox" checked={v.ai_enabled} onChange={(e) => set("ai_enabled", e.target.checked)} />
          外部 AI API（Anthropic）の利用を許可する（案件情報を外部へ送信・従量課金。実行は案件ごとに確認ダイアログあり。APIキーは環境変数）
        </label>
      </section>

      <div className="flex items-center gap-3">
        <button className="btn btn-gold" type="submit">設定を保存</button>
        {msg && <span role="status" className={`text-sm ${ok ? "text-ok" : "text-danger"}`}>{msg}</span>}
      </div>
    </form>
  );
}
