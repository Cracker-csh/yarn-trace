"use client";

import StageWipLedger from "../../components/plant/StageWipLedger";

export default function CspPage() {
  return (
    <StageWipLedger
      stage="CSP"
      title="CSP — Cut · Stitch · Pack"
      subtitle="Cut → Stitch → Pack WIP ledger; Pack output feeds Dispatch readiness."
      hasSubSteps
    />
  );
}
