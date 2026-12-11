# TCS Courier Management — Design System

## 1. Overall Theme

Follow the same visual identity as the existing e-commerce website.

- Primary background: `#0C0C0C`
- Secondary background: `#FFFFFF`
- Primary text: `#D7E2EA`
- Dark text: `#0C0C0C`
- Heading gradient: `linear-gradient(180deg, #646973 0%, #BBCCD7 100%)`
- Font: Kanit (Google Fonts, weights 300–900)
- Border color: `#D7E2EA`
- Rounded corners: 24px–50px for major sections and cards.
- Buttons: Rounded pill style.
- Accent: Use the same purple gradient button style as the existing website where appropriate.

## 2. Visual Direction

Create a modern, premium courier management dashboard. It should feel like part of the same product ecosystem as the e-commerce website.

Use:
- Large uppercase gradient headings.
- Bold typography.
- Minimal layouts with generous spacing.
- Smooth Framer Motion animations.
- Subtle hover effects.
- Clean status indicators.
- Responsive layouts for mobile, tablet and desktop.

Avoid:
- Generic admin dashboard templates.
- Excessive colors.
- Unnecessary gradients.
- Overcrowded tables and cards.

## 3. Main Layout

### Navbar
- TCS Courier logo/text.
- Dashboard
- Shipments
- Tracking
- Settings
- Admin profile.

### Dashboard
Display summary cards:
- Total Shipments
- Pending
- Dispatched
- In Transit
- Delivered

Include:
- Recent shipments table.
- Shipment status overview.
- Recent activity section.

### Shipments Page

Display all shipments in a searchable and filterable table.

Columns:
- Tracking ID
- Order ID
- Customer Name
- Destination
- Shipment Date
- Delivery Status
- Actions

### Shipment Details

Show:
- Tracking ID
- Related Order ID
- Customer information
- Delivery address
- Ordered products
- Total amount
- Shipment timeline.

### Tracking Page

Provide a tracking ID search field.

Show a visual delivery timeline:

1. Pending
2. Dispatched
3. In Transit
4. Delivered

Highlight the current status and show timestamps for completed stages.

## 4. Responsive Design

Use mobile-first layouts and Tailwind CSS breakpoints.

Maintain consistent typography, spacing, rounded corners and visual identity across all pages.

## 5. Technical Stack

- React
- TypeScript
- Tailwind CSS
- Framer Motion
- Lucide React

The backend should expose REST APIs for shipment creation, tracking and status updates.