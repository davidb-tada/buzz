# Dev-Only TLS Certificate Bypass (local fork only)

> **This document describes a change local to this fork/checkout.** It is not
> part of upstream `block/buzz` and is not intended to be upstreamed in a PR.
> It exists so agents and humans working in this checkout understand what the
> bypass does, why it's here, and how to keep it from leaking into anything
> that matters.

## What this is

`BUZZ_RELAY_DANGER_ACCEPT_INVALID_CERTS=1` (also accepts `true`/`yes`,
case-insensitive) makes Buzz's WebSocket clients skip TLS certificate
validation entirely — any certificate, self-signed or otherwise, is accepted
for `wss://` connections. It exists to let the relay run behind a local
self-signed cert (e.g. a dev reverse proxy, or Postgres/Redis-adjacent TLS
tooling in this environment) without fighting a real CA chain.

**This disables MITM protection.** With the flag set, any WebSocket
connection to a `wss://` relay — including the Desktop app's own connection
and every agent process it spawns — will happily complete a TLS handshake
with an attacker sitting on the network path. Only set it against relays you
control, on networks you trust, and never in a build or environment that
could reach a real user.

## Where it lives

The bypass is implemented twice, once per WebSocket stack, both gated on the
same env var and both dev-only by construction (the flag defaults to off):

- **`crates/buzz-acp/src/relay.rs`** — the ACP relay client used by
  `buzz-acp`-based agent processes (`should_accept_invalid_certs`,
  `dangerous_client_config`, `DangerAcceptInvalidCerts`). Wraps
  `tokio_tungstenite::connect_async_tls_with_config` with a custom
  `rustls::client::danger::ServerCertVerifier` that unconditionally returns
  `ServerCertVerified::assertion()`.
- **`desktop/src-tauri/src/native_websocket.rs`** — the Tauri desktop app's
  native WebSocket bridge. Same pattern, same env var, independent
  implementation (not shared code — if you change one, check the other).

Both only take effect for `wss://` URLs; plain `ws://` connections are
unaffected (there's no TLS to bypass).

### Env var propagation

`BUZZ_RELAY_DANGER_ACCEPT_INVALID_CERTS` is deliberately **not** a
user-configurable persona/workspace setting. It's listed in
`desktop/src-tauri/src/managed_agents/reserved_env_keys.rs::RESERVED_ENV_KEYS`
specifically so a malicious or careless persona/workspace config can't set it
and silently downgrade an agent's relay connection to MITM-able. The only
path it can reach a spawned agent process is:

Desktop's own ambient process environment
  → `runtime.rs::danger_accept_invalid_certs_env()` reads it
  → forwarded verbatim onto the spawned agent's `Command` env
    (`runtime.rs`, `spawn_agent_child`)
  → the agent process's own `buzz-acp` relay client reads it again via
    `should_accept_invalid_certs()`.

So to affect both the Desktop app's own relay socket *and* every agent pool
it spawns, set it once in the shell that launches Desktop:

```bash
BUZZ_RELAY_DANGER_ACCEPT_INVALID_CERTS=1 just dev
```

Setting it only inside a persona's `env_vars` config does nothing — it's
filtered out before the agent process ever sees it.

## Tests

Both implementations have handshake-level tests proving the dangerous config
accepts a self-signed cert and the default config rejects the same cert:

- `crates/buzz-acp/src/relay.rs` — `dangerous_client_config_accepts_self_signed_cert`,
  `default_client_config_rejects_self_signed_cert`, `should_accept_invalid_certs_values`.
- `desktop/src-tauri/src/native_websocket.rs` — same three tests, mirrored.
- `desktop/src-tauri/src/managed_agents/env_vars/tests.rs` and
  `runtime/tests.rs` — cover the reserved-key gating and env forwarding.

Test fixtures (`crates/buzz-acp/tests/fixtures/`,
`desktop/src-tauri/tests/fixtures/`): a throwaway self-signed cert/key pair
for `localhost`, PEM and DER forms, valid for 10 years. Not real secrets —
see the `README.md` in each fixtures directory.

Run `cargo test -p buzz-acp` and
`cargo test --manifest-path desktop/src-tauri/Cargo.toml` to exercise these
(the latter isn't covered by root-level `cargo test` — see AGENTS.md gotcha
about the desktop crate being excluded from the root workspace).

## Why this is a separate doc instead of inline comments only

The feature is already commented at each call site (see `relay.rs` and
`native_websocket.rs` doc comments on `DangerAcceptInvalidCerts`), but a
security-relevant, env-var-gated bypass that touches two independent
WebSocket stacks plus the agent-spawning env-forwarding path is easy to
partially miss when reading just one file. This doc is the single place to
check before touching TLS/relay-connection code, and the first place to
delete from if this bypass is ever removed.

## Provenance

Implemented in commit `6a422668a` ("Add tests for the dev-only TLS
certificate bypass"). That commit is actually both the feature and its
tests — there is no earlier commit that introduces the bypass without tests.
