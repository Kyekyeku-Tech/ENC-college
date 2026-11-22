import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const scopes = [
  "https://www.googleapis.com/auth/cloud-platform",
  "https://www.googleapis.com/auth/firebase",
  "https://www.googleapis.com/auth/userinfo.email",
];

// The CLI owns its credential cache. Keep credentials in memory and never copy
// its cache or serialize its account object into app responses or log output.
export async function getLocalFirebaseCredential(
  applicationDefault,
  projectId,
) {
  const credential = applicationDefault();
  if (
    process.env.FIRESTORE_EMULATOR_HOST &&
    process.env.FIREBASE_AUTH_EMULATOR_HOST
  )
    return { credential, source: "emulator" };

  try {
    await credential.getAccessToken();
    return { credential, source: "application-default" };
  } catch {
    if (process.env.GOOGLE_APPLICATION_CREDENTIALS)
      throw new Error(
        "The configured Firebase server credential is unavailable. Check GOOGLE_APPLICATION_CREDENTIALS and its project access.",
      );
  }

  let cli;
  try {
    cli = require("firebase-tools/lib/auth.js");
  } catch {
    throw new Error(
      "Local setup needs Firebase CLI credentials. Install project dependencies and run firebase login, then restart the development server.",
    );
  }
  const account = cli.getGlobalDefaultAccount();
  if (!account?.tokens?.refresh_token)
    throw new Error(
      "Sign in to the Firebase CLI with an account that manages this project, then restart the development server.",
    );

  const getToken = async () => {
    let token;
    try {
      token = await cli.getAccessToken(account.tokens.refresh_token, scopes);
    } catch {
      throw new Error(
        "Firebase CLI authorization has expired. Run firebase login --reauth, then restart the development server.",
      );
    }
    if (
      !token?.access_token ||
      token.access_token === account.tokens.refresh_token
    )
      throw new Error(
        "Firebase CLI authorization has expired. Run firebase login --reauth, then restart the development server.",
      );
    return {
      access_token: token.access_token,
      expires_in: Math.max(
        60,
        Math.floor(
          ((token.expires_at || Date.now() + 3600000) - Date.now()) / 1000,
        ),
      ),
    };
  };
  await getToken();

  // Retain the SDK's ADC credential type while supplying the CLI's in-memory
  // access token. Firestore also receives a refreshing GoogleAuth client.
  credential.getAccessToken = getToken;
  const { GoogleAuth, OAuth2Client } = require("google-auth-library");
  const client = new OAuth2Client();
  client.getAccessToken = async () => ({
    token: (await getToken()).access_token,
  });
  // grpc-js used by this Firestore SDK expects enumerable header properties.
  // A Web Headers instance would silently send no Authorization metadata.
  client.getRequestHeaders = async () => ({
    authorization: `Bearer ${(await getToken()).access_token}`,
  });
  const firestoreAuth = new GoogleAuth({ authClient: client, projectId });
  return { credential, firestoreAuth, source: "firebase-cli" };
}
