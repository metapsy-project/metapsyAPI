# The Metapsy API

All released versions of the Metapsy databases and their metadata, as JSON or CSV. How to use it is described at [docs.metapsy.org/r-packages/api](https://docs.metapsy.org/r-packages/api/). In R, use the [`metapsyData`](https://data.metapsy.org) package instead.

## How it works

The API is one Netlify function that reads the files in `data/`. It calls no other service while answering a request, and needs no R, no server and no access token.

| | |
| --- | --- |
| `data/` | `data.csv` of every released version, and `index.json` with the metadata. Generated, do not edit. |
| `src/api.mjs` | The endpoints |
| `src/csv.mjs` | Reads the CSV files and decides which columns are numbers |
| `scripts/sync.mjs` | Adds new releases to `data/` |
| `netlify/functions/api.mjs` | Connects the API to Netlify |

There are two versions of the API:

- **v2** returns numbers as numbers, and can filter rows, select columns and export CSV.
- **v1** keeps the format of the first API (2022) for existing scripts: decimal commas stay text, missing values are left out, and every metadata field is a list.

## Addresses

The API runs at `https://api.metapsy.dev`, on the Netlify site `radiant-capybara-4bf2e0`. `api.metapsy.org` will follow; until then, it leads to the first API (see below).

## After a database release

Refresh the documentation as usual. The API reads the same Zenodo snapshot (`docs.metapsy.org/data/zenodo.json`) every night and publishes new versions by itself. To do it at once, run the workflow *Sync databases* on GitHub, or:

```bash
npm run sync
npm test
```

The sync stops without changing anything if a file is missing, has no study column, or a published version would disappear.

## Run it locally

Needs Node 20 or later, no packages to install.

```bash
npm start
```

Then open <http://localhost:8787/v2/list_data>.

## The first API

`api/` and `dockerfile` hold the plumber API, which still runs on a DigitalOcean server at `api.metapsy.org`. They can be deleted once that address also points to Netlify.
