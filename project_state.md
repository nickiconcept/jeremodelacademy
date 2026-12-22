# Jere Model Academy — Project State

**Last Updated:** 2026-12-22  
**Active Branch:** `codex/alumni-students` (merged with `origin/main` at `833eddc` via merge commit `80f15ac`)  
**Remote Repository:** `https://github.com/nickiconcept/jeremodelacademy.git`

---

## 1. Git & Sync Status

- **`main`:** Fast-forwarded to `origin/main` (`833eddc` — Dec 17, 2026).
- **`codex/alumni-students`:** Synced with `origin/main` (`80f15ac`), preserving the 5 branch commits (`77a69f2`..`a557c5e`) plus local uncommitted improvements across backend and frontend.
- **Note on local Git environment:** Global `~/.gitconfig` is restricted (`Permission denied` in this shell); Git commands run cleanly with `GIT_CONFIG_GLOBAL=nul`.

---

## 2. Implemented Features & Fixes (Current Working Tree)

### Synced from `origin/main` (Dec 2026)
- **Student Print Functions & Report Cards:** `StudentPrintCenter.jsx`, `BulkResultPrinter.jsx`, cumulative 3rd-term landscape PDF layout, mobile score table scrolling hint, and `Result` badge updates.
- **AI Remark System & Behavioral Domains:** Distinct Form Master / Principal Gemini prompts (`gemini-3.5-flash-lite` default in `backend-php/config/services.php`), batched generation, formal academic tone, optional attendance toggle, behavioral domain visibility fixes across Settings / Teacher evaluation / Report Cards, plus `behavioral-skills-import.sql`.
- **Public Website, Auth & PWA:** Revamped `LandingPage.jsx` (`LandingPage.module.css`) with live CMS stats (`WebsiteController.php`), revamped `Login.jsx` with password eye toggle (`PasswordInput.jsx`), school logo favicon sync, `PwaInstallBanner.jsx`, and `manifest.webmanifest` / `sw.js` updates.
- **Fees & Mobile Responsiveness:** Search bar on School Fees Invoices & Billing ledger, responsive School Fees / Scratch PIN tables and modals (`ModalPortal.jsx`), and `StudentController.php` lightweight roster + `/api/students/photos`.

### Preserved Local Fixes & Enhancements
- **Backend (`backend-php/`):**
  - `FeeController.php`: UUID `payment_reference` idempotency guard on `payFee`, detailed receipt payload in response, and transaction-safe invoice status updates.
  - `TeacherController.php`: `summary` query projection option on `index()` and full user profile hydration on `show()`.
  - Database migrations: `2026_10_18_182345_create_fee_receipts_table.php` and `2026_10_20_132910_add_dashboard_query_indexes.php` (both idempotent).
- **Frontend (`frontend/src/`):**
  - `ProfilePhoto.jsx` / `ProfilePhoto.css`: Tap-to-enlarge native `<dialog>` photo viewer across Teacher Registry, Student Profile, Teacher Profile, Mobile Student Overview, and Student Payment Ledger (fixing wrapper `<button>` sizing when styled via `className` instead of inline `width`/`height`).
  - `apiFetch.js`: Read timeout wrapper for GET requests and `/auth/me` without retrying non-idempotent writes.
  - `AdminDashboard.jsx`: Dashboard load-error retry screen, in-flight payment lock (`paymentInFlight`, `savingPayment`, `paymentError`), `crypto.randomUUID()` `payment_reference`, direct receipt preview & `printPaymentReceipt` iframe printing, race-safe `studentHistoryRequest` ledger loading, and fixed Student Payment Ledger header/table/mobile card layout (pinned header with visible `✕`, flex-based `.fees-responsive-table` rows, wrapped UUID `Receipt #`, and desktop table scroll/alignment).
  - `Login.jsx`: Broken school logo URL `onError` fallback (`failedLogoUrl`).

### Mobile Pop-ups, Background Pages & Back-Button Overhaul (Phases 1–4)
- **Phase 1 — Scroll Lock, Portals & Layering:**
  - Added ref-counted `acquireScrollLock()` (`frontend/src/utils/scrollLock.js`) used by `ModalPortal.jsx` and `ProfilePhoto.jsx` so background pages cannot scroll behind open modals/sheets on mobile, with `@media print` body overrides.
  - Portaled `DashboardLayout.jsx` (`showProfileModal`), `MobileMoreSheet.jsx`, `GlobalUIContext.jsx` (`ConfirmModal`), `StudentRegistrationForm.jsx`, `TeacherDashboard.jsx` (`showStudentModal`), and `AdminDashboard.jsx` (`showStudentModal`, `showTeacherModal`) through `ModalPortal`.
  - Fixed z-index stacking in `frontend/src/index.css`: `.swal2-container` (`1300 !important`) above `.modal-overlay` (`1100`) and `.mobile-more-sheet` (`1200`), and `.pwa-update-prompt` lowered to `950` (hidden when `.modal-overlay` or `.mobile-more-sheet` is open).
- **Phase 2 — Browser/Hardware Back & Route Sync:**
  - Added LIFO overlay history tracking (`frontend/src/utils/overlayHistory.js`) integrated into `ModalPortal.jsx` and `ProfilePhoto.jsx` so browser/Android Back closes the topmost pop-up/sheet first before navigating away.
  - Updated `App.jsx`: synced `localStorage` (`jma_active_tab`, `jma_active_subtab`) inside `handleHashSync`, avoided duplicate `#/home` entries in `handleExitLogin`, and replaced `MobileMoreSheet` overlay history entries cleanly on navigation (`consumeOverlayHistoryForNavigation`).
  - Updated `Back to Dashboard` / `onBack` handlers in `AdminDashboard.jsx` and `TeacherDashboard.jsx` to route through `onSelectTab('dashboard')`, removed `window.history.back()` fallback from `ReportCard.jsx`, and reset `DashboardLayout.jsx` scroll on `[activeTab, subTab]`.
- **Phase 3 — Pop-up Dismissal, Sub-Modal Flows & Keyboard Safety:**
  - Added single LIFO `Escape` handling in `overlayHistory.js` (respecting open `<dialog>` and SweetAlert2 overlays).
  - Updated `ConfirmModal` (`GlobalUIContext.jsx`) with `role="alertdialog"`, backdrop-click cancel, initial button focus, and removed the unsafe global `Enter -> onConfirm()` shortcut.
  - Preserved `selectedStudentForHistory` behind `showPayModal` (`AdminDashboard.jsx`) using `.modal-overlay--nested` (`1120`) and `.modal-overlay--receipt` (`1130`) plus print hiding for background `.modal-overlay:has(~ .modal-overlay)`.
  - Standardized backdrop-tap dismissal across non-registration modals (`DashboardLayout.jsx`, `ReportCard.jsx`, `PrintPinCards.jsx`, `ManageGraduatesModal.jsx`, `BulkResultPrinter.jsx`, `StudentRegistrationForm.jsx` / `TeacherProfileCard.jsx` when not editing, `StudentDashboard.jsx`, `AdminDashboard.jsx`).
- **Phase 4 — Mobile Header Back Button & History Depth Guard:**
  - Added `__jmaPortalDepth` tracking in `App.jsx` (`handleSelectTab`, `handleMobileBack`) and skipped redundant `pushState` on same-route taps.
  - Added a mobile-only `ChevronLeft` Back button (`.dashboard-mobile-back`) in `DashboardLayout.jsx` when `activeTab !== 'dashboard'`, plus `system_admins` title mapping.

---

## 3. Verification Status (2026-12-22)

- **Frontend Lint (`oxlint ./src --quiet`):** Passed (`0` errors, `106` warnings across `58` files). *(Running `oxlint .` on the entire `frontend/` directory still flags pre-existing scratch scripts in `frontend/` root such as `temp_TeacherDashboard_compiled.js`, `remove_auto_promote.cjs`, `test_json.cjs`.)*
- **Frontend Unit Tests (`node --test ./tests/apiFetch.test.js`):** Passed (`2/2`).
- **Frontend Production Build (`vite build`):** Passed (`4.08s`, `VITE_API_URL=https://api.jeremodelacademy.com.ng/api` verified in `frontend/dist/assets/index-D7FeKqLj.js`).
- **Backend PHP Tests / Live Mobile Browser QA:** Not run on this machine (`php` / `composer` are not installed locally, and interactive mobile viewport testing has not yet been performed against the live server).

---

## 4. Latest cPanel Deployment Package

Prepared in `cpanel-update-release-20261222/` (minimal frontend-only incremental update for this evening's Phase 1–4 + Student Payment Ledger changes):
- `upload-to-public_html.zip` -> extract into `/home/jeremode/public_html` (contains only the 3 updated build files: `index.html`, `assets/index-C6ImHGLu.css`, and `assets/index-D7FeKqLj.js`).
- `public_html/` -> extracted copy of those same 3 files for manual upload if preferred.
- `UPLOAD-INSTRUCTIONS.txt` & `SHA256.txt` -> deployment instructions and checksum.
- No backend files or database migrations are required for this evening's mobile pop-up/back-navigation update.
