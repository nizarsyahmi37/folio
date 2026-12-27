/**
 * True during `npm run build:static`, which writes the site as plain files
 * (`output: "export"`) for any static host. Features that need a server
 * (Ask AI, the MCP server, page feedback, `.md` URLs and the `Accept`
 * header) are left out of that build.
 */
export const isStaticExport = process.env.FOLIO_STATIC_EXPORT === "1";
