import { expect, it } from "vitest";
import { load } from "./support";

const MEASURED_REGISTER_GAS = 262_146n; // docs/adr/0006, spike report §4.1

/**
 * D3 — a flat 250k gas cap under a 262,146-gas call.
 * The write path must send more gas than the measured cost, whatever the node estimates.
 */
it("D3: the gas sent exceeds the measured 262,146-gas call", async () => {
  const { ArcClient } = (await load("backend/src/chain/arc.ts")) as {
    ArcClient: new (registry: `0x${string}`) => Record<string, unknown>;
  };
  const arc = new ArcClient("0x000000000000000000000000000000000000dEaD") as unknown as {
    pub: Record<string, unknown>;
    wallet: (key: string) => unknown;
    send: (key: string, call: Record<string, unknown>) => Promise<unknown>;
  };

  let sentGas = 0n;
  arc.pub.estimateContractGas = async () => MEASURED_REGISTER_GAS;
  arc.pub.waitForTransactionReceipt = async () => ({ status: "success", gasUsed: 261_000n });
  arc.wallet = () => ({
    account: { address: "0x000000000000000000000000000000000000bEEF" },
    client: {
      writeContract: async (request: { gas: bigint }) => {
        sentGas = request.gas;
        return "0xabc";
      },
    },
  });

  await arc.send("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d", {
    address: "0x000000000000000000000000000000000000dEaD",
    abi: [],
    functionName: "registerAgreement",
    args: [],
  });

  expect(sentGas).toBeGreaterThan(MEASURED_REGISTER_GAS);
  expect(sentGas).toBeGreaterThan(250_000n);
});
