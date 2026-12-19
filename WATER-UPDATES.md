# Water logger update design

## Existing system

```text
GitHub repository → GitHub Pages → HTML, CSS, JS, manifest, sw.js
                                       ↓ on the Pixel
                                     Chrome
                           ↙                           ↘
         Cache Storage · app files             localStorage · water records
         wellhouse-shell-v3                    wellhouse.v1
```

The installed Water Logger opens `https://brandon-pm007.github.io/wellhouse/` in a standalone Chrome window. The install points to the same app origin and uses that Chrome profile’s site storage. The service worker stores app files for offline launch. The app writes all four profiles, settings, and water entries to `wellhouse.v1`. These are different browser storage APIs. GitHub Pages only serves the app files.

## How an update arrives

1. Publish the new code at the existing URL. Keep the manifest identity, service worker registration URL and scope, and site origin stable. Keep the data key stable for compatible changes.
2. Chrome checks for a new worker when the app navigates while online. The new worker installs and fills a fresh, versioned shell cache. A failed cache install leaves the previous worker available.
3. The new worker can wait for every old client to close. Close any regular Chrome tabs open to the water app as well as its standalone window, then reopen online. The existing icon continues to work. The current app fetches navigation HTML online, so compatible UI files can appear before the new worker takes over the offline cache.
4. The activated worker removes only older caches with the water app’s shell prefix. It never calls `localStorage.clear()` or removes `wellhouse.v1`. The app reads the same profiles and entries on launch.

## Release rules

- **UI or compatible feature change.** Keep old record fields readable and default new optional fields at read time. Publish new asset URLs when contents change, bump the shell cache version, and keep old assets available during rollout if a release depends on them.
- **Incompatible schema change.** Before a release needs one, add a versioned migration. Read and validate the old records, transform them into a separate staging slot or transactional store, verify profiles, log counts, and totals, and preserve the old records until the new app proves it can reopen them. Keep an idempotent migration marker, define what will happen to writes during transition, and plan rollback before sending the update. The current water app does not need a data migration for ordinary UI updates.
- **Release gate.** Seed representative data with the old app in the same test browser profile. Upgrade the existing installation, verify the four profiles and historical totals, add a new entry, then close and reopen offline. Test a failed install separately. Use a fresh browser profile for a clean first-install check.
- **Recovery.** Closing and reopening is the preferred update action. Clearing site data can erase logs. A new phone or a different origin is a separate store. Implement a user-controlled export and restore before relying on this app as the only long-term record. The live water app does not have that feature yet.

## Food app boundary

Food v2 has its own source, install identity, IndexedDB database, and cache prefix. A sibling GitHub Pages path scopes each service worker to its app, while the dedicated storage names keep application data separate. Both sibling paths would still share the same origin and a browser-level clear-site-data action can affect both. A separate origin gives additional isolation. Bringing profiles together later requires an explicit import or migration.

[Service worker lifecycle](https://web.dev/articles/service-worker-lifecycle) · [Browser storage and origin](https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API)
