# Documentation

| File | What it covers |
| --- | --- |
| [api.md](api.md) | Running the API, authenticating, the conventions every endpoint follows, the repair workflow, and the full endpoint list |
| [schema.md](schema.md) | The database design table by table, the migration runner, and how Row Level Security relates to the API's own authorisation |
| [openapi.json](openapi.json) | The generated OpenAPI 3.1 contract, committed so it can be diffed in review and fed to client generators |

Browsable, interactive documentation is served by the API itself at **`/api/docs`**. It is
generated from the same Zod schemas that validate real requests, so it cannot describe a
request the API would reject. Regenerate the committed copy with `npm run openapi` from
`server/`.
