import { NextResponse } from "next/server";

/**
 * Google OAuth 2.0 configuration status & auth URL builder for connecting a user's Gemini account.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI || `${url.origin}/api/gemini/oauth`;

  if (code && clientId && clientSecret) {
    try {
      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: "authorization_code",
        }),
      });
      const tokenData = (await tokenRes.json()) as {
        access_token?: string;
        error?: string;
      };
      if (!tokenRes.ok || !tokenData.access_token) {
        return NextResponse.redirect(
          `${url.origin}/?gemini_oauth_error=${encodeURIComponent(tokenData.error || "token_exchange_failed")}`
        );
      }

      // Fetch Google account email for header badge display
      let email = "";
      try {
        const userRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        if (userRes.ok) {
          const userInfo = (await userRes.json()) as { email?: string };
          email = userInfo.email || "";
        }
      } catch {
        // non-fatal
      }

      const hash =
        `gemini_access_token=${encodeURIComponent(tokenData.access_token)}` +
        (email ? `&gemini_email=${encodeURIComponent(email)}` : "");
      return NextResponse.redirect(`${url.origin}/#${hash}`);
    } catch {
      return NextResponse.redirect(`${url.origin}/?gemini_oauth_error=network_error`);
    }
  }

  if (!clientId) {
    return NextResponse.json({
      configured: false,
      redirectUri,
      message:
        "Add GOOGLE_CLIENT_ID in .env.local (or paste a Google OAuth Client ID right in the Connect modal) to sign in with Google directly.",
    });
  }

  const scope = encodeURIComponent(
    "openid email https://www.googleapis.com/auth/generative-language.retriever"
  );
  const authUrl =
    `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(clientId)}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&response_type=code&access_type=offline&prompt=consent&scope=${scope}`;

  return NextResponse.json({ configured: true, authUrl, redirectUri });
}
