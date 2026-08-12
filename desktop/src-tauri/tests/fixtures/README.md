Test fixtures

- `selfsigned_cert.pem` / `selfsigned_key.pem` — PEM-formatted self-signed certificate and private key for `localhost`, valid for 10 years.
- `selfsigned_cert.der` / `selfsigned_key.der` — DER-encoded copies used by the Rust TLS handshake tests.

These are throwaway test-only credentials used to exercise the dev-only `BUZZ_RELAY_DANGER_ACCEPT_INVALID_CERTS` TLS bypass. They are not real secrets and must not be used for any production purpose.
