# Security

Waytern is a sponsorship marketplace on **Stellar Mainnet**. This document is the pre-mainnet security checklist: what each control is, where it lives in the code, and what is still open. The software has not had an independent audit. Use small amounts.

## Scope and threat model

- **In scope:** the Next.js app and API routes in this repository, the escrow flow built on Trustless Work, the Reflector price reads, and the deployment configuration in `next.config.ts` and `middleware.ts`.
- **Out of scope:** Trustless Work contracts, Reflector contracts, Circle USDC, the Stellar network and wallet extensions. Report those to their owners.
- **Main risks we design against:** the server moving funds it should not touch, someone acting as a wallet they do not own, a wrong asset or network being accepted, a stale or manipulated price, malicious uploads, and bursts of abusive requests.

## Checklist

| Area | Control | Where |
| --- | --- | --- |
| Non-custodial escrow | The server only asks Trustless Work for an **unsigned** transaction. Sponsor, creator and resolver each sign in their own wallet. The server never holds a secret key and never signs for a user. | `lib/trustless/`, `components/escrow-client.ts` |
| Receipts, not claims | A spot shows **Disbursed** only after the server has read the transaction on Stellar and checked the recipient and the amount. | `lib/domain/escrow-flow.ts` |
| Mainnet USDC | One map defines the network. Mainnet uses the **Circle USDC** issuer `GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN` and its Stellar Asset Contract `CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75`. Escrows are built with that asset and contract, and a test fails if issuers or hosts are hardcoded anywhere else. | `lib/config.ts`, `tests/unit.test.ts` |
| Trustline checks | Before a release or a refund, the destination account must exist and hold a trustline for the configured USDC issuer. Otherwise the step is refused with a clear error instead of failing on chain. | `lib/domain/escrow-flow.ts` |
| Oracle safety | Reflector prices are read by Soroban simulation, so nothing is signed. The app averages the latest samples into a **1 hour TWAP** and flags a price as **stale** when it is older than 15 minutes or moved more than 2% from that average. Each local currency is optional and never blocks a campaign. | `lib/stellar/reflector-math.ts`, `lib/stellar/reflector.ts` |
| FX auditing | Every conversion saved with a campaign stores the currency, the rate and the time, so a budget can be checked afterwards. The database only ever stores USDC. | `lib/domain/fx-snapshots.ts` |
| Wallet ownership | Sign in with Stellar uses a **server-side challenge**: a random nonce, a ten minute expiry, an HMAC token signed with `OWNERSHIP_CHALLENGE_SECRET`, and an SEP-53 message signature checked against the address. Each nonce is stored and can be used once. Sessions are signed the same way, last 7 days, and travel in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie. | `lib/domain/ownership.ts`, `lib/domain/session.ts` |
| Secret hygiene | On Mainnet the app refuses to start a challenge or a session unless `OWNERSHIP_CHALLENGE_SECRET` has at least 32 characters. There is no fallback to a database URL or a fixed value on Mainnet. | `lib/domain/ownership.ts`, `tests/mainnet-security.test.ts` |
| Rate limiting | Every write to `/api/*` is counted per client IP and route group: 20 per minute for sign in, 10 for admin, 60 for everything else. Reads are not limited. The counter lives in memory per server instance, so it slows bursts and scripts but is not a global quota. A shared store is the next step for strict quotas. | `middleware.ts`, `lib/rate-limit.ts`, `tests/rate-limit.test.ts` |
| Security headers | `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and in production `Strict-Transport-Security`. The CSP sets `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'` and allows embeds only from YouTube (no-cookie), Vimeo and Loom. `X-Powered-By` is off. | `next.config.ts`, `tests/mainnet-security.test.ts` |
| Upload safety | **SVG is rejected** for every image field, as a data URL or a link ending in `.svg`. Media and document links ending in `.svg`, `.html`, `.xml` or `.js` are rejected too, because those can carry scripts. Images must be PNG, JPEG, WebP or GIF under 500 KB, PDFs under 600 KB, and everything is validated on the server and again before it renders. | `lib/image-url.ts`, `lib/campaign-media.ts` |
| Fee transparency | Two fees come out of each release, both visible on chain: a **1% Waytern platform fee** and a **0.3% Trustless Work protocol fee**. Releasing 100 USDC pays 98.70 USDC to the creator, 1.00 USDC to Waytern and 0.30 USDC to Trustless Work. | README, `/proof` |
| Admin surface | `/admin/disputes` stays closed unless `ADMIN_DISPUTES_SECRET` is set, and its API has the strictest rate limit. | `lib/admin/disputes-auth.ts` |
| Dispute handling | A sponsor can open a dispute while funds are in escrow. Only the configured `disputeResolver` wallet can refund 100% to the sponsor or release 100% to the creator, and that resolution is a signed on chain transaction. | `lib/domain/escrow-flow.ts` |

### Known limits

- **CSP and inline code.** `script-src` and `style-src` keep `'unsafe-inline'` because Next.js writes inline bootstrap code and there is no per-request nonce yet. Everything else in the policy is locked down. Nonces are planned.
- **Rate limiting is per instance.** See above.
- **No independent audit yet.** Contracts come from Trustless Work, and Waytern adds no contract of its own.

## Verify it yourself

The README lists real Mainnet transactions (a full release with its fee split and an on chain dispute refund) and the USDC and Reflector contracts, each linked to Stellar Expert. The live app shows the same list at `/proof`.

## Responsible disclosure

Please report a vulnerability privately and give us time to fix it before you share it.

1. Open a private report with **GitHub Security Advisories** on this repository (Security tab, "Report a vulnerability"). If that is not available to you, open an issue that says only that you have a security report, without details, and a maintainer will contact you.
2. Include the steps to reproduce, the affected route or file, and the impact you see.
3. Do not test with other people's funds, do not access data that is not yours, and do not run denial of service tests against the live app.

We will acknowledge a report within 3 business days, keep you updated while we fix it, and credit you if you want. Good faith research that follows these rules will not be treated as an attack.
