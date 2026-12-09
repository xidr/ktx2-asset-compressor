# Foundry 14.371 local writer candidate

The operator installs this Node preload alongside Foundry. It uses the running server’s own Express app, session manager, world database and local User Data storage. These are build-specific server interfaces. The module’s production Convert control stays disabled while the candidate is being qualified.

## Install for qualification

1. Copy the complete `host-writer/` directory from one reviewed revision to an operator-owned directory **outside Foundry User Data and all web-served or uploadable directories**. Protect its files, parent directories, service configuration and executable dependencies against changes by the Foundry service account and upload users. Record the revision and the installed files’ SHA-256 digests. The candidate runs with the existing Foundry service identity.
2. Select an existing disposable subdirectory under `Data/assets/` or `Data/worlds/<world>/assets/`. The asset directory and its ancestors must remain at their operator-designated locations for the duration of a request. Keep directory management with the trusted operator. The qualification needs Linux, local storage with unnamed file and hard-link support, and the publication helper’s Python runtime.
3. Configure the following values in the **Foundry server process** environment. The directory uses its decoded, Data-relative filesystem spelling. The origin is the exact scheme, hostname and optional port that the GM’s browser uses, without a path or trailing slash.

   | Setting | Example |
   |---|---|
   | `KTX2_WRITER_WORLD` | `gurps-4e-x-test` |
   | `KTX2_WRITER_DIRECTORY` | `assets/ktx2-qualification` |
   | `KTX2_WRITER_ORIGIN` | `https://foundry.example.org` |

4. At the operator’s maintenance window, add `--import=/operator/path/host-writer/preload.mjs` to the current **Node invocation before the Foundry entry point**, retaining its existing arguments. On startup the mounted-route message identifies the test world and route. An incompatible build, missing settings or missing server integration leaves the writer unavailable. Remove the preload from the service invocation and restart to remove the route.

## Qualification interface

Use the authenticated world browser session. Send one same-origin POST to `foundry.utils.getRoute("ktx2-writer/v1/sibling")` with a single `source` query parameter containing the decoded Data-relative WebP name, encoded once using `URLSearchParams`. The body is a KTX2 Blob with type `image/ktx2`; the browser supplies its length. The host derives the exact sibling itself. At most two requests can be in flight, each with a 64 MiB limit.

The route uses the Foundry 14.371 world middleware’s `req.user` and re-reads `express.sessions.get(req, res)`. It looks up the current world user with `db.User.get`, requiring an active user, Foundry’s `isGM` and `hasPermission("FILES_UPLOAD")`. Foundry includes assistant GMs in `isGM`, and their upload permission can be revoked. The host checks these conditions, the configured origin and asset directory before accepting the body. It checks the original session, active world, user authority and directory scope again immediately before publication.

HTTP 201 confirms a created sibling and returns the encoded picker path and byte length. A known collision returns 409. Known permission and validation failures return a rejection. An ambiguous response or a lost confirmation leaves creation unconfirmed. The writer exposes no capability indicating production qualification. Exercise the [automatic writer checks](../knowledge%20base/architecture/diagrams/03-workflows/convert-one-webp.md#automatic-writer-checks) on the installed instance before integrating it with the module.
