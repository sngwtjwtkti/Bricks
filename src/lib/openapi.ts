import { BRAND, SITE_URL } from "./brand";

const err = { $ref: "#/components/responses/Error" };
const idParam = { name: "id", in: "path", required: true, schema: { type: "string" } };
const vParam = { name: "v", in: "query", required: false, schema: { type: "integer" }, description: "Version; default latest" };

export function openapi() {
  return {
    openapi: "3.1.0",
    info: { title: `${BRAND.name} API`, version: "1.0.0", description: "Design custom brick models from a description, get parts lists and booklets, and start kit orders. Orders are paid by a person through the checkout link." },
    servers: [{ url: `${SITE_URL}/api/v1` }],
    security: [{ bearer: [] }],
    components: {
      securitySchemes: { bearer: { type: "http", scheme: "bearer", description: "API key from your account page (wb_...)" } },
      responses: { Error: { description: "Error", content: { "application/json": { schema: { type: "object", properties: { error: { type: "object", properties: { code: { type: "string" }, message: { type: "string" } } } } } } } } },
    },
    paths: {
      "/designs": {
        post: {
          summary: "Start a design",
          requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["prompt"], properties: { prompt: { type: "string" }, tier: { enum: ["small", "medium", "large"] }, quality: { enum: ["standard", "premium"] } } } } } },
          responses: { "202": { description: "Queued. Poll GET /designs/{id}." }, "401": err, "422": err, "429": err },
        },
      },
      "/designs/{id}": { get: { summary: "Get a design", parameters: [idParam, vParam, { name: "include", in: "query", schema: { enum: ["model"] } }], responses: { "200": { description: "Design" }, "404": err } } },
      "/designs/{id}/edits": {
        post: {
          summary: "Change a design in plain words",
          parameters: [idParam],
          requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["instruction"], properties: { instruction: { type: "string" } } } } } },
          responses: { "202": { description: "Queued" }, "404": err, "409": err, "429": err },
        },
      },
      "/designs/{id}/parts": { get: { summary: "Parts list", parameters: [idParam, vParam], responses: { "200": { description: "Parts" }, "404": err } } },
      "/modules": { get: { summary: "Every electronic module a living set can use", responses: { "200": { description: "Module library" } } } },
      "/designs/{id}/life": { get: { summary: "Bring to life: electronics, wiring and game for the design", parameters: [idParam, vParam], responses: { "200": { description: "Life plan" }, "404": err } } },
      "/designs/{id}/files/{format}": {
        get: { summary: "Download a file", parameters: [idParam, { name: "format", in: "path", required: true, schema: { enum: ["pdf", "ldr", "csv", "xml", "svg"] } }, vParam], responses: { "200": { description: "File" }, "404": err } },
      },
      "/quotes": {
        post: {
          summary: "Price a kit",
          requestBody: { required: true, content: { "application/json": { schema: { type: "object", properties: { designId: { type: "string" }, pieces: { type: "integer" }, country: { type: "string" }, alive: { type: "boolean", description: "Include the make-it-alive electronics" } } } } } },
          responses: { "200": { description: "Quote" }, "422": err },
        },
      },
      "/orders": {
        post: {
          summary: "Start an order and get a checkout link",
          requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["designId"], properties: { designId: { type: "string" }, version: { type: "integer" }, country: { type: "string" }, email: { type: "string" }, alive: { type: "boolean", description: "Add the electronics that bring the set to life" } } } } } },
          responses: { "201": { description: "Order with checkoutUrl" }, "409": err, "422": err },
        },
      },
      "/orders/{id}": { get: { summary: "Order status (id or number)", parameters: [idParam], responses: { "200": { description: "Order" }, "404": err } } },
    },
  };
}
