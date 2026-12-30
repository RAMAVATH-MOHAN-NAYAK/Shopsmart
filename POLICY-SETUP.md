# ShopSmart AI policy workspace

Ask questions about a company and its policies, inspect the source passage and manage approved documents. This guide covers **Module 2** of the ShopSmart brief using React 19, Vite, JavaScript, Node.js, Express and MongoDB. It runs entirely on the application server and returns cited excerpts. Only the separate shopping assistant can call Gemini.

The company description and opened-laptop example are based on the supplied hackathon scenario. Other demo policies, dates and benefits are illustrative. No official handbook or internal company system is connected.

## 1. Run the demo on Windows

Use Node.js 24 and npm. Extract the ZIP, open the folder containing this README in VS Code and run these PowerShell commands.

```powershell
node --version
npm ci
npm run dev
```

Open [http://127.0.0.1:5000](http://127.0.0.1:5000). One process serves both the app and the API. The first run can say that .env was not found. That is expected for the temporary demo. No database or API key is needed.

- Open **Knowledge Assistant**. Ask **What does ShopSmart do?** and open the company overview citation.
- Ask **Can I return an opened laptop?** Check the condition in **Opened products**.
- Ask **Who founded ShopSmart?** The sample sources do not identify a founder.
- Click **Add document**. Upload `samples/company-guide.md` or paste an approved company description and policy text. Set the title, category, version, region and effective date. Select **Review document**.
- Check the extracted text. Select **Approve document**. The app switches to your own collection and excludes the ShopSmart examples.
- With the fictional guide, ask **How many days of annual leave do employees get?** The answer should cite the guide's Annual leave section. Ask the laptop question again. It should now be unverified.
- Use **Policy library** to view documents or **All active documents** to narrow a question. The selector beside the Knowledge Assistant heading switches between sample and uploaded collections during a demo.

The local Node demo keeps uploaded documents in server memory until restart and shares them with local visitors. Chats are held in tab memory. Use only example material in temporary demos.

## 2. Connect MongoDB for your own company

Stop the demo with Ctrl+C. Start MongoDB locally or prepare an Atlas database and a database user with access to that database. Include the database name in the URI. In PowerShell, copy the example once to generate two separate random values for access.

```powershell
npm run setup
```

Open the generated .env and check ADMIN_TOKEN, READER_TOKEN and MONGODB_URI. Keep the values private. Each access token must have at least 20 characters and be different from the other token.

| Environment variable | Purpose |
| --- | --- |
| COMPANY_NAME | Name shown in the Knowledge Assistant for your own documents |
| MONGODB_URI | For example, `mongodb://127.0.0.1:27017/shopsmart_policies`, or an Atlas URI including the database name |
| ADMIN_TOKEN | Required when using MongoDB, Gemini or external hosting. Grants upload, approval, archiving, reading and chat |
| READER_TOKEN | Optional, distinct token granting access to active documents and chat |
| PORT, HOST | Default 5000 and 127.0.0.1 |

Run `npm run dev` again and sign in with the admin token. The MongoDB policy library starts empty. Upload your approved company profile, handbook and policies. Select the right region and approve after checking the source. Refresh and sign in with the reader token to try read-only access. The database stores extracted text and metadata. Keep original files separately.

If the database cannot be reached, check the URI, database name, connection permissions and that your database is running. The app stops on a configured connection failure. Change PORT if it is already in use.

## 3. Policy privacy

Keep confidential documents in a database and hosting environment approved by your organization. The policy route uses no external model, even when a Gemini key is present for product assistance. Uploads, questions, retrieved passages and policy answers stay within the application and its data store. The shopper sees only sources permitted by the workspace role.

For a mixed request, the server searches approved documents independently of the shopping recommendation. Product retrieval uses a different collection. You can approve a new policy while shopping assistance is offline. No model key or reindex command is needed for policy changes.

## 4. Architecture and retrieval

```mermaid
flowchart TD
  UI["React 19 and Vite"] --> API["Express API and role checks"]
  API --> D["Upload or paste"]
  D --> P["Parse, split and review text"]
  P --> A{"Admin approves?"}
  A -->|Pending| X["Excluded from answers"]
  A -->|Yes| DB[("MongoDB policies")]
  API --> Q["Question and selected region"]
  DB --> F["Filter status, scope, date and version"]
  Q --> F
  F --> S["Rank relevant passages in Node.js"]
  S --> M{"Enough evidence?"}
  M -->|No| U["Request clarification"]
  M -->|Yes| G["Select an exact excerpt"]
  G --> C["Show source text and metadata"]
  U --> C
```

- **Parsing** preserves Markdown headings, JSON sections and PDF page numbers. Longer sections split into passages of up to 1,050 characters. Upload limits are 5 MB, 100 PDF pages and 240 passages per document. Use UTF-8 text or a PDF with selectable text. Scanned images need OCR first. JSON formats are demonstrated in `samples/expense-policy.json`.
- **Versions** share a normalized title and region. Use a different version and effective date for a revision. The latest approved, effective version wins. A regional version overrides the global version of the same title. Dates use UTC. Archiving the most recent version makes the previous eligible version active again. To retire an entire policy, archive all of its versions.
- **Local search** creates sparse term vectors with inverse document frequency weights, uses cosine similarity, heading and query overlap, and applies English synonyms and relevance checks. It returns an excerpt, a list of documents or a clarification. It may miss paraphrases. Each question is evaluated independently, so include the product or policy name in follow-ups.
- **Grounding** attaches the approved document ID, section, version, region and effective date to the excerpt. HIGH and MEDIUM are heuristic match levels. LOW requests clarification. Check the cited text for exceptions.
- **Privacy** uses a single company workspace per database. Regions select policy applicability. They do not enforce authorization. All readers can see all active regions. Shared tokens are suitable for a prototype. Before any real internal rollout, integrate company identity, per-user and per-document permissions, HTTPS, upload scanning, access reviews, data retention and model-provider approval. The demo provides no access to confidential systems.

### Database design

| Collection | Contents and indexes |
| --- | --- |
| policies | Document ID, title, normalized key, category, region, scope, version, effective date, status, filename, dates and embedded chunks. Each chunk has an index, section and text. Unique indexes protect ID, title/region/version and title/region/effective date. A status/scope/date index filters eligible rows. |
| audit | Timestamp, action, role, document ID or the answer mode, confidence and cited passage IDs. Entries expire after approximately 30 days. Raw chat text is excluded. |

### API

Use a Bearer access token for protected routes. The browser uses the same origin as Express.

| Method and route | Purpose |
| --- | --- |
| GET /api/health | Check whether login and demo mode are active |
| GET /api/library | List visible documents and workspace settings |
| GET /api/documents/:id | Read extracted passages without vectors |
| POST /api/documents | Admin multipart upload with file, title, category, version, region and effective |
| PATCH /api/documents/:id | Admin JSON status change to approved or archived |
| POST /api/ask | Ask a question with optional region and docId. Pass collection set to demo only for the built-in Node demo |

Example request for the temporary Node demo in PowerShell.

```powershell
$body = @{ question = "What does ShopSmart do?"; collection = "demo"; region = "Global" } | ConvertTo-Json
Invoke-RestMethod -Uri http://127.0.0.1:5000/api/ask -Method Post -ContentType "application/json" -Body $body | ConvertTo-Json -Depth 5
```

The response includes answer, confidence, sources, followUpRequired and mode. Each source includes the document, section, version, region, effective date, excerpt and passage index.

## 5. Verify and build

```powershell
npm test
npm run build
npm start
```

Tests cover the brief's questions, unknown topics, document scope, region and version filtering, malformed files, PDF extraction, access checks and simulated model responses. To include the integration test, set TEST_MONGODB_URI to a **local test instance** before running npm test. The test creates and drops its own uniquely named database. It does not use MONGODB_URI. No paid model request runs during testing.

```powershell
$env:TEST_MONGODB_URI = "mongodb://127.0.0.1:27017"
npm test
Remove-Item Env:TEST_MONGODB_URI
```

### Source map

| Folder | Contents |
| --- | --- |
| src | React interface, document review and API client |
| server | Express routes, role checks, MongoDB storage, PDF parsing and local policy handling |
| shared | Sample data, metadata validation, text splitting, version selection and retrieval |
| samples | Fictional company guide and JSON example for uploads |
| tests | Node test runner suites for retrieval and the API |

See [README.md](README.md) for shopping, order simulation, data sources and the operations console.
