import { describe, expect, it } from "vitest";
import { evaluate, effectiveDaily, totalHoursOf, resolveFee, type EvalJob, type Settings } from "../src/lib/scoring";

const S: Settings = {
  target_daily: 50000, hours_per_day: 8, assumed_fee_rate: 0.2,
  platform_fee_rates: { 自治体公募: 0 }, my_skills: ["TypeScript", "API"],
  apply_hours_correction: false, ai_enabled: false, schedule_time: "07:00", notify_channel: "none",
  my_name: "", my_profile: "", my_achievements: "",
};

const base: EvalJob = {
  title: "テスト案件", source: "企業公式サイト", category: "API連携", deadline: "2030-01-31",
  recruit_status: "募集中", reward: 400000, reward_verified: true,
  h_sales: null, h_meeting: null, h_dev: null, h_test: null, h_fix: null, h_delivery: null, h_total: 48,
  hours_verified: true, skills: ["API", "TypeScript"], difficulty: 2,
  requirements: "要件あり", description: "あ".repeat(200), expenses: 0, fee_rate: 0, fee_amount: null,
  source_checked: true, major_risk: false, skip_recommended: false, url: "https://example.com/x",
};
const today = "2029-12-01";

describe("実質日当の計算式", () => {
  it("(報酬−手数料−経費)÷総時間×1日時間", () => {
    // (400,000 − 40,000 − 20,000) ÷ 40 × 8 = 68,000
    expect(effectiveDaily(400000, 40000, 20000, 40, 8)).toBe(68000);
  });
  it("1日の作業時間を変えると日当が変わる", () => {
    expect(effectiveDaily(160000, 0, 0, 40, 6)).toBe(24000);
  });
  it("評価結果に反映される（手数料は率指定）", () => {
    const ev = evaluate({ ...base, fee_rate: 0.1, expenses: 20000, h_total: 40 }, S, { today });
    expect(ev.fee).toBe(40000);
    expect(ev.dailyRate).toBe(68000);
    expect(ev.net).toBe(340000);
  });
});

describe("総作業時間", () => {
  it("内訳があれば合計する（営業・打合せ・開発・テスト・修正・納品）", () => {
    expect(totalHoursOf({ ...base, h_sales: 2, h_meeting: 4, h_dev: 20, h_test: 6, h_fix: 4, h_delivery: 2, h_total: 999 })).toBe(38);
  });
  it("内訳が無ければ直接入力値、どちらも無ければ null", () => {
    expect(totalHoursOf(base)).toBe(48);
    expect(totalHoursOf({ ...base, h_total: null })).toBeNull();
  });
});

describe("ランク判定", () => {
  it("S: 85点以上・日当が目標以上・重大リスクなし", () => {
    const ev = evaluate(base, S, { today });
    expect(ev.total!).toBeGreaterThanOrEqual(85);
    expect(ev.dailyRate!).toBeGreaterThanOrEqual(50000);
    expect(ev.rank).toBe("S");
  });
  it("点数が高くても日当が目標未満なら S にならない（A）", () => {
    // 400,000 ÷ 60 × 8 = 53,333 → S。 400,000 ÷ 64 × 8 = 50,000 → S。 72h だと 44,444
    const ev = evaluate({ ...base, h_total: 72 }, S, { today });
    expect(ev.dailyRate).toBe(44444);
    expect(ev.rank).toBe("A");
  });
  it("A の日当下限は目標×0.65=32,500円", () => {
    // 260,000 ÷ 64 × 8 = 32,500
    const ok = evaluate({ ...base, reward: 260000, h_total: 64 }, S, { today });
    expect(ok.dailyRate).toBe(32500);
    expect(ok.rank).toBe("A");
    const ng = evaluate({ ...base, reward: 259000, h_total: 64 }, S, { today });
    expect(ng.dailyRate!).toBeLessThan(32500);
    expect(ng.rank).toBe("B");
  });
  it("B の日当下限は目標×0.35=17,500円。未満は C", () => {
    const b = evaluate({ ...base, reward: 140000, h_total: 64 }, S, { today });
    expect(b.dailyRate).toBe(17500);
    expect(b.rank).toBe("B");
    const c = evaluate({ ...base, reward: 120000, h_total: 64 }, S, { today });
    expect(c.rank).toBe("C");
  });
  it("重大リスク（コンペ）があれば S/A にならない", () => {
    const ev = evaluate({ ...base, description: "コンペ形式で採用案のみ報酬。" + "あ".repeat(200) }, S, { today });
    expect(ev.majorRisk).toBe(true);
    expect(["B", "C"]).toContain(ev.rank);
  });
  it("手動の重大リスク指定・見送り推奨も反映", () => {
    expect(evaluate({ ...base, major_risk: true }, S, { today }).rank).not.toBe("S");
    expect(evaluate({ ...base, skip_recommended: true }, S, { today }).rank).toBe("C");
  });
  it("目標日当を変更するとランク基準も連動する", () => {
    const ev = evaluate(base, { ...S, target_daily: 100000 }, { today }); // 日当 66,667 < 10万
    expect(ev.rank).not.toBe("S");
  });
});

describe("未評価の扱い（架空の数値を作らない）", () => {
  it("報酬が不明なら未評価", () => {
    const ev = evaluate({ ...base, reward: null }, S, { today });
    expect(ev.rank).toBe("未評価");
    expect(ev.total).toBeNull();
    expect(ev.dailyRate).toBeNull();
  });
  it("作業時間が不明でも未評価（推定値を勝手に入れない）", () => {
    const ev = evaluate({ ...base, h_total: null }, S, { today });
    expect(ev.rank).toBe("未評価");
    expect(ev.unevaluatedReason).toContain("作業時間");
  });
});

describe("推定値と確認済みの区別", () => {
  it("確認済みで手数料・経費も入力済みなら暫定ではない", () => {
    const ev = evaluate({ ...base, expenses: 0, fee_rate: 0 }, S, { today });
    expect(ev.provisional).toBe(false);
  });
  it("手数料不明は仮定率を使い『仮定値』と明示、暫定扱い", () => {
    const ev = evaluate({ ...base, source: "ランサーズ", fee_rate: null }, S, { today });
    expect(ev.fee).toBe(80000);
    expect(ev.provisional).toBe(true);
    expect(ev.assumptions.join()).toContain("仮定");
  });
  it("掲載サイト別の手数料設定が優先される", () => {
    const r = resolveFee({ fee_amount: null, fee_rate: null, source: "自治体公募" }, 100000, S);
    expect(r).toMatchObject({ fee: 0, assumed: false });
  });
  it("工数が未確認・報酬が未確認なら暫定", () => {
    expect(evaluate({ ...base, hours_verified: false }, S, { today }).provisional).toBe(true);
    expect(evaluate({ ...base, reward_verified: false }, S, { today }).provisional).toBe(true);
  });
  it("実績による工数補正は設定 ON のときだけ適用", () => {
    const off = evaluate(base, S, { today, hoursCorrection: 1.5 });
    expect(off.totalHours).toBe(48);
    const on = evaluate(base, { ...S, apply_hours_correction: true }, { today, hoursCorrection: 1.5 });
    expect(on.totalHours).toBe(72);
    expect(on.provisional).toBe(true);
  });
});

describe("100点満点の内訳", () => {
  it("採算性50・対応可能性25・明確さ15・リスク10 の範囲に収まる", () => {
    const ev = evaluate(base, S, { today });
    const b = ev.breakdown!;
    expect(b.profit).toBeLessThanOrEqual(50);
    expect(b.fit).toBeLessThanOrEqual(25);
    expect(b.clarity).toBeLessThanOrEqual(15);
    expect(b.risk).toBeLessThanOrEqual(10);
    expect(Math.round((b.profit + b.fit + b.clarity + b.risk) * 10) / 10).toBe(ev.total);
  });
  it("締切が近い・原文未確認はリスク点が下がる", () => {
    const calm = evaluate(base, S, { today }).breakdown!.risk;
    const risky = evaluate({ ...base, deadline: "2029-12-02", source_checked: false }, S, { today }).breakdown!.risk;
    expect(risky).toBeLessThan(calm);
  });
});
