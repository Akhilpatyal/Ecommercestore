# Customer sign-in with Google

Create a Web application client in [Google Auth Platform](https://console.cloud.google.com/auth/clients). Configure the consent screen and test users for the openid, email and profile scopes. Register each exact redirect URI. For the default local preview use http://127.0.0.1:3102/api/auth/google/callback and for production use the exact HTTPS APP_ORIGIN followed by /api/auth/google/callback.

Apply migration 20261218000100_google_identity to the target database before enabling the feature. Use the target direct URL with npx prisma migrate deploy from a trusted machine. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in the server environment and APP_ORIGIN to the matching origin with no trailing slash. Restart locally or redeploy. Leave both Google settings absent to hide the feature.

New customers can continue with Google. Existing customers must sign in with their password, verify their email and select Connect Google with the same address. Staff use the regular sign-in and authenticator. The database keeps the Google subject identifier. Google access and refresh tokens are not stored.

Test cancellation, new registration, returning sign-in, existing-account linking, wrong-account rejection and guest cart merging in a test environment before release.