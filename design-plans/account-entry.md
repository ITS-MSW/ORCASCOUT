# Account entry

## Problem

The signed-out shell opens Clerk in a modal. The workspace has a sign-in route, but guests bypass its router and there is no matching signup or OAuth callback route.

## Experience

Use the [Devl sign-in card](https://devl.dev/blocks/sign-in-card) for both entry pages. Preserve its measured-height transitions, keyboard method switch, field feedback, password reveal and animated inbox state. Use the installed Coss controls and OrcaScout mark. Password sign-in accepts email or username. Email-code sign-in and password recovery use an email address. Signup collects email and password and verifies the address with a code. A resend becomes available after the card’s cooldown.

## Integration

Use Clerk for password authentication, email delivery, verification, reset, Google and LinkedIn OIDC. Activate completed attempts through the SDK. The callback and provider-managed continuation handle additional requirements and pending session tasks before entry to Jobs. Protected route loaders require a workspace session. Keep the session-scoped Convex token factory unchanged. Mirage can render both entry pages while the local workspace stays independent of Clerk. Disable remote submission when account access is unavailable.

## Acceptance

Open both URLs directly, navigate between them, exercise keyboard controls and inspect phone and desktop layouts. Check that the local workspace and blocked callback remain distinct from authenticated sessions. Verify the registered routes, SDK method signatures and build. Completing a live sign-in, signup, reset or OAuth exchange requires an authorized test identity.
