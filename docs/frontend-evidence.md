# Screenshot evidence for frontend pull requests

Show the change alongside your code. Capture the same area at the same viewport
before and after, using test data. Never commit private data or credentials.
For a removed button, the before shot shows the button and the after shot shows
the same area without it. For a new button, do the reverse.

1. Use a short, unique slug for each distinct change, e.g. `wallet-export-button`.
2. Crop to the relevant area. Export still WebP files at **300 KiB or less each**.
   For example, from the repository root with `cwebp` installed:

   ```sh
   mkdir -p docs/pr-screenshots
   cwebp -q 75 before.png -o docs/pr-screenshots/wallet-export-button-before.webp
   cwebp -q 75 after.png -o docs/pr-screenshots/wallet-export-button-after.webp
   wc -c docs/pr-screenshots/wallet-export-button-*.webp
   ```

   If an image exceeds 307,200 bytes, crop, resize, or lower the WebP quality.
   Do not commit the source PNGs.
3. Commit the WebP files with the frontend change. In the commit message body,
   say what changed and list the two paths. In the pull request, put a matching
   description under this heading:

   ```markdown
   ## Frontend evidence

   - wallet-export-button: Removed the Export button from the wallet toolbar.
   ```

   Reviewers can open the images in **Files changed**. For responsive changes,
   add separate pairs for affected viewports. If a covered change has no visual
   effect, name the affected screen, show it before and after, and say what stayed
   the same; the automated check does not guess whether a code change is visible.

## What GitHub checks

The workflow checks the PR as a whole, not individual local commits. It detects
banking frontend source and public asset changes, including deletions. Test,
fixture, and generated route files are excluded. Non-frontend changes do not
require screenshots. It checks for fresh committed pairs, still WebP headers,
the size limit, and matching PR descriptions. Reviewers must verify that the
images actually show each change and check modifications to the workflow itself.

## Enable required enforcement on main

1. Merge the workflow through the normal review process, keeping existing
   rules in place.
2. Verify a successful **RavF frontend screenshots** check, ideally on a
   fresh PR. Also verify a frontend PR without screenshots fails.
3. In **Settings → Rules → Rulesets**, add a ruleset targeting `main`, or
   append the check to the existing ruleset without changing its other rules.
   Under **Require status checks to pass**, select **RavF frontend screenshots**
   from **GitHub Actions** and set enforcement to **Active**. Do not require it
   before it has a successful run. Keep human review required.
4. Confirm a failing or missing screenshot check blocks a test PR from merging.
   PRs can still be opened so authors see what needs to be fixed.
