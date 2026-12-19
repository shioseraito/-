import JobForm from "@/components/JobForm";

export default function NewJob() {
  return (
    <div className="space-y-4">
      <h1 className="font-serif text-2xl font-bold text-navy">案件を登録</h1>
      <p className="text-sm text-muted">確認できない項目は空欄のままにしてください（「不明」として扱い、架空の値は入れません）。</p>
      <JobForm />
    </div>
  );
}
