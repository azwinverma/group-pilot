type Auth = {
  status?: string;
  authResponse?: { userID?: string; expiresIn?: number };
};
type Profile = { id: string; name: string };
type ApiResponse = Partial<Profile> & {
  error?: { message?: string; code?: number };
  success?: boolean;
};
type SDK = {
  init(config: {
    appId: string;
    version: string;
    cookie: boolean;
    xfbml: boolean;
  }): void;
  login(callback: (result: Auth) => void, options: { scope: string }): void;
  api(
    path: string,
    method: "get" | "delete",
    params: Record<string, string>,
    callback: (result: ApiResponse) => void,
  ): void;
};
const browser = () => window as Window & { FB?: SDK };
const env = (
  import.meta as ImportMeta & { env?: Record<string, string | undefined> }
).env;
const appId = env?.VITE_FACEBOOK_APP_ID?.trim() ?? "";
const graphVersion = env?.VITE_FACEBOOK_GRAPH_VERSION?.trim() || "v26.0";
export const facebookConfigured =
  /^\d{5,30}$/.test(appId) && /^v\d+\.\d+$/.test(graphVersion);
let loading: Promise<SDK> | undefined;

export function loadFacebook(): Promise<SDK> {
  if (!facebookConfigured)
    return Promise.reject(Error("Facebook Login has not been configured."));
  if (location.protocol !== "https:")
    return Promise.reject(
      Error("Open the HTTPS deployment to use Facebook Login."),
    );
  if (loading) return loading;
  loading = new Promise<SDK>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      reject(
        Error(
          "The Facebook SDK could not load. Check network access and browser privacy settings.",
        ),
      );
    };
    const timer = setTimeout(fail, 10000);
    script.async = true;
    script.crossOrigin = "anonymous";
    script.src = "https://connect.facebook.net/en_US/sdk.js";
    script.onerror = fail;
    script.onload = () => {
      const sdk = browser().FB;
      if (!sdk) {
        fail();
        return;
      }
      clearTimeout(timer);
      try {
        sdk.init({ appId, version: graphVersion, cookie: false, xfbml: false });
        resolve(sdk);
      } catch (error) {
        script.remove();
        reject(error);
      }
    };
    document.head.append(script);
  }).catch((error) => {
    loading = undefined;
    throw error;
  });
  return loading;
}

export function verifyFacebookProfile(
  auth: Auth,
  profile: ApiResponse,
): Profile {
  if (auth.status !== "connected" || !auth.authResponse?.userID)
    throw Error(
      "Facebook sign-in was cancelled or authorization was declined.",
    );
  if (
    profile.error ||
    profile.id !== auth.authResponse.userID ||
    typeof profile.name !== "string" ||
    !profile.name.trim()
  )
    throw Error("Facebook did not return a verified account profile.");
  return { id: profile.id, name: profile.name.trim() };
}

function callbackOperation<T>(options: {
  timeout: number;
  message: string;
  signal?: AbortSignal;
  start: (finish: (result: T) => void) => void;
}): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () =>
      fail(new DOMException("Facebook sign-in cancelled.", "AbortError"));
    const cleanup = () => {
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", abort);
    };
    const fail = (error: unknown) => {
      cleanup();
      reject(error);
    };
    const timer = setTimeout(
      () => fail(Error(options.message)),
      options.timeout,
    );
    if (options.signal?.aborted) {
      abort();
      return;
    }
    options.signal?.addEventListener("abort", abort, { once: true });
    try {
      options.start((result) => {
        cleanup();
        resolve(result);
      });
    } catch (error) {
      fail(error);
    }
  });
}

export async function signInFacebook(
  sdk: SDK,
  options: {
    signal?: AbortSignal;
    onVerify?: () => void;
    loginTimeout?: number;
    profileTimeout?: number;
  } = {},
): Promise<{ profile: Profile; expiresAt: number }> {
  const auth = await callbackOperation<Auth>({
    timeout: options.loginTimeout ?? 60000,
    message:
      "Facebook did not respond. Allow pop-ups for this site, close the old login window, and try again. If Facebook shows an app access error, check the Meta app’s allowed domain and access settings.",
    signal: options.signal,
    start: (finish) => sdk.login(finish, { scope: "public_profile" }),
  });
  if (auth?.status !== "connected" || !auth.authResponse?.userID)
    throw Error(
      "Facebook sign-in was cancelled or authorization was declined.",
    );
  options.onVerify?.();
  const result = await callbackOperation<ApiResponse>({
    timeout: options.profileTimeout ?? 12000,
    message:
      "Facebook sign-in returned, but the profile request timed out. Check browser privacy settings or a content blocker and try again.",
    signal: options.signal,
    start: (finish) => sdk.api("/me", "get", { fields: "id,name" }, finish),
  });
  if (result?.error?.code === 190)
    throw Error("The Facebook session expired. Sign in again.");
  if (result?.error?.code === 10 || result?.error?.code === 200)
    throw Error(
      "Facebook denied access to the public profile. Check the Meta app’s access settings and try again.",
    );
  const profile = verifyFacebookProfile(auth, result ?? {});
  const expires = auth.authResponse.expiresIn;
  return {
    profile,
    expiresAt: Date.now() + (expires && expires > 0 ? expires : 3600) * 1000,
  };
}

export async function disconnectFacebook(sdk: SDK) {
  const response = await callbackOperation<ApiResponse>({
    timeout: 12000,
    message:
      "Facebook did not confirm the disconnect. Try again or remove GroupPilot in Facebook’s Apps and Websites settings.",
    start: (finish) => sdk.api("/me/permissions", "delete", {}, finish),
  });
  if (!response?.success)
    throw Error(
      "Facebook could not revoke access. You can remove GroupPilot in Facebook’s Apps and Websites settings.",
    );
}
