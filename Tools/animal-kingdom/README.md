# Animal Kingdom portal handoff

The public tool page is `/tool-animal-kingdom.html`. It requests an annotator name for every grading session, with **Siara Shah** as the editable default. It does not use passwords or automatically reuse a previous identity.

## Current status

The grading destination has not been supplied. `portal-config.mjs` intentionally leaves `portalUrl` empty, so the page displays “Grading portal coming soon” and disables starting a session. No grades or annotation records are being collected yet.

## Connect the grading portal

1. Set `portalUrl` in `portal-config.mjs` to the confirmed, dedicated Animal Kingdom grading URL. Do not reuse the MouseWorld dataset endpoint.
2. The destination must read these URL parameters: `project` (`animal-kingdom`), `annotator`, `session_id`, and `session_started_at` (UTC ISO timestamp).
3. Record those fields alongside every saved grade or annotation. Validate the name and session on the receiving side; the name is self-declared attribution, not authenticated identity. Keep Animal Kingdom records separate from MouseWorld.
4. Test a real saved grade under two different names, verify each record's attribution and session, and verify that an empty name cannot start a session before enabling the live destination.

Each confirmed launch creates a new UUID and timestamp, preserves existing destination query parameters, and stores the handoff record in this tab's session storage. Names and session details are passed only to the configured destination. The website stores no passwords and does not provide the grading database.

Run the focused tests with `node --test Tools/animal-kingdom/*.test.mjs`.
