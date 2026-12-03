# Deploying M-ShareAuto to GoDaddy Linux Shared Hosting (cPanel)

This application uses **Next.js Static Export (`output: 'export'`)** for a fast, mobile-first frontend paired with a **hardened PHP 8 + PDO MySQL REST API (`/api`)** — engineered to run on **100% of GoDaddy Linux Shared Hosting (cPanel)** plans without requiring a Node.js server.

---

## Which Package to Choose?

Depending on how your domain is configured on GoDaddy:

| Hosting Scenario | Live Website URL | cPanel Target Folder | Use This Package |
| :--- | :--- | :--- | :--- |
| **A. Subfolder Hosting** | `https://yourdomain.com/shareauto/` | `public_html/shareauto/` | **`deploy-shareauto-subfolder.zip`** |
| **B. Subdomain Hosting** | `https://auto.yourdomain.com/` | `public_html/auto/` | **`deploy-shareauto.zip`** |
| **C. Root Domain Hosting** | `https://yourdomain.com/` | `public_html/` | **`deploy-shareauto.zip`** |

---

## Step-by-Step Deployment Instructions

### Step 1: Upload the Correct Archive
1. Log into your **GoDaddy cPanel** and open **File Manager**.
2. Click **Settings** (top right) and ensure **"Show Hidden Files (dotfiles)"** is checked.
3. Navigate to your target directory:
   - For subfolder: `public_html/shareauto/`
   - For subdomain: `public_html/auto/`
   - For root: `public_html/`
4. Click **Upload** and upload the appropriate `.zip` file from your project:
   - If deploying to `/shareauto/` -> upload `deploy-shareauto-subfolder.zip`
   - If deploying to subdomain/root -> upload `deploy-shareauto.zip`

### Step 2: Extracting (Crucial Step!)
1. Right-click the uploaded `.zip` and click **Extract**.
2. **IMPORTANT**: In the confirmation dialog, check the path:
   - If cPanel appends `/deploy-shareauto` at the end of the path, **DELETE `/deploy-shareauto`** so it extracts directly into `public_html/shareauto` (or `public_html/auto`).
   - The files (`index.html`, `_next`, `api`, `.htaccess`) MUST sit directly in the folder, not inside a nested subfolder.
3. Delete the `.zip` file after extracting.

### Step 3: Configure Database Credentials
1. Inside `api/`, check if `config.production.php` exists. If not, copy `config.production.example.php` to `config.production.php`.
2. Edit `config.production.php` with your live database name, user, and password:
   ```php
   <?php
   return [
       'db_host' => 'localhost',
       'db_port' => '3306',
       'db_name' => 'boating',
       'db_user' => 'your_db_username',
       'db_pass' => 'your_db_password',
       'timezone' => 'Asia/Kolkata',
       'default_community' => 'Sahyadri Greens Co-op Housing Society',
   ];
   ```
3. Before importing `database/production-seed.sql` or `database/godaddy-production-init.sql`, make a private local copy and replace each `REPLACE_WITH_BCRYPT_HASH` value with a hash generated for a new, unique password. Do not commit the generated hashes. Generate each hash with PHP CLI:
   ```sh
   php -r "echo password_hash('your-new-password', PASSWORD_BCRYPT), PHP_EOL;"
   ```
   The production seed does not create an invite link; create and share one from the Admin Portal after setup.

### Step 4: Verify Live Website
1. Clear browser cache or open in **Incognito Window** (`Ctrl + Shift + R`).
2. Verify:
   - **Resident Stand:** Loads cleanly with Kaali-Peeli auto styling.
   - **Admin Portal:** Accessible at `/admin/` (or `/shareauto/admin/`).
   - **Console:** No 404 errors for `_next/static` chunks or `.css` files.
