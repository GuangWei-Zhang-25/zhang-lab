# Animal Kingdom portal handoff

The public tool page is `/tool-animal-kingdom.html`. **Guang-Wei Zhang** is the developer and **Siara Shah** is a contributor. Every visitor must enter their own annotator name; the field starts empty and clears when returning to the page. This website does not collect passwords or automatically reuse a previous identity.

## Current status

The lab supplied `http://172.31.149.142:8888/`, an annotation hub available on the VCU network. The launch button opens that hub; select **Picture rating study** there.

Read-only checks on December 16, 2026 confirmed that the hub links to the same host on port 8080. The study requires account sign-in with a name and password. The hub does not forward incoming query parameters, and the study login page does not read annotator/session parameters. No accounts or ratings were created during verification.

Consequently, `supportsSessionHandoff` is **false**. The website records the entered name, a fresh UUID, and UTC timestamp only in the current tab's session storage, and opens the hub without those parameters. This local visit record does **not** sign the person in or associate their name with saved grades. The public page explains the separate study sign-in. Name-only grading remains pending a change to the receiving application.

## Enable name-based grading later

1. Update the receiving Animal Kingdom app to support name-based sessions and confirm the dedicated grading URL. Do not reuse the MouseWorld dataset endpoint.
2. The destination must read these URL parameters: `project` (`animal-kingdom`), `annotator`, `session_id`, and `session_started_at` (UTC ISO timestamp). If the hub remains in the path, it must forward those parameters to the correct study.
3. Record those fields alongside every saved grade or annotation. Validate the name and session on the receiving side; the name is self-declared attribution, not authenticated identity. Keep Animal Kingdom records separate from MouseWorld.
4. Test saved grades using designated test data under two different names, verify each record's attribution and session, and verify that an empty name cannot start a session. Then set `supportsSessionHandoff` to `true` and update the public page's sign-in instructions to match the verified behavior.

With handoff enabled, each confirmed launch will pass a new UUID and timestamp to the configured destination, preserving its existing query parameters. The website stores no passwords and does not provide the grading database. Empty or invalid destination configuration disables the launch button.

Run the focused tests with `node --test Tools/animal-kingdom/*.test.mjs`.
