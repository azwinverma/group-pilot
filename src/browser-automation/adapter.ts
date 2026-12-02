import {
  sandboxUrl,
  type CommunityKey,
  type State,
  type Classification,
} from "./model";
export class ExecutionError extends Error {
  constructor(
    readonly classification: Classification,
    message: string,
  ) {
    super(message);
  }
}
export interface Driver {
  goto(url: string): Promise<void>;
  has(selector: string): Promise<boolean>;
  wait(selector: string): Promise<void>;
  fill(selector: string, text: string): Promise<void>;
  attach(
    selector: string,
    files: { name: string; type: string; blob: Blob }[],
  ): Promise<void>;
  click(selector: string): Promise<void>;
  attribute(selector: string, name: string): Promise<string | null>;
}
export const receiptSelector = '[data-testid="receipt"]';
export async function authorizeSandbox(driver: Driver, ready: string) {
  await driver.wait('[name="identity"], ' + ready);
  if (await driver.has('[name="identity"]')) {
    await driver.fill('[name="identity"]', "GroupPilot Test Operator");
    await driver.click('form button[type="submit"]');
  }
  await driver.wait(ready);
}
interface Payload {
  id: string;
  community: CommunityKey;
  text: string;
  files?: { name: string; type: string; blob: Blob }[];
}
export async function executeSandbox(
  driver: Driver,
  origin: string,
  payload: Payload,
  step: (state: State, detail: string) => Promise<void>,
) {
  await step("CONNECTING_BROWSER", "Opening the controlled browser sandbox.");
  await driver.goto(sandboxUrl(origin));
  await step(
    "CHECKING_AUTHORIZATION",
    "Checking the fictional sandbox session.",
  );
  await authorizeSandbox(driver, '[data-testid="communities"]');
  await driver.wait('[data-testid="communities"]');
  await driver.click('a[data-community="' + payload.community + '"]');
  await driver.wait('[data-testid="composer"]');
  await step("PREPARING_CONTENT", "Opening the selected community composer.");
  await driver.fill('[name="description"]', payload.text);
  await driver.fill('[name="request"]', payload.id);
  if (payload.files?.length)
    await driver.attach('[name="image"]', payload.files);
  const mounted = await driver.attribute(
    '[data-testid="composer"]',
    "data-testid",
  );
  if (mounted !== "composer")
    throw new ExecutionError(
      "VERIFICATION",
      "Sandbox composer could not be verified.",
    );
  await step("PROCESSING", "Submitting the post to the sandbox.");
  await driver.click('[data-testid="composer"] button[type="submit"]');
  await step(
    "SUBMITTED",
    "Submission action completed. Verifying the stored result.",
  );
  await driver.wait(receiptSelector);
  const receipt = await driver.attribute(receiptSelector, "data-receipt");
  const outcome = await driver.attribute(receiptSelector, "data-outcome");
  if (
    receipt !== payload.id ||
    !["PUBLISHED", "AWAITING_APPROVAL", "FAILED"].includes(outcome ?? "")
  ) {
    throw new ExecutionError(
      "VERIFICATION",
      "The sandbox did not return a matching receipt.",
    );
  }
  return {
    receipt,
    outcome: outcome as "PUBLISHED" | "AWAITING_APPROVAL" | "FAILED",
  };
}
