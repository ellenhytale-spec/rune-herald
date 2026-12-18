# The Rune Herald: images

Pictures for The Rune Herald, an independent community newspaper for players of the Runeteria Hytale server.

The screenshots in `images/` were taken in game by Ellen and are used in the paper's articles. The paper's website reads them from here.

The Rune Herald is not affiliated with, endorsed by, or run by the official Runeteria server or its staff.

## Website code

`worker/` holds the code of the paper's website, which runs as a Cloudflare Worker named `rune-herald` with a D1 database. `worker.mjs` serves the pages and collects the market board, `render.mjs` builds the pages, `community.mjs` and `desk.mjs` handle the character pages, columns and trade ads that players send in, and the editor's desk where they are approved. `static/` holds the stylesheet and the script for the entry forms as the site serves them. No passwords or keys are kept here: the editor's key is a secret set in the Cloudflare dashboard.

## Articles

`articles/` keeps a copy of some articles as the site stores them, such as interviews, so they can be loaded into the site's database.
