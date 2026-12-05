# Student Print Functions Update — cPanel Installation Guide

This update adds the Admin-only **Print Functions** subtab under **Students**, including:

1. **Credentials & Roster PDF** — filter students (by class, status, password status, search, and sort), choose which student information columns to include (Name, Admission Number, Initial Password, Class, Sex, DOB, Parent Contact, Passport Photo, Status, Password Status), and export to PDF or print.
2. **Examination Seating Shuffle PDF** — select multiple classes, shuffle students, and assign sequential 4-digit seat numbers starting at `0001` in **2-per-desk** or **3-per-desk** layout with configurable shuffle styles (pairing JSS with SSS classes, matching same arms like `JSS 1A ↔ SSS 1A` first, and preventing same-class students from sharing a desk). Supports **Master Table**, **Seat Slips**, or **Both**.
3. **Reliability & Bug Fixes Included** — keeps `GET /api/students` lightweight with on-demand `/api/students/photos` loading (prevents 128 MB PHP memory exhaustion on cPanel), adds per-user auth rate limiting + 429 retry countdown, adds the Alumni Students roster toggle, improves mobile table scrolling, counts only students with exam scores in result trackers, fixes the Student Portal `ProfilePhoto` crash + hardcoded `localhost` image URLs, and fixes Gemini AI report-card remarks (valid default `gemini-2.5-flash-lite` model, Admin Settings toggle, Admin Manage Remarks + class bulk AI generation, and personalized prompts).

No database migrations are required for this update.

---

## Before Installing

1. Back up the live database in cPanel and download a copy of:
   - `/home/jeremode/jma_backend/app/Http/Controllers/StudentController.php`
   - `/home/jeremode/public_html/` (existing frontend build files)
2. These paths come from `.cpanel.yml` (`/home/jeremode/jma_backend` and `/home/jeremode/public_html`). If your hosting account uses different directories, adjust accordingly.
3. Optional short maintenance mode in cPanel Terminal:

```sh
cd /home/jeremode/jma_backend
php artisan down
```

---

## Upload and Install

### 1. Backend Update (`student-print-backend.zip`)
1. Open cPanel **File Manager** and navigate to `/home/jeremode/jma_backend`.
2. Upload `student-print-backend.zip` directly into `/home/jeremode/jma_backend` and **Extract** it there, allowing it to overwrite:
   - `app/Http/Controllers/StudentController.php`
   - `app/Http/Controllers/ReportCardController.php`
   - `app/Http/Controllers/RemarkController.php`
   - `app/Providers/AppServiceProvider.php`
   - `config/services.php`
   - `routes/api.php`
   - The ZIP contains `app/`, `config/`, and `routes/` directly (do not place them inside an extra folder).
   - It does **not** include `.env`, `vendor/`, uploads, or database files.
3. Clear and refresh Laravel caches (including route cache) in cPanel Terminal:

```sh
cd /home/jeremode/jma_backend
php artisan optimize:clear
php artisan config:cache
```

### 2. Frontend Update (`student-print-frontend.zip`)
1. Open cPanel **File Manager** and navigate to `/home/jeremode/public_html`.
2. Upload `student-print-frontend.zip` directly into `/home/jeremode/public_html` and **Extract** it there, allowing it to replace matching files (`index.html`, `sw.js`, `manifest.webmanifest`, `.htaccess`, etc.).
   - Verify that `index.html` is directly inside `/home/jeremode/public_html/` with `assets/` right beside it.
   - Keep older files in `assets/` temporarily if desired so active browser tabs finish cleanly.
   - This frontend build is configured for `https://api.jeremodelacademy.com.ng/api`.

### 3. Bring Portal Back Online
If you enabled maintenance mode:

```sh
cd /home/jeremode/jma_backend
php artisan up
```

4. Hard-refresh the browser (`Ctrl+F5`). If using the installed PWA, close and reopen it while online so the updated service worker activates.

---

## Verify After Upload

1. Sign in as **Administrator**.
2. Open **Students → Print Functions** from the sidebar (or the subtab buttons at the top of Students).
3. **Credentials & Roster PDF:** Select a class, toggle desired fields, and click **Download PDF** to verify `Full Name`, `Admission Number`, `Initial Password`, and selected optional columns export cleanly.
4. **Exam Seating Shuffle:** Select two or more classes, choose **2 per Desk** or **3 per Desk**, choose **Both (Master Table + Seat Slips)**, and confirm seat numbers start at `0001` with JSS ↔ SSS / different classes paired on each desk.
5. Sign in as a **Teacher** or **Student** (if testing roles) and confirm **Print Functions** is not visible to non-admin users.
6. **AI Remarks:** Ensure `GEMINI_API_KEY=...` is set in `/home/jeremode/jma_backend/.env` (and run `php artisan optimize:clear && php artisan config:cache`), then open **Settings → Grading & Reports** in the portal, set **Remark Generation Mode** to **AI Auto-Generation (Gemini)**, save, and test **Student Results → Manage Remarks** (or **Print Results → Generate Missing AI Remarks**).

---

## Rollback

If you need to revert:
1. Restore the backed-up `app/Http/Controllers/StudentController.php` into `/home/jeremode/jma_backend/app/Http/Controllers/`.
2. Restore the backed-up `/home/jeremode/public_html/` files.
3. Run `php artisan optimize:clear && php artisan config:cache` inside `/home/jeremode/jma_backend`.
