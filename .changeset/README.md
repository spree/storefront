# Changesets

Every pull request that changes a published `@spree/storefront-*` package adds a changeset: run `pnpm changeset`, pick the packages and the bump, and write one line a storefront developer would want in the changelog. Changes to `apps/next` or `packages/ui` need none: they are not published, but copied into new projects.

The packages are in pre-release mode under the npm `next` tag (`.changeset/pre.json`), so versions read `0.x.y-next.N` until `1.0.0` ships with Spree 6.2. Until then, use `minor` for breaking changes and `patch` for everything else.

The Release workflow (`.github/workflows/release.yml`) runs on every push to `dev`. With changesets pending, it opens or updates a "Version packages" pull request. Merging that pull request publishes the new versions to npm.
