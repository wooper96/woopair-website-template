# WooPair league website

1. On GitHub, choose **Use this template** and create a **public** repository with `main` as its default branch.
2. In your new repository, open **Settings → Pages** and choose **GitHub Actions** as the source.
3. In WooPair, open the league setup, choose the repository, enter your league's public name, and select **Connect league**. Once the app verifies the website, the league settings will show its public address.

Invite tournament organizers as collaborators with write access. They can connect the prepared repository in WooPair and leave the new website name blank.

If setup or a tournament update is waiting for the website, use **Open Pages workflow** in WooPair to see the deployment status. Select **Run workflow** on `main` to retry the current site, then select **Check again** in WooPair.

The homepage lists current and completed tournaments. Open an event to browse the roster, numbered rounds and official standings as WooPair publishes them. The website reads `league.json` and the files in `data/tournaments/` at runtime.

To change colors, fonts, or spacing, add rules to `league.css`. For example, `:root { background: #f4f7f9; }` changes the site background. WooPair preserves this file when updating the website. You can also edit the React source or template CSS. If a release changes a template file you edited, WooPair pauses the update and lists the conflicting files.

## Upgrade an existing website

If WooPair shows **Website version unknown**, or asks you to review an upgrade, compare your league's `main` branch with the stable release you want to install. Use a [published immutable release](https://github.com/wooper96/woopair-website-template/releases) or the pinned [v1.0.0 commit](https://github.com/wooper96/woopair-website-template/tree/44f235c1c58ceef08a9d5cfd13e517a9cab0b107) or [v1.0.1 commit](https://github.com/wooper96/woopair-website-template/tree/3e79620611c6d4e7917f5e2757e578e4ad813f14).

1. Create an upgrade branch in your league repository. Bring over the template source and build files from the chosen release, including its `woopair-release.json`. Bring over the release's Pages workflow and scripts together when they change.
2. Keep your `league.json`, `league.css`, and all files in `data/tournaments/`. Merge overlapping React edits and move style overrides into `league.css` where possible.
3. Review the changes to dependencies, build configuration, workflow, and deployment scripts before merging the upgrade into `main`. The Pages workflow runs those files when it deploys your website.
4. Wait for the Pages workflow to succeed and open the public site to verify your league and tournament history. In WooPair, select **Check again**.

## Publish a template release

Use a stable tag such as `v1.0.2` that matches `woopair-release.json`. Publish an immutable GitHub Release from the template owner's account so WooPair can verify its source. The Pages workflow publishes the marker with the website so WooPair can check which version visitors are seeing. Build and deployment changes require manual review in each league repository. A league with customized build inputs also reviews updates manually, since its build can execute code from website source files. For a standard build, WooPair can apply package metadata edits that only bump the release version.

The Pages workflow installs the locked dependencies, builds the React site, and packages the build with the published data. To check and build the template locally, use Node.js 24 and run `npm ci`, `npm run check`, `npm test`, and `npm run build` in the template directory. To include runtime league data in a local preview, run `python3 .github/scripts/package-pages.py /tmp/woopair-league-preview` after building and serve that output with an HTTP server.
