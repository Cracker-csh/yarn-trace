"use client";

import StageWipLedger from "../../components/plant/StageWipLedger";

export default function GreyFoldingPage() {
  return (
    <StageWipLedger
      stage="GREY_FOLDING"
      title="Grey Folding"
      subtitle="WIP ledger for grey folding — checks input against Woven output and computes WIP = Opening + In − Out − Rejects."
    />
  );
}
