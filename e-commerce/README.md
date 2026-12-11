# Meta Storefront

A responsive React storefront with an Express API and file-backed JSON data. Payments are simulated; no card details or real payment credentials are collected.

## Run locally

Requirements: Node.js 20+ and npm.

```powershell
npm install
npm run dev
```

Open the Vite URL printed in the terminal (normally `http://localhost:5173`). The API runs on `http://localhost:3001`; Vite proxies `/api` requests to it. For a production frontend bundle, run `npm run build`; `npm start` serves both the API and the built frontend from `dist/` when that folder exists.

The JSON files in `server/data/` are the source of truth. Back them up before resetting sample data. Keep the API process as the only writer to these files; this file-backed setup is intended for a small demo, not concurrent or high-volume production traffic.

## Project layout

```text
server/
  data/
    products.json
    reviews.json
    orders.json
  index.js
src/
  components/       reusable header, footer, product card, and rating
  context/          persistent shopping cart
  pages/            home, catalog, product, cart, checkout, confirmation
  api.js            frontend API client
  styles.css        responsive Meta Store design system
```

## JSON data

`products.json` contains 20 editable sample products. Each product has an `id`, URL `slug`, `name`, display `title`, `description`, numeric `price`, integer `stock`, `category`, aggregate `rating` and `reviewCount`, an `images` URL array, and display metadata (`accent`, `featured`).

`reviews.json` stores individual reviews with `id`, `productId`, `customerName`, integer `rating` (1–5), `title`, `body`, `createdAt`, and `verified`. New reviews are validated by the API and update the matching product's aggregate rating.

`orders.json` stores generated orders with a unique mock `id`, normalized `customer` details, line-item product IDs/names/unit prices/quantities/line totals, server-calculated `total`, `currency`, `paymentStatus`, `orderStatus`, `channel`, timestamp, and optional customer note. Order prices and stock are always looked up by the API; clients cannot set their own order total or unit price.

## API

All responses are JSON. Invalid requests return `{ "error": "..." }` with an appropriate HTTP status.

| Method and path | Purpose |
| --- | --- |
| `GET /api/health` | Health check |
| `GET /api/products?q=&category=&sort=` | Search, category filter, and sort (`featured`, `price-asc`, `price-desc`, `rating`, `name`) |
| `GET /api/products/:slug` | Product detail |
| `GET /api/products/:id/reviews` | Reviews for a product |
| `POST /api/products/:id/reviews` | Add a validated review |
| `POST /api/orders` | Website checkout; server calculates totals, reserves stock, and creates a simulated-success order |
| `POST /api/integrations/orders` | Protected order intake for a WhatsApp-connected assistant |

Website checkout body:

```json
{
  "customer": {
    "name": "Alex Customer",
    "email": "alex@example.com",
    "phone": "+1 555 0100",
    "address": "123 Example Street, Example City"
  },
  "items": [
    { "productId": "quest-3-512", "quantity": 1 }
  ]
}
```

The assistant endpoint accepts the same body, optionally with a `customerNote`, and requires an `x-api-key` header. Product IDs must match the IDs in `products.json`; prices and availability are authoritative in the backend. Set a strong secret in the API process environment as `AI_ASSISTANT_API_KEY`. For local PowerShell testing:

```powershell
$env:AI_ASSISTANT_API_KEY = "use-a-long-random-secret"
npm run dev
```

Keep that value only in the trusted assistant/backend integration, never in React, browser storage, or a committed file. In production, store it in your hosting provider's secret manager, require HTTPS, and rotate it if exposed. If the key is unset, assistant intake returns `503`; a missing or invalid key returns `401`.

Example request from a trusted integration:

```http
POST /api/integrations/orders
Content-Type: application/json
x-api-key: <server-side-secret>
```

```json
{
  "customer": {
    "name": "Alex Customer",
    "email": "alex@example.com",
    "phone": "+1 555 0100",
    "address": "123 Example Street, Example City"
  },
  "items": [{ "productId": "quest-3-512", "quantity": 1 }],
  "customerNote": "Customer requested delivery updates by WhatsApp."
}
```

The response contains the created order, including its `META-<year>-<random>` mock ID, `paymentStatus: "simulated_success"`, `orderStatus: "received"`, and `channel: "whatsapp-assistant"`. This API does not send WhatsApp messages or process real payments.

## Automated AWS S3 Procedure for All 200 Product Images

The catalog ships with 200 unique verified product images (`products.json`) and two built-in scripts to migrate all 200 images into your own Amazon S3 bucket in minutes:

1. **Create an S3 Bucket** in the AWS Console (**S3 → Create bucket**), pick a globally unique name (e.g. `neon-store-assets-2026`), and select your region. Leave **Object Ownership** as **Bucket owner enforced** and enable encryption.
2. **Configure Public Read (or CloudFront OAC)**:
   - **Quick Demo (Public Read-Only Bucket):** Uncheck *Block all public access* (only for this image bucket), acknowledge, and add this **Bucket policy** (replace `YOUR_BUCKET_NAME`):
     ```json
     {
       "Version": "2012-10-17",
       "Statement": [
         {
           "Sid": "AllowPublicReadForProductImages",
           "Effect": "Allow",
           "Principal": "*",
           "Action": "s3:GetObject",
           "Resource": "arn:aws:s3:::YOUR_BUCKET_NAME/*"
         }
       ]
     }
     ```
   - **Production (Private Origin + CloudFront):** Keep Block Public Access ON, attach CloudFront Origin Access Control (OAC), and use your `https://<distribution>.cloudfront.net/products` URL in step 5.
3. **Download all 200 unique product images locally**:
   ```powershell
   cd "D:\5th Semester\NEON\e-commerce"
   npm run images:download
   ```
   This saves all 200 images into `e-commerce/s3-assets/<category-slug>/<product-slug>.<ext>` along with `s3-assets/manifest.json`.
4. **Upload the folder to S3** (using AWS CLI or drag-and-drop `s3-assets/*` into `products/` in the AWS Console):
   ```powershell
   aws s3 sync ./s3-assets s3://YOUR_BUCKET_NAME/products --exclude "manifest.json"
   ```
5. **Rewrite `products.json` to use your S3 / CloudFront URLs**:
   ```powershell
   npm run images:use-s3 -- https://YOUR_BUCKET_NAME.s3.YOUR_REGION.amazonaws.com/products
   ```
   This automatically backs up `server/data/products.json` to `server/data/products.backup.json` and updates all 200 products to point to your S3 objects. No server restart is needed because the API reads `products.json` per request.
