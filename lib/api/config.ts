/**
 * API reference pages, generated from API descriptions by
 * `npm run generate:api` (also run before `dev` and `build`).
 *
 * Each source becomes a folder of pages under content/docs/<dir>:
 *
 * - `openapi`: an OpenAPI 3.0 or 3.1 file (YAML or JSON); one page per
 *   operation, in a folder per tag.
 * - `graphql`: a schema as SDL (`.graphql`) or introspection JSON; one page
 *   per query, mutation, subscription and type.
 * - `asyncapi`: an AsyncAPI 2 or 3 file; one page per channel.
 *
 * The pages are plain MDX (`<APIPage>`, `<GraphQLPage>`,
 * `<AsyncAPIPage>`), so they join the sidebar, search, llms.txt and the
 * Markdown versions like any other page. Folio rewrites them on every run:
 * edit the API description, not the pages.
 */
export type ApiSource = {
  type: "openapi" | "graphql" | "asyncapi";
  /** The API description, from the project root. */
  file: string;
  /** The folder the pages go in, under content/docs. */
  dir: string;
  /** Sidebar title of the folder. Defaults to the API's own title. */
  title?: string;
  /** OpenAPI: a folder per tag (default), or every operation in one folder. */
  groupBy?: "tag" | "none";
};

export type ApiConfig = {
  sources: ApiSource[];
  playground: {
    /** "Try it" on OpenAPI pages. Off in a static export, which has no server to send requests. */
    enabled: boolean;
    /**
     * Hosts the playground may send requests to, besides those in each
     * description's `servers`. The request goes through this site's server
     * (app/api/proxy), which refuses every other host.
     */
    allowedHosts: string[];
  };
};

export const apiConfig: ApiConfig = {
  sources: [
    { type: "openapi", file: "content/api/notes.openapi.yaml", dir: "api/rest", title: "REST API" },
    { type: "graphql", file: "content/api/notes.graphql", dir: "api/graphql", title: "GraphQL API" },
    { type: "asyncapi", file: "content/api/notes.asyncapi.yaml", dir: "api/events", title: "Events" },
  ],
  playground: {
    enabled: true,
    allowedHosts: [],
  },
};
