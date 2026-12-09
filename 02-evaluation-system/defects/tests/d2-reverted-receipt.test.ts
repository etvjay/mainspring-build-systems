import { expect, it } from "vitest";
import { load } from "./support";

/**
 * D2 — success reported over a reverted transaction.
 * The Arc write path must reject a mined receipt whose status is not "success".
 */
it("D2: a reverted receipt is an error, not a success", async () => {
  const { ArcClient } = (await load("backend/src/chain/arc.ts")) as {
    ArcClient: new (registry: `0x${string}`) => Record<string, unknown>;
  };
  const arc = new ArcClient("0x000000000000000000000000000000000000dEaD") as unknown as {
    pub: Record<string, unknown>;
    wallet: (key: string) => unknown;
    send: (key: string, call: Record<string, unknown>) => Promise<unknown>;
  };

  arc.pub.estimateContractGas = async () => 300_000n;
  arc.pub.waitForTransactionReceipt = async () => ({ status: "reverted", gasUsed: 210_000n });
  arc.wallet = () => ({
    account: { address: "0x000000000000000000000000000000000000bEEF" },
    client: { writeContract: async () => "0xabc" },
  });

  await expect(
    arc.send("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d", {
      address: "0x000000000000000000000000000000000000dEaD",
      abi: [],
      functionName: "openStage",
      args: [],
    }),
  ).rejects.toThrow(/reverted onchain/);
});
