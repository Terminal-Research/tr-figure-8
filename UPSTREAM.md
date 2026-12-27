# Figure Eight browser client

[JohannesRabauer/figure-eight at 66210548bf](https://github.com/JohannesRabauer/figure-eight/tree/66210548bf720b4b3e11c50c53b27f67e7803b65)
by Johannes Rabauer is distributed under the [MIT License](figure_eight/web/LICENSE.txt).
The notice is shipped with the browser files. The original repository also
supplies the facts summarized in [the game guide](figure_eight/guide.md).

The browser package uses the upstream HTML, styles, icon and JavaScript rules,
rendering, UI, localization and storage. A GitHub link replaces the catalog of
other games which needs the upstream site layout. The game keeps the author's
legal links. This edition uses short noise-based sound effects from
`tools/ice-effects.js` and omits the original audio module and music.

The checked-in ES module combines those modules for the interactive proxy.
No browser request needs a module CDN or a shared site root.

## Refresh the browser package

The Aion runtime serves files already in Git. Rebuilding is a maintainer step.
Use Python 3.12 or newer and esbuild 0.28.2. Point the script at the local
upstream source tree for revision `66210548bf720b4b3e11c50c53b27f67e7803b65`.

```sh
npm exec --yes --package=esbuild@0.28.2 -- python3 tools/build_client.py /path/to/figure-eight
git diff -- figure_eight/web
```

For an upstream update, review the source and license, check the local edits in
the build script against the new revision, update the guide, then run both
the agent and browser tests.
