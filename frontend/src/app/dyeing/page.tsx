"use client";

import StageWipLedger from "../../components/plant/StageWipLedger";

export default function DyeingPage() {
  return (
    <StageWipLedger
      stage="DYEING"
      title="Dyeing — Fabric / Yarn"
      subtitle="Separately tracks Fabric Dyeing and Yarn Dyeing routes with Lot/Shade WIP and rejection accounting."
      hasDyeingRoute
    />
  );
}
