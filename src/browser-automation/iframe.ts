import { ExecutionError, type Driver } from "./adapter";

export function controlledBrowser(
  origin: string,
  signal: AbortSignal,
): { driver: Driver; close: () => void } {
  const frame = document.createElement("iframe");
  frame.title = "Controlled GroupPilot test browser";
  frame.hidden = true;
  frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms");
  document.body.append(frame);
  const check = () => {
    if (signal.aborted) throw signal.reason;
  };
  const element = (selector: string) => {
    check();
    try {
      const url = new URL(frame.contentWindow!.location.href);
      if (url.origin !== origin || url.pathname !== "/sandbox.html")
        return null;
      return (
        frame.contentDocument?.querySelector<HTMLElement>(selector) ?? null
      );
    } catch {
      return null;
    }
  };
  const wait = async (selector: string) => {
    const expires = Date.now() + 8000;
    while (Date.now() < expires) {
      check();
      const item = element(selector);
      if (item) return item;
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    throw new ExecutionError(
      "BROWSER",
      "The sandbox page did not reach the expected state.",
    );
  };
  const close = () => frame.remove();
  return {
    close,
    driver: {
      async goto(url) {
        check();
        const parsed = new URL(url);
        if (parsed.origin !== origin || parsed.pathname !== "/sandbox.html")
          throw new ExecutionError(
            "AUTHORIZATION",
            "Navigation outside the controlled sandbox is blocked.",
          );
        frame.src = parsed.href;
      },
      async has(selector) {
        return !!element(selector);
      },
      async wait(selector) {
        await wait(selector);
      },
      async fill(selector, text) {
        const field = (await wait(selector)) as
          HTMLInputElement | HTMLTextAreaElement;
        field.value = text;
        field.dispatchEvent(new Event("input", { bubbles: true }));
      },
      async attach(selector, files) {
        const input = (await wait(selector)) as HTMLInputElement;
        const transfer = new DataTransfer();
        for (const file of files)
          transfer.items.add(
            new File([file.blob], file.name, { type: file.type }),
          );
        input.files = transfer.files;
        input.dispatchEvent(new Event("change", { bubbles: true }));
        if (
          input.files?.length !== files.length ||
          files.some(
            (file, index) => input.files?.[index]?.size !== file.blob.size,
          )
        )
          throw new ExecutionError(
            "VERIFICATION",
            "The sandbox did not receive the selected file.",
          );
      },
      async click(selector) {
        const item = await wait(selector);
        if (item.ownerDocument === frame.contentDocument) item.click();
      },
      async attribute(selector, name) {
        return (await wait(selector)).getAttribute(name);
      },
    },
  };
}
