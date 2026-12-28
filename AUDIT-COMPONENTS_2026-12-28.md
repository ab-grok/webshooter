# WebShooter Component Completeness & Integrity Audit

Audit date: 2026-12-28

## Summary

### Components audited

- `page.tsx`
- `Header.tsx`
- `Navbar.tsx`
- `SitesTab.tsx`
- `UserControlsOverlay.tsx`
- `Notifications.tsx`
- `Notepad.tsx`
- `Auth.tsx`
- `CronScheduler.tsx`
- `Shots.tsx`
- `GalleryController.tsx`
- `SwiperGallery.tsx`
- `MasonryGallery.tsx`
- `ShotCard.tsx`
- `SelectedViewer.tsx`
- `Logo.tsx`
- Shared `reactquery.ts`, `usePreserveScroll.ts`, `actions.ts`, and `server.js` paths used by those components

### Components with no identified issue in this audit

- `Header.tsx`
- `GalleryController.tsx`
- `MasonryGallery.tsx`
- `SwiperGallery.tsx`
- `Auth.tsx`
- `CronScheduler.tsx`
- `Notepad.tsx`
- `Notifications.tsx`
- `SitesTab.tsx`
- `SelectedViewer.tsx` except for the Copy HTML issue listed below

These components are complete enough for the audited interaction paths, subject to normal runtime data availability.

### Confirmed defects

1. Shot deletion cannot complete because `deleteShot()` uses undeclared `r1` values.
2. The User Controls logout button is disabled for authenticated users and has no logout callback.
3. User Controls download buttons have no callbacks.
4. Navbar selection controls are not implemented or forwarded.
5. "Add new site" opens a route that is not present in the app.
6. ShotCard keyboard opening bypasses viewed-state handling.
7. ShotCard viewed state is optimistic locally even if the mutation fails.
8. SelectedViewer Copy HTML is inert in Image mode until HTML mode has loaded.

### Issues requiring runtime verification

- The once-per-minute shot refresh interval may retain stale site/query closures after site switching.
- PostgreSQL aggregate use in `DELETE ... RETURNING count(id)` requires runtime SQL validation.
- `deleteSchedule()` and `createSchedule()` remain empty public stubs.

### Prioritised recommended fixes

1. Repair and runtime-test shot deletion, including deleted-row key retrieval and S3 cleanup.
2. Restore real logout behavior and wire the logout/download callbacks in User Controls.
3. Replace `/cron` navigation with the existing SPA scheduler and complete selected-shot Navbar actions.
4. Fix stale gallery refresh closures and add site/query cancellation/restart behavior.
5. Align ShotCard keyboard/pointer viewed behavior and mutation rollback.
6. Fix SelectedViewer Copy HTML behavior.
7. Remove or implement dead schedule and Logo helpers.

## Findings

### Group: Shared shot deletion action

#### WS-COMP-001

- Classification: MALFORMED / BROKEN
- Severity: Critical
- Component and file: Shared delete action, [`server.js`](C:/Users/AB/Documents/Code/webshooter/src/lib/server.js:1165)
- Function or block: `deleteShot()`, lines 1165-1187
- Description: Shot deletion references `r1.length` and `r1.map(...)` without defining `r1`.
- Evidence:
  - The deletion query defines only `res`; it does not retrieve shot keys.
  - Lines 1183 and 1185 use `r1`, but no `const r1 = ...` exists in the function or scope.
  - The React delete mutation propagates the server error through [`reactquery.ts`](<C:/Users/AB/Documents/Code/webshooter/src/app/(main)/reactquery.ts:46>).
- Recommended fix: Query deleted rows with `returning shotKey`, then update metadata and call S3 deletion using that result. Example data shape: `const deletedRows = await db\`delete ... returning \${shotCol} as "shotKey"\`;`.
- Verification: Delete one shot and multiple selected shots; confirm the database row, metadata count, S3 object, cache, and UI all update consistently.

### Group: Navbar and page integration

#### WS-COMP-002

- Classification: DISCONNECTED
- Severity: High
- Component and file: [`Navbar.tsx`](C:/Users/AB/Documents/Code/webshooter/src/components/Navbar.tsx:188) and [`page.tsx`](<C:/Users/AB/Documents/Code/webshooter/src/app/(main)/page.tsx:302>)
- Function or block: `handleAddSite()`
- Description: The "Add new site" control navigates to `/cron`, but no active route exists at that URL.
- Evidence:
  - `page.tsx` sets `handleAddSite` to `window.location.href = "/cron"`.
  - `src/app/(main)/cron/delpage.tsx` is not an active Next.js page and only contains commented code.
  - The Navbar already owns an SPA scheduler state and calls `onAddSite` for the Add New Site control.
- Recommended fix: Replace the route navigation with `openScheduler()` in the menu path or pass a dedicated callback that opens the existing Sliding-Window scheduler. Do not require a navigation event.
- Verification: Click "Add new site" from desktop and mobile SitesTab; confirm the scheduler opens and pending site input remains in the existing modal state.

#### WS-COMP-003

- Classification: DISCONNECTED
- Severity: High
- Component and file: [`Navbar.tsx`](C:/Users/AB/Documents/Code/webshooter/src/components/Navbar.tsx:188)
- Function or block: Navbar props for selected-shot actions
- Description: The page provides download, delete, and mark-viewed selected-shot callbacks, but Navbar neither destructures nor renders controls for them.
- Evidence:
  - Props are declared at lines 72-77.
  - Page passes `onDownloadSelectedShots`, `onDeleteSelectedShots`, and `onSelectedShotsViewed` at [`page.tsx`](<C:/Users/AB/Documents/Code/webshooter/src/app/(main)/page.tsx:327>).
  - `Navbar` destructuring at line 188 only consumes gallery, site, download-before-current, and clear-selection values.
  - No matching handlers exist in the rendered menu sections.
- Recommended fix: Add explicit MenuAction controls and wire them to the existing callbacks, with disabled states for empty selections.
- Verification: Select one and multiple cards, then verify Mark Viewed, Download Selected, and Delete Selected each trigger the shared GalleryController actions.

#### WS-COMP-004

- Classification: DISCONNECTED
- Severity: Medium
- Component and file: [`Navbar.tsx`](C:/Users/AB/Documents/Code/webshooter/src/components/Navbar.tsx:69) and [`page.tsx`](<C:/Users/AB/Documents/Code/webshooter/src/app/(main)/page.tsx:287>)
- Function or block: `handleRefresh`
- Description: The refresh callback is passed from the page but is not consumed by Navbar or rendered as a menu control.
- Evidence:
  - `handleRefresh` is in `NavbarProps` and passed from `page.tsx`.
  - It is absent from Navbar's destructuring and rendered menu actions.
- Recommended fix: Add a refresh MenuAction or remove the unused prop contract if refresh is intentionally unavailable.
- Verification: Verify that a visible refresh control triggers `shotsRefetch` and leaves the selected gallery position intact.

### Group: User Controls

#### WS-COMP-005

- Classification: BROKEN
- Severity: High
- Component and file: [`UserControlsOverlay.tsx`](C:/Users/AB/Documents/Code/webshooter/src/components/UserControlsOverlay.tsx:145) and [`UserControlsOverlay.tsx`](C:/Users/AB/Documents/Code/webshooter/src/components/UserControlsOverlay.tsx:445)
- Function or block: `handleLogout()` and Logout Button
- Description: The logout control is disabled for authenticated users and enabled for visitors, and Navbar does not supply an `onLogout` callback.
- Evidence:
  - `handleLogout()` only calls the optional `onLogout?.()` and closes the sheet.
  - The Logout button uses `disabled={!!userData?.user}`.
  - Navbar renders `UserControlsOverlay` without an `onLogout` prop at [`Navbar.tsx`](C:/Users/AB/Documents/Code/webshooter/src/components/Navbar.tsx:512).
- Recommended fix: Define an actual logout action backed by the existing session action, pass it through Navbar, and disable Logout unless `userData.user` is an authenticated non-Visitor.
- Verification: Log in, open User Controls, click Logout, confirm the session cookie/server session is cleared and User Controls returns to Visitor state.

#### WS-COMP-006

- Classification: DISCONNECTED
- Severity: High
- Component and file: [`UserControlsOverlay.tsx`](C:/Users/AB/Documents/Code/webshooter/src/components/UserControlsOverlay.tsx:405)
- Function or block: Download All and Download Unviewed buttons
- Description: Both Account download controls have optional callbacks that are never passed by Navbar.
- Evidence:
  - The buttons call `onDownloadAll` and `onDownloadUnviewed`.
  - Navbar supplies neither callback to `UserControlsOverlay`.
  - The props therefore default to `undefined`, making each button inert.
- Recommended fix: Add page-owned download trigger callbacks and pass them through Navbar, or remove the dead controls until wired.
- Verification: Open the Account tab for a logged-in user and verify both download actions produce files and show errors/success states.

### Group: Shots and galleries

#### WS-COMP-007

- Classification: RISK
- Severity: Medium
- Component and file: [`Shots.tsx`](C:/Users/AB/Documents/Code/webshooter/src/components/Shots.tsx:228)
- Function or block: One-minute `setInterval` effect
- Description: The interval effect is mounted with an empty dependency list while its callback closes over initial `fetchNextShots`, `shots`, `siteShots`, and `noMoreNext` values.
- Evidence:
  - The effect at line 228 installs `setInterval` and has `[]` dependencies.
  - The callback reads `siteShots`, `shots`, and `fetchNextShots`, all of which can change after site selection.
  - Cleanup clears only the last stored interval.
- Recommended fix: Depend on the actual query values/functions or keep a ref updated per render and use explicit cancellation/cleanup.
- Verification: Switch between two sites, wait through refresh cycles, and verify that each interval fetches only the active site's next page.

#### WS-COMP-008

- Classification: INCOMPLETE
- Severity: Medium
- Component and file: [`ShotCard.tsx`](C:/Users/AB/Documents/Code/webshooter/src/components/ShotCard.tsx:66) and [`ShotCard.tsx`](C:/Users/AB/Documents/Code/webshooter/src/components/ShotCard.tsx:195)
- Function or block: `markViewed()` and keyboard `onKeyDown`
- Description: Pointer activation marks viewed, but keyboard activation only calls `onOpened(shot)` and does not mark viewed.
- Evidence:
  - The pointer `handleClicked()` calls `toggleSelect`, `markViewed`, and `onOpened`.
  - The Card keyboard handler calls only `onOpened(shot)`.
- Recommended fix: Route keyboard activation through `handleClicked()` or share one open function that performs selection and viewed updates consistently.
- Verification: Open an unviewed card with Enter and Space and confirm viewed state is updated and the selected/active UI remains correct.

#### WS-COMP-009

- Classification: RISK
- Severity: Medium
- Component and file: [`ShotCard.tsx`](C:/Users/AB/Documents/Code/webshooter/src/components/ShotCard.tsx:66)
- Function or block: `markViewed()`
- Description: The callback sets `localViewed=true` but does not await the Promise-valued `onViewed` callback, so UI state can report viewed before server confirmation or remain viewed after rollback.
- Evidence:
  - `onViewed({ id: shot.id })` is called without `await`.
  - The outer `try/catch/finally` cannot catch a later rejected promise.
  - `localViewed` is independent from the React Query cache and is not reset on mutation error.
- Recommended fix: Await `onViewed`, set local viewed only after success or use the cache as the single source of truth, and restore the local state on failure.
- Verification: Trigger viewed mutation with network/database failure and confirm card viewed state is rolled back.

### Group: SelectedViewer

#### WS-COMP-010

- Classification: BROKEN
- Severity: Medium
- Component and file: [`SelectedViewer.tsx`](C:/Users/AB/Documents/Code/webshooter/src/components/SelectedViewer.tsx:289) and [`SelectedViewer.tsx`](C:/Users/AB/Documents/Code/webshooter/src/components/SelectedViewer.tsx:407)
- Function or block: `handleCopyHtml()` and Copy HTML toolbar button
- Description: Copy HTML is displayed in Image mode, but `html` is initialized empty and fetching occurs only after switching to HTML mode.
- Evidence:
  - `html` starts as `""`.
  - `handleCopyHtml()` immediately returns if `html` is empty.
  - HTML fetching is gated by `activeTab === "html"`.
  - The Copy button remains mounted in the Image-mode toolbar.
- Recommended fix: Hide Copy HTML outside HTML mode, or fetch HTML on demand when the Copy button is pressed.
- Verification: Open a shot in Image mode and press Copy HTML; then switch to HTML mode and verify both behaviors work as designed.

### Group: Dead or stub code

#### WS-COMP-011

- Classification: INCOMPLETE / DISCONNECTED
- Severity: Low
- Component and file: [`server.js`](C:/Users/AB/Documents/Code/webshooter/src/lib/server.js:655)
- Function or block: `deleteSchedule()` and `createSchedule()`
- Description: Public schedule helper functions are empty bodies; only `updateSchedule()` is consumed.
- Evidence:
  - `deleteSchedule()` contains only a comment.
  - `createSchedule()` contains only a comment.
  - `actions.ts` imports and calls `updateSchedule`, not these helpers.
- Recommended fix: Remove the unused stubs or implement and consume them explicitly. Keep `updateSchedule` as the idempotent upsert/delete entry point if both operations are not needed.
- Verification: Search imports and runtime call sites after cleanup; confirm no public exports remain with empty bodies.

#### WS-COMP-012

- Classification: DISCONNECTED
- Severity: Low
- Component and file: [`Logo.tsx`](C:/Users/AB/Documents/Code/webshooter/src/components/Logo.tsx:11)
- Function or block: `Logo`
- Description: The standalone Logo component is not imported or rendered anywhere.
- Evidence:
  - A workspace-wide import/render search found no consumer.
  - Navbar renders `/webshooter.png` and `ParticleText` directly instead.
- Recommended fix: Integrate `Logo` into Navbar or remove it if the direct implementation is intentional.
- Verification: Confirm one and only one branded logo implementation is rendered at desktop and mobile breakpoints.
