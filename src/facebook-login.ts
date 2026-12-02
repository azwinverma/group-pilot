type Auth = {
  status?: string;
  authResponse?: { userID?: string; expiresIn?: number };
};
type Profile = { id: string; name: string };
type ApiResponse = Partial<Profile> & {
  error?: { message?: string };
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

export function signInFacebook(
  sdk: SDK,
): Promise<{ profile: Profile; expiresAt: number }> {
  return new Promise((resolve, reject) => {
    sdk.login(
      (auth) => {
        if (auth.status !== "connected" || !auth.authResponse?.userID) {
          reject(
            Error(
              "Facebook sign-in was cancelled or authorization was declined.",
            ),
          );
          return;
        }
        sdk.api("/me", "get", { fields: "id,name" }, (result) => {
          try {
            const profile = verifyFacebookProfile(auth, result);
            const expires = auth.authResponse?.expiresIn;
            resolve({
              profile,
              expiresAt:
                Date.now() + (expires && expires > 0 ? expires : 3600) * 1000,
            });
          } catch (error) {
            reject(error);
          }
        });
      },
      { scope: "public_profile" },
    );
  });
}

export async function disconnectFacebook(sdk: SDK) {
  return new Promise<void>((resolve, reject) =>
    sdk.api("/me/permissions", "delete", {}, (response) => {
      if (response.success) resolve();
      else
        reject(
          Error(
            "Facebook could not revoke access. You can remove GroupPilot in Facebook’s Apps and Websites settings.",
          ),
        );
    }),
  );
}
