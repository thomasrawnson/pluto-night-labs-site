# Rework log

One line per cosmetic leftover or rework item. Fix in a later task, not inside the task that found it.

- 2026-12-02 PNL-WEB-002 (home restyle): unused `.featured`, `.wide` and `.narrow` CSS rules remain in `src/pages/index.astro` after the FERAL and Keeper cards replaced the old tiles. Remove in a tidy task.
- 2026-12-02 PNL-WEB-002: the home page still shows the older Doodle Railway and Tuppenny Falls tiles, apps, play now and the inline newsletter form below the Keeper card, restyled only through the page colour tokens. The brief covered header, hero, FERAL, Keeper and footer only.
- 2026-12-02 PNL-WEB-002: home header and footer are home-only variants (`chrome="home"`), so they differ from every other page. Decide whether other pages should follow.
- 2026-12-02 PNL-WEB-002: the home footer keeps the privacy, contact, company and social lines under the new "last updated / newsletter" row, to keep legal information on the page.
- 2026-12-02 PNL-WEB-002: the FERAL image is `public/images/games/feral/feral-hero.jpg` (from `feral-bloom.png`, 16:9 cropped to 932/564) because `assets/feral-hero.png` was not supplied. Swap in the real hero when it exists.
- 2026-12-02 PNL-WEB-002: Keeper uses `/videos/keeper-poster.jpg`, a frame from the Territory clip, not a dedicated screenshot.
- 2026-12-02 PNL-WEB-002: "last updated" is a hard-coded string in `src/components/Footer.astro`.
- 2026-12-02 PNL-WEB-002: `scripts/prelaunch-qa.mjs` is stale. It fails on a removed `/lab/` card (Operation Wildfire) before this change, so it could not be used as a check.
