export type CompanionReply = {
  type: "GROUPPILOT_CAPABILITIES";
  version: 1;
  browser: "Chrome";
  facebook: "manual";
  extensionVersion?: string;
};
type Runtime = {
  lastError?: { message?: string };
  sendMessage: (
    extensionId: string,
    message: unknown,
    callback: (reply: unknown) => void,
  ) => void;
};
export function connectCompanion(extensionId: string): Promise<CompanionReply> {
  if (!/^[a-p]{32}$/.test(extensionId))
    return Promise.reject(
      Error("Enter the 32-letter extension ID from chrome://extensions."),
    );
  const runtime = (
    globalThis as typeof globalThis & { chrome?: { runtime?: Runtime } }
  ).chrome?.runtime;
  if (!runtime?.sendMessage)
    return Promise.reject(
      Error("Chrome did not expose extension messaging to this page."),
    );
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () =>
        reject(
          Error(
            "The companion did not respond. Check its installation and approved origin.",
          ),
        ),
      3500,
    );
    try {
      runtime.sendMessage(
        extensionId,
        { type: "GROUPPILOT_CAPABILITIES", version: 1 },
        (raw) => {
          clearTimeout(timeout);
          if (runtime.lastError) {
            reject(
              Error(
                "Companion unavailable. Check the extension ID and approved deployment origin.",
              ),
            );
            return;
          }
          const reply = raw as Partial<CompanionReply> | null;
          if (
            reply?.type === "GROUPPILOT_CAPABILITIES" &&
            reply.version === 1 &&
            reply.browser === "Chrome" &&
            reply.facebook === "manual"
          )
            resolve(reply as CompanionReply);
          else
            reject(
              Error("The companion returned an invalid capability response."),
            );
        },
      );
    } catch (error) {
      clearTimeout(timeout);
      reject(error);
    }
  });
}
