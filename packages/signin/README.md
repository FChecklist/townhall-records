# signin (TR-2, version 0.1.2)

One e-mail-ID sign-in that the five products (voter list, attendance, meeting, election, records) can share. First slice: a dependency-free package, not wired into the live app. Design, open decision and what is not built: `docs/SIGNIN.md`.

```ts
import { MemoryStore, bootstrapOrganizer, requestCode, signIn, verifySession, liveChecksFrom, publishKeySet, generateSigningKey } from "./src/index";

const store = new MemoryStore();                 // or the caller's own SigninStore (atomic steps, see src/types.ts)
const key = await generateSigningKey("k1");      // in real use the private key comes from a secret store, never the repo
await bootstrapOrganizer({ store, society: "green-park", person: "ann@example.org" });

await requestCode({ store, mail, email, address, now: Date.now() });      // mail = the caller's MailSender
const r = await signIn({ store, signer: { kid: key.kid, privateJwk: key.privateJwk }, issuer: "signin.example.org",
  audience: "meeting", society: "green-park", email, code, address, now: Date.now() });

// in a product: only the public key set is needed, plus the two live checks
const v = await verifySession({ token: r.token, keys: publishKeySet([key]), issuer: "signin.example.org",
  audience: "meeting", society: "green-park", now: Date.now(), ...liveChecksFrom(store) });
```

Plain facts: ES256 tokens through WebCrypto, algorithm pinned; codes hashed with salt (scrypt); attempts counted before the check; the role check and the revocation check are live and required; no cookie anywhere; the package sends no mail.
