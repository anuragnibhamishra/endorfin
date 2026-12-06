import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library';

export interface GoogleIdentity {
  subject: string;
  email: string;
  displayName?: string;
}

export interface GoogleOAuthProvider {
  createAuthorization(state: string, nonce: string): Promise<{ url: string; codeVerifier: string }>;
  authenticate(code: string, codeVerifier: string, nonce: string): Promise<GoogleIdentity>;
}

interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export function createGoogleOAuthProvider(config: GoogleOAuthConfig): GoogleOAuthProvider {
  const client = new OAuth2Client(config.clientId, config.clientSecret, config.redirectUri);

  return {
    async createAuthorization(state, nonce) {
      const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync();
      const url = client.generateAuthUrl({
        access_type: 'online',
        code_challenge: codeChallenge,
        code_challenge_method: CodeChallengeMethod.S256,
        nonce,
        prompt: 'select_account',
        redirect_uri: config.redirectUri,
        response_type: 'code',
        scope: ['openid', 'email', 'profile'],
        state,
      });
      return { url, codeVerifier };
    },
    async authenticate(code, codeVerifier, nonce) {
      const { tokens } = await client.getToken({ code, codeVerifier });
      if (!tokens.id_token) throw new Error('Google did not return an ID token.');

      const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: config.clientId });
      const payload = ticket.getPayload();
      if (!payload?.sub || !payload.email || payload.email_verified !== true || payload.nonce !== nonce) {
        throw new Error('Google returned an invalid or unverified identity.');
      }

      return {
        subject: payload.sub,
        email: payload.email,
        ...(payload.name ? { displayName: payload.name } : {}),
      };
    },
  };
}
