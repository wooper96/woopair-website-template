# WooPair league website

1. On GitHub, choose **Use this template** and create a **public** repository with `main` as its default branch.
2. In your new repository, open **Settings → Pages** and choose **GitHub Actions** as the source.
3. In WooPair, open the league setup, choose the repository, enter your league's public name, and select **Connect league**. Once the app verifies the website, the league settings will show its public address.

Invite tournament organizers as collaborators with write access. They can connect the prepared repository in WooPair and leave the new website name blank.

If setup or a tournament update is waiting for the website, use **Open Pages workflow** in WooPair to see the deployment status. Select **Run workflow** on `main` to retry the current site, then select **Check again** in WooPair.

The homepage lists current and completed tournaments. Open an event to browse the roster, numbered rounds and official standings as WooPair publishes them. The website reads `league.json` and the files in `data/tournaments/` at runtime.

To change colors, fonts, or spacing, add rules to `league.css`. For example, `:root { background: #f4f7f9; }` changes the site background. WooPair preserves this file when updating the website. You can also edit the React source or template CSS. If a release changes a template file you edited, WooPair pauses the update and lists the conflicting files.

For a style conflict, move your overrides into `league.css`, restore the conflicting template file to its original version, and retry. To keep overlapping changes to React code, merge the release into your repo manually, including its version marker, and check the deployed site. If the release updates the Pages workflow, apply that workflow from the new release in GitHub before retrying the app update.

Each stable template release uses a GitHub Release tag such as `v1.0.0` that matches the version in `woopair-release.json`. The Pages workflow publishes this marker with the site so WooPair can verify which version visitors are seeing. Keep released tags fixed and increment the marker for each new stable release.

The Pages workflow installs the locked dependencies, builds the React site, and packages the build with the published data. To check and build the template locally, use Node.js 24 and run `npm ci`, `npm run check`, `npm test`, and `npm run build` in the template directory. To include runtime league data in a local preview, run `python3 .github/scripts/package-pages.py /tmp/woopair-league-preview` after building and serve that output with an HTTP server.
