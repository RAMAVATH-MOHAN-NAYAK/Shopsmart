# ShopSmart AI

A full-stack retail application with a searchable catalog, product comparisons, a cart, order simulation and two separate assistants. **Gemini helps shoppers choose products. Company policy answers come directly from approved documents using local retrieval.**

[Quick start](#quick-start) · [Architecture](#architecture) · [Gemini setup](#gemini-for-product-assistance) · [Render deployment](#deploy-on-render) · [Policy guide](POLICY-SETUP.md) · [API](#api-and-storage)

## Quick start

Install [Node.js 24](https://nodejs.org/) and open the project folder containing `package.json` in VS Code. For an in-memory demo, run these commands in PowerShell before creating a `.env` file.

```powershell
npm ci
npm run dev
```

Visit [http://127.0.0.1:5000](http://127.0.0.1:5000). Try **AI Shopping** with “Compare two laptops under $900 for Java development”. Open a product source, compare the specs and add a product to your cart. In **Knowledge Assistant**, ask “Can I return an opened laptop?” and inspect the cited passage.

The demo starts with **1,367 listings across six departments** and fictional policies. MongoDB persists uploaded policies, catalog changes and shopping sessions. Without a Gemini key the product assistant still ranks listings and explains matches using catalog facts.

## Technology stack

| Layer | Implementation | Role |
| --- | --- | --- |
| Storefront | React 19, Vite 7, JavaScript, CSS, Lucide React | Responsive catalog, product details, comparison, saved items, checkout, chats and administration |
| Application server | Node.js 24, Express 5, native fetch | Same-origin API and production static files, request validation, access tokens, rate limits and compression |
| Storage | MongoDB with the official Node.js driver | Products, import state, document versions, sessions, audit events and expiration indexes |
| Catalog | 18 retailer JSON feeds, Node.js scheduler | Normalization, source and variant IDs, prices in cents, stock checks and last successful data |
| Product retrieval | Attribute filters, BM25-style relevance, optional local feature vectors and cosine similarity | Shortlists real offers before any model call |
| Product generation | Gemini 3.1 Flash-Lite via the server-side Gemini API | Ranks eligible listings and explains matches with structured JSON |
| Company knowledge | Multer, PDF.js, Markdown, TXT and JSON parsing, local TF-IDF and cosine similarity | Approval, applicability checks, passage selection and direct citations |
| Delivery and tests | Render Blueprint, Docker Compose for local MongoDB, Node test runner | One web service, reproducible installation and isolated integration tests |

## Architecture

The browser sends authenticated requests to one Express service. Vite provides development middleware and builds the production files. A single MongoDB database holds the five named collections. Without a database, the server uses temporary memory.

```mermaid
flowchart TD
  UI["React storefront and assistants"] --> API["Express API on Render"]
  FEEDS["18 retailer feeds"] --> SYNC["Scheduled or admin refresh"]
  SYNC --> CAT[("products and catalog_state")]
  API --> SHOP["Search and product retrieval"]
  CAT --> SHOP
  API --> CART["Validate price and quantity"]
  CAT --> CART
  CART --> STATE[("shopping_sessions")]
  API --> LIB["Document upload and approval"]
  LIB --> DOC[("policies")]
  DOC --> LOCAL["Local policy search"]
  API --> LOCAL
  API --> AUDIT[("audit")]
  SHOP --> BRIEF["Shopping criteria and up to 8 listings"]
  BRIEF --> AI["Optional Gemini API"]
  AI --> CHECK["Validate selected IDs and reasons"]
  SHOP -->|Local fallback| CARDS["Cited product cards"]
  CHECK --> CARDS
  LOCAL --> ANSWER["Quoted passage and document citation"]
  classDef db fill:#ecfeff,stroke:#0891b2,color:#164e63
  classDef provider fill:#f5f3ff,stroke:#7c3aed,color:#4c1d95
  classDef local fill:#ecfdf5,stroke:#059669,color:#064e3b
  class CAT,DOC,STATE,AUDIT db
  class BRIEF,AI,CHECK provider
  class LOCAL,ANSWER local
```

### A mixed question

“Find a laptop under $1,000 with 16GB RAM and explain the return policy for an opened laptop.”

```mermaid
flowchart TD
  Q["Shopper question"] --> SPLIT["Separate shopping and policy requests"]
  SPLIT --> P["Filter laptops by budget, RAM and stock"]
  SPLIT --> D["Select approved documents for the region and date"]
  P --> G{"Gemini available?"}
  G -->|Yes| R["Check model choices against retrieved listings"]
  G -->|No or invalid response| F["Extract facts from catalog records"]
  D --> L["Rank passages locally and quote the evidence"]
  R --> O["Product cards and a separate policy citation"]
  F --> O
  L --> O
```

The product explanation never determines the return window. When no policy matches, the app asks for more information. Use Knowledge Assistant for detailed exceptions and multi-part company questions.

## Run with MongoDB on Windows

1. Extract the ZIP. In VS Code, open the folder containing package.json and open PowerShell.
2. Install dependencies and create the local configuration.

```powershell
npm ci
npm run setup
```

3. Choose one MongoDB option.

   - **MongoDB Atlas** — Paste your connection string into MONGODB_URI in .env. Include the database name, such as shopsmart_dynamic. Allow the app's network address and use a database user with read/write access to that database.
   - **MongoDB Community Server** — Start your service. The default URI connects to 127.0.0.1 on port 27017.
   - **Docker Desktop** — If the local port is available, run `docker compose up -d --wait`. This starts MongoDB on loopback with a named volume. Use `docker compose stop` to stop it without deleting data.

4. Start the application.

```powershell
npm run dev
```

5. Open [ShopSmart AI](http://127.0.0.1:5000). Copy the value of ADMIN_TOKEN from the generated .env into the workspace login. For read-only document access sign in using READER_TOKEN. Keep both tokens private. The setup command leaves an existing .env untouched.
6. Open **Operations → System health** to check MongoDB, product count and feed results. Use **Sync retailer catalog** for an on-demand update. An automatic sync starts in the background when due, so the first page can open immediately using saved records.

For a temporary local demo before setting up MongoDB, run `npm ci` and `npm run dev` without a .env file. That mode stores records in process memory, uses fictional sample policies and resets on restart. A configured database connection failure stops local startup by default.

## Try the two assistants

The MongoDB policy library starts empty. The sample files are fictional. Upload approved company material to answer real policy questions.

1. In **Knowledge Assistant → Add document**, choose the included fictional `samples/laptop-returns.md`, a text PDF, Markdown, TXT, JSON, or paste policy text. Set title, region, version and effective date. Choose **Review document**, check the text, and select **Approve document**.
2. Ask **Can I return an opened laptop?** The fictional file describes a 17-day window. Click the source for the exact wording. Real company rules come from your own approved documents.
3. In **AI Shopping**, ask **Find a laptop under $1,000 with 16GB RAM and explain the return policy for an opened laptop**. Check the policy citation separately from the retailer links attached to the product cards. Use the region selector to match your policy.
4. Follow up with **How much RAM does the first one have?** or **Which is cheapest?** Compare products, save favorites and add them to the cart.
5. Try **Air fryer under $100**, **Yoga mats under $40** and **Books about climate change**. Matches depend on current retailer availability. Amounts are in USD.

## Gemini for product assistance

1. Create a key in [Google AI Studio](https://aistudio.google.com/apikey) using an eligible free-tier project. Check [model pricing](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.1-flash-lite), [rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) and [data use](https://ai.google.dev/gemini-api/terms) before enabling it. Free-tier content can be used to improve Google products. Enabling billing can change costs.
2. Run `npm run setup` once. Set `GEMINI_API_KEY` in the server's `.env` and keep `GEMINI_MODEL=gemini-3.1-flash-lite`. Use the generated administrator token. If you want a temporary database, clear `MONGODB_URI`.
3. Restart the server. Ask for a recommendation in **AI Shopping**. “Gemini ranked the matching retailer listings” indicates a validated model response. “Catalog facts” indicates a local result. An enabled model in settings alone does not confirm that requests have succeeded.

Keep keys out of the browser, Git and any variable starting with `VITE_`. Only [server/gemini.js](server/gemini.js) calls Google's [generateContent endpoint](https://ai.google.dev/api/generate-content). To change the model, select a compatible Gemini model that supports structured JSON output and confirm its pricing.

| Operation | What goes to Gemini |
| --- | --- |
| Retailer sync and indexing | Nothing. The server computes 256 local features from words and character sequences when optional vector retrieval is enabled. |
| Shopping recommendation | Selected criteria such as product type, budget, memory and recognized feature tags, plus up to eight public listings. No full question, raw chat history, user identifiers or order records are supplied. |
| Document parsing, review and approval | Nothing. Parsing and indexing run in the application process. |
| Policy questions and answers | Nothing. Local search selects the currently effective approved version, ranks passages and quotes text with document, section or page, version, date and region. |
| Mixed questions | Only the product brief and candidate listings. The second lookup uses the local policy collection. |

The server accepts at most three distinct IDs from the shortlist. It rejects invalid IDs, unsupported numeric claims, price or URL text and recognized policy language in generated reasons. The app always reads price, vendor, stock and links from the catalog. Review original listings for accuracy. Missing credentials, quota errors, timeouts and invalid responses fall back to catalog facts. After HTTP 429 the server pauses model calls for a minute.

### Upgrading an existing installation

Back up the database, keep the existing MongoDB URI and role tokens, remove previous provider keys and model variables, and add the two Gemini settings from [.env.example](.env.example). Run `npm ci` and restart the app. Existing policy documents are read locally, even if they contain old vectors. To precompute local product vectors with the server stopped, use `npm run reindex`. No policy reindex or paid embedding service is needed.

## Deploy on Render

[render.yaml](render.yaml) defines a single free Node web service in Singapore. It builds React, starts Express, generates separate admin and reader tokens, and checks `/api/health`. The browser and API use the same hostname.

[Deploy ShopSmart to Render](https://render.com/deploy?repo=https://github.com/RAMAVATH-MOHAN-NAYAK/Shopsmart)

1. Open the deployment link above and sign in to Render. Confirm that the repository is `RAMAVATH-MOHAN-NAYAK/Shopsmart` on branch `main`. Review the single free web service. For a fork, choose **New → Blueprint** and select your own repository.
2. In the initial Blueprint form, enter the MongoDB Atlas connection string in `MONGODB_URI` and the Gemini key in `GEMINI_API_KEY`. Both settings use [private Blueprint inputs](https://render.com/docs/blueprint-spec#prompting-for-secret-values). Keep their values out of GitHub and the browser bundle. For an existing service, add or replace these settings under **Environment**, then save and redeploy.
3. A connection string ending at the cluster hostname or a bare slash uses the **shopsmart** database. A database path in the connection string takes precedence. Grant the application user read/write access to the intended database. Allow the service's outbound IP ranges in Atlas. The local Compose service is for development only.
4. Deploy the Blueprint. After the build, open the service URL and check `/api/health`. Expect `ok: true`, `locked: true` and `demo: false` with MongoDB connected. If `demo: true` appears, MongoDB is offline or unconfigured. Verify the URI, credentials and Atlas access list before using real data.
5. In the service's **Environment** page, copy the generated `READER_TOKEN` for shopping or `ADMIN_TOKEN` for managing the policy library. Keep both private. Sign in to ShopSmart, check **Operations → System health**, test a recommendation and confirm that a policy answer cites an approved document.

The Blueprint sets `ALLOW_DEMO_FALLBACK=true` so a locked demonstration can start if Atlas rejects the connection. The header warns that data resets on restart. Cart changes, simulated orders and uploads in memory disappear on restart and never migrate to Atlas. Use only sample material until `/api/health` shows `demo: false`. After correcting the connection, restart the service. For a persistent installation set `ALLOW_DEMO_FALLBACK` to `"false"` in the Blueprint and keep `MONGODB_URI` configured. The server never switches data stores during a running session.

Without a working Gemini key, product recommendations use catalog facts. A free web service can sleep while idle, so background imports only run while the process is awake. See [Render free service limits](https://render.com/docs/free).

| Manual deployment setting | Value |
| --- | --- |
| Runtime and build | Node 24, `npm ci --include=dev && npm run build` |
| Start and health check | `npm start`, `/api/health` |
| Networking | `HOST=0.0.0.0`, Render supplies `PORT` |
| Access | Generate distinct random `ADMIN_TOKEN` and `READER_TOKEN` values of at least 20 characters each |
| Private inputs | `MONGODB_URI`, `GEMINI_API_KEY` |
| Optional | `COMPANY_NAME`, `CATALOG_PAGES`, `CATALOG_SYNC_MINUTES` |

## Catalog data

The packaged starter snapshot was collected on 29 December 2026. It contains 1,367 listings from 18 storefront feeds across 17 retailer domains. Active counts change when the server refreshes a feed.

| Category | Starter listings | Previously |
| --- | ---: | ---: |
| Electronics | 418 | 36 |
| Fashion | 121 | 11 |
| Home appliances | 181 | 5 |
| Books | 181 | 9 |
| Healthcare | 275 | 11 |
| Groceries | 191 | 13 |
| **Total** | **1,367** | **85** |

Run `npm run catalog:info` to print the snapshot counts and every feed URL. Sources include Plug, Allbirds, Verso Books, Chronicle Books, Instant Pot, Blendtec, Dash, Graza, Gaiam and JLab. The full list is in `server/feeds.js`.

- The snapshot in `data/catalog.json.gz` populates an empty catalog on first launch. MongoDB supplies the live application records. There is no frontend product array to edit.
- Open `server/feeds.js` to add an approved USD storefront or collection using the same products.json format. Add a distinct source key, storefront path, category and group. Extend classify for a mixed catalog. A provider with a different response format needs an adapter mapping its records to the normalized fields.
- Each feed requests up to 100 products per page. Increase CATALOG_PAGES in .env from 1 to as many as 10 to request more pages. Import stops on a short or repeated page. A live feed can provide fewer items, change its schema or stop responding.
- A successful refresh replaces the active window for that source. A missing product is retired from new purchases. Failed or invalid feeds retain their last good records and are marked cached. Source and variant IDs identify offers. For each product the importer chooses the first valid available variant, or a sold-out variant if none is available. It checks prices and image URLs. One offer is shown per product in a source.
- CATALOG_SYNC_MINUTES defaults to 60. Use 0 to disable automatic retailer requests. With the server stopped, `npm run catalog:sync` runs a one-time MongoDB import and updates local product vectors if Gemini is configured. Use a single sync process per database. Reload the page to pick up changes immediately.
- The 85 existing local thumbnails and available ratings are retained as supplemental metadata. Other photos load from merchant CDNs and need internet access. No customer rating is invented when unavailable. Images and trademarks belong to their respective owners. Check permissions and currency before commercial reuse.

## API and storage

For protected APIs pass the workspace token in the Authorization header using the Bearer scheme. Preserve the shopper cookie returned by the state endpoint. All price values in commerce API payloads are integer US cents.

| Endpoint | Purpose |
| --- | --- |
| GET /api/health | Service and workspace login status |
| GET /api/shop/catalog | Current active items, storage type, sync state and per-feed results |
| GET /api/shop/products?category=Books&available=true&page=1&limit=24 | Paginated catalog with optional q, brand and category filters |
| POST /api/shop/catalog/sync | Administrator-only refresh from server-configured sources |
| POST /api/shop/ask | Product RAG. JSON fields include query, optional history of question strings, region, collection and docId |
| GET /api/shop/state | Shopper cart, revision and order history |
| PUT /api/shop/cart | Validate lines with id and qty against current products using revision |
| POST /api/shop/orders | Confirm server-calculated total with revision, then create a simulated order |
| PATCH /api/shop/orders | Send id, action of advance or cancel, and revision |
| POST /api/ask | Policy RAG with question, region and optional docId |
| GET /api/library | Visible documents and access settings |
| POST /api/documents | Administrator multipart upload |
| PATCH /api/documents/:id | Approve or archive a document |

The database uses products, catalog_state, policies, shopping_sessions and audit collections. Product and policy similarity scoring runs in Node.js after loading candidate records. The storefront downloads a compressed catalog and paginates locally. This is suited to the included catalog. For very large deployments, move filtering, pagination and vector ranking into indexed database queries.

## Project layout and verification

| Folder | Contents |
| --- | --- |
| src | React components, responsive CSS, storefront, chat, comparison, checkout and operations |
| server | Express routes, MongoDB storage, retailer adapters, synchronization, both retrieval pipelines and the Gemini product adapter |
| shared | Intent parsing, product rules, cart validation, document processing and policy retrieval |
| data | Compressed first-run seed and supplemental listing metadata |
| samples | Fictional policy examples |
| tests | Node integration tests, mock model tests and React render tests |

Run `npm test` for offline checks. To include MongoDB tests use a disposable local instance. Tests create and drop only their own randomly named databases.

```powershell
$env:TEST_MONGODB_URI = "mongodb://127.0.0.1:27017"
npm test
Remove-Item Env:TEST_MONGODB_URI
npm run build
npm start
```

Stop the development server before using npm start. See [POLICY-SETUP.md](POLICY-SETUP.md) for document limits, lifecycle, role permissions and examples.

**Scope**

Retail listings come from real feeds. The five-unit session limit, checkout, order tracking, warehouse activity, membership, support and agent approvals are simulations. No payment is collected and no order is sent to a merchant. Shared role tokens are intended for this prototype. Before exposing it to customers, use individual accounts, document-level authorization, proper stock reservations and a supported checkout provider.
