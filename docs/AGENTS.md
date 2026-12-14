# Looper docs: agent instructions

These are the docs for Looper, an open-source AI caddie (TypeScript library, REST API, and MCP server). The code lives one folder up in `src/`.

## Sources of truth

- API behavior: `src/api/app.ts`. Keep `openapi.yaml` in sync with it.
- MCP tools: `src/mcp/server.ts`. Keep `mcp/tools.mdx` in sync with it.
- Plays-like rules: `src/core/playsLike.ts`. The table and the calculator widget in `concepts/plays-like.mdx` copy its constants.
- Ball flight numbers in `concepts/ball-flight.mdx` (chart data and table) come from running `simulateFlight` on the default clubs. Regenerate them when `src/core/flight.ts` or `src/core/clubs.ts` changes.
- Every release gets an `<Update>` entry at the top of `changelog.mdx`, and the version in `docs.json`'s banner.

## Terminology

- "Plays-like distance", not "effective distance" or "adjusted yardage".
- "Session" for one import. "Shot" for one row.
- "Open Shot Format" for the schema. "Looper CSV" for the CSV file format.
- "MCP server" or "AI caddie". Not "plugin" or "bot".
- Club ids are lowercase: `driver`, `3w`, `7i`, `pw`.

## Style

- Second person, active voice, sentence case headings.
- Units always explicit: yards (yd), feet (ft), mph, rpm, degrees.
- Every code block has a language tag.
- No marketing language.

## Boundaries

- Don't document features that aren't in the code yet. Roadmap items belong in the repository README, not the docs.
