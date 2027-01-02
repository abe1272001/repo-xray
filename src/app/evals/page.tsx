import rawReport from "@/lib/evals/latest-report.json";
import { EvalReportSchema } from "@/lib/evals/types";
import { EvalsView } from "@/components/evals/EvalsView";

const report = EvalReportSchema.parse(rawReport);

export default function EvalsPage() {
  return <EvalsView report={report} />;
}
