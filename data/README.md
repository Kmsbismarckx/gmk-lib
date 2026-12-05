# GMK catalog sources

The bulk import uses the GMK index and round pages from [Keycaps Info From Matrix](https://matrixzj.github.io/#gmk-keycaps), maintained by Matrix Zou and contributors. The source snapshot was [matrixzj.github.io at c3b59ab](https://github.com/matrixzj/matrixzj.github.io/tree/c3b59ab9c059c5976b5ecc0789f6df97960614c6). Each round also links to its individual source page.

MatrixZJ lists [CC BY-NC-ND 4.0](https://creativecommons.org/licenses/by-nc-nd/4.0/) for the source repository ([upstream license file](https://github.com/matrixzj/matrixzj.github.io/blob/c3b59ab9c059c5976b5ecc0789f6df97960614c6/LICENSE.txt)). The source is provided without warranties. GMK Library extracts catalog facts into JSON, groups explicit round variants, and keeps image URLs pointing to the original files. The image URLs are references to third-party material.

The snapshot includes 465 sets and 523 rounds, with links to Base and other kit previews or photos where available. Imported swatches come from recognized GMK color codes and are approximate. Unresolved colors, dates, and designers are left blank in the JSON.

The index links for Harderbeige, GMK R3, and Blink do not have matching round pages in the source snapshot. The [original Blink group buy thread](https://geekhack.org/index.php?topic=106716.0) marks it as cancelled.

The server loads `data/catalog.sqlite3` read-only at startup. Set `GMK_DB_PATH` to use another SQLite file. Restart the server after updating the database. The source JSON files remain available in `data/sets/`.

SQLite schema version 2 adds `round_kit_images`, keyed by the set, round, and kit position. The image links were matched against the source kit sections. An empty list means no image could be matched.

Schema version 3 adds `round_details` for the profile, group buy dates at their published precision, and color-code tables. The server can also read older snapshots. The catalog SQL enrichment targets the imported Matrix snapshot above and adds confirmed cover and kit image references. [Image provenance](https://github.com/Kmsbismarckx/gmk-lib/blob/085a8dc/docs/catalog-image-gaps.md) · [Round metadata review](https://github.com/Kmsbismarckx/gmk-lib/blob/38bdd3640403540c37a90dca317e4021061efce5/docs/matrix-round-metadata.md)

To enrich an existing version 2 snapshot, create a backup, apply the transaction, and restart the server.

```sh
sqlite3 data/catalog.sqlite3 ".backup data/catalog-before-enrichment.sqlite3"
sqlite3 -bail data/catalog.sqlite3 < data/enrich-catalog.sql
```
