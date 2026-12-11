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

## Manually host product images on Amazon S3

Only upload product images that you have permission to use. The storefront only needs image URLs; it does not need AWS SDK credentials or access to the bucket.

1. In the AWS Console, open **S3 → Create bucket**. Choose a globally unique bucket name and the region closest to your customers. Leave **Object Ownership** as **Bucket owner enforced** (ACLs disabled), enable encryption, and keep versioning on if you want to recover replaced images.
2. Choose the access model:
   - **Public product imagery:** Product photos are intentionally public. In the bucket's **Block Public Access** settings, disable the bucket-level block that prevents public bucket policies (only for this image-only bucket), acknowledge the warning, and add the read-only policy below. Keep uploads private; do not make the bucket writable by the public. Check organization/account-level Block Public Access settings if AWS prevents the policy.
   - **Private origin (recommended for production):** Keep all public access blocked and serve images through CloudFront with Origin Access Control (OAC). Grant `s3:GetObject` to the CloudFront distribution only. Put the CloudFront image URLs in product records. If access must be user-restricted, have a backend issue short-lived presigned URLs; never put AWS keys in the browser.
3. For public images, open **Permissions → Bucket policy** and replace `YOUR_BUCKET_NAME` with the bucket name:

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

   This grants read access only to objects, not upload, delete, or bucket-list permissions. Do not store customer/order data in this public bucket.
4. Open **Objects → Upload**, select your optimized WebP/JPEG product photos, and upload them. Use descriptive, stable filenames such as `quest-3-512/front.webp`. An authorized AWS Console user or an IAM principal with least-privilege `s3:PutObject` permission can upload; do not create or distribute root-user access keys.
5. Copy each object's **Object URL** (public bucket), or use its CloudFront URL (private origin). Open the URL in a private browser window to verify access. For public images the URL usually looks like `https://YOUR_BUCKET_NAME.s3.YOUR_REGION.amazonaws.com/quest-3-512/front.webp`.
6. Edit that product's `images` array in `server/data/products.json`, replacing the demo URL:

   ```json
   "images": [
     "https://YOUR_BUCKET_NAME.s3.YOUR_REGION.amazonaws.com/quest-3-512/front.webp"
   ]
   ```

   Keep URLs valid JSON strings and use the CDN hostname instead for CloudFront. Restarting is not needed; the API reads the JSON file per request. For private, expiring presigned URLs, generate them on the backend when returning products rather than saving short-lived links in JSON.

Cross-origin resource sharing is not needed just to show an image in an `<img>` element. If you later need browser canvas access or direct browser uploads, configure a narrow bucket CORS policy for your actual site origin and only the methods/headers you need; CORS is not an access-control substitute.
