# Asaan Karobar

**Automate Your Entire Business — From Customer Message to Doorstep Delivery.**

Built for **AWSome Build Hackathon 1.0 ("Karobar, Redefined.")**, **Asaan Karobar** is an all-in-one smart business ecosystem designed to help local businesses run without manual hassle. From taking orders on WhatsApp and the online store to managing stock, booking courier deliveries, generating AI marketing posts, and managing staff — everything works together automatically.

---

## How Asaan Karobar Automates Your Business

1. **Orders from WhatsApp & Online Store**
   - Customers can browse **200 products** priced in **Pakistani Rupees (Rs.)** on the online store (`e-commerce/`) or place orders directly through **WhatsApp** (including text and voice messages).

2. **Automatic Stock Management**
   - As soon as an order is confirmed, the store automatically deducts the ordered quantity from product stock.
   - If a customer cancels an order or completes a return, the stock is restored automatically.

3. **Order Confirmed & Sent to TCS Courier**
   - Once an order is placed, it is automatically sent to the **TCS Courier Management** portal (`tcs/`).
   - A unique **Tracking ID** is generated right away with status **Pending**, ready for dispatch.

4. **Live Delivery Tracking Until Delivered**
   - As the parcel moves through **Pending → Dispatched → In Transit → Delivered**, the TCS portal automatically updates the online store in real time.
   - Customers can track their order live on both the store and the TCS tracking page, as well as request cancellations, returns, or refunds.

5. **AI Marketing on Autopilot (Karobar Studio)**
   - **Karobar Studio** (`karobar-studio/`) automatically checks which products are performing best based on sales and customer reviews, selects from the **Top 10**, and uses AI to write ready-to-share social media headlines, captions, and hashtags.

6. **Smart Team Hiring & Face Attendance**
   - **Karobar People** (`karobar-hiring/`) scores incoming candidate CVs with AI, tracks employee training, and automatically onboards approved hires.
   - **Karobar Hazri** (`karobar-attendance/`) marks staff Check-In and Check-Out using live face recognition with duplicate-punch protection.

7. **One Complete Admin Website**
   - The **Admin Dashboard** (`admin-dashboard/`) brings the entire business into one control panel:
     - **Overview:** Total orders, revenue & profit in PKR, city-wise sales, and customer ratings
     - **Inventory:** Product catalog, stock levels, and low-stock alerts
     - **WhatsApp Orders:** Incoming customer orders and group integration
     - **Marketing:** Pending and published campaigns
     - **Staff Attendance & Hiring:** Daily staff presence, leave status, and candidate pipeline

---

## What's Inside (Project Structure)

| Folder | Module | Purpose |
| :--- | :--- | :--- |
| `admin-dashboard/` | **Asaan Karobar Admin** | Central management dashboard for overview, inventory, WhatsApp orders, marketing, attendance, and hiring |
| `e-commerce/` | **NEON Store** | Customer storefront with 200 products (Electronics & Audio, Stationery, Kitchen & Dining, Room Decor), cart, checkout, returns, and live tracking |
| `tcs/` | **TCS Courier Portal** | Simulated courier system to book shipments, update delivery statuses, and send live updates back to the store |
| `karobar-studio/` | **Karobar Studio** | AI marketing assistant that turns top-performing products into ready-to-post social media copy |
| `karobar-hiring/` | **Karobar People** | HR portal for AI CV screening, employee training, and onboarding |
| `karobar-attendance/` | **Karobar Hazri** | Webcam face recognition terminal for employee Check-In and Check-Out |

---

## Quick Start (Running Locally)

Each part of the ecosystem can be started independently:

```powershell
# 1. Online Store (Frontend + Backend)
cd ".\e-commerce"
npm install
npm run dev

# 2. TCS Courier System (Frontend + Backend)
cd ".\tcs"
npm install
npm run dev

# 3. Admin Website
cd ".\admin-dashboard"
npm install
npm run dev

# 4. Karobar Studio (AI Marketing)
cd ".\karobar-studio\backend"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000

cd ".\karobar-studio\frontend"
npm install
npm run dev

# 5. Karobar Hazri (Attendance) & Karobar People (Hiring)
powershell -ExecutionPolicy Bypass -File ".\karobar-attendance\start.ps1" -Port 8080
powershell -ExecutionPolicy Bypass -File ".\karobar-hiring\start.ps1" -Port 8081
```

### Local Port Guide
- **Admin Website:** `http://localhost:3000`
- **Online Store:** `http://localhost:5173`
- **TCS Courier Portal:** `http://localhost:5174`
- **Karobar Studio:** `http://localhost:5175`
- **Karobar Hazri (Attendance):** `http://localhost:8080`
- **Karobar People (Hiring):** `http://localhost:8081`

> **Note:** Keep `.env` files private (never upload API keys or cloud credentials to GitHub). Use each folder's `.env.example` as your setup template.
