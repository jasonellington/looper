# Looper

An open-source AI caddie. Looper turns launch monitor data into club decisions, through a TypeScript library, a REST API, and an MCP server that lets Claude, Cursor, or any MCP client answer golf questions from your own numbers.

- **Simulate a shot** from ball speed, launch angle, spin, and spin axis
- **Plays-like distance** for wind, elevation change, temperature, and altitude
- **Your real distances** per club from imported range sessions
- **Open Shot Format**: one normalized shape for launch monitor data

## Quickstart

```bash
npm install
npm run dev:api        # REST API on http://localhost:8787
npm run build          # then point your MCP client at dist/mcp/server.js
```

Full documentation lives in [`docs/`](docs). Preview it with `npm run docs`.

## Roadmap

| Version | Planned |
|---|---|
| v0.2.0 | Garmin R10 importer; wind, temperature, and altitude in `POST /v1/shots/simulate` |
| v0.3.0 | Align simulate fields with the Open Shot Format (`spin` → `spin_rpm`, `ball_speed` → `ball_speed_mph`) |
| v0.4.0 | `recommend_club` tool; `units=metric`; trajectory in simulate responses |
| v0.5.0 | Gapping and handicap tools |

## Contributing

Device importers are the most useful contribution. See [Add an importer](docs/contributing/add-an-importer.mdx).

## License

MIT
