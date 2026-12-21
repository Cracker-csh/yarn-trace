"use client";

import StageWipLedger from "../../components/plant/StageWipLedger";

export default function ShearingPage() {
  return (
    <StageWipLedger
      stage="SHEARING"
      title="Shearing (Velour)"
      subtitle="Velour shearing WIP ledger — automatically restricted to Velour (+Shear) routed orders."
    />
  );
}
