# Neon Stage: 3D Concert Ticket Booking (v2)

A 3D concert booking app for a 5,000-seat venue with three levels and seats around the stage.

## Features

- 5,000 seats: ground floor (pit, gold, silver rear, stage-side seats), 1st floor balcony and boxes, 2nd floor upper tier and sides
- Interactive 3D venue: drag to orbit, scroll to zoom, hover for seat details, click to select (up to 8 seats)
- **Seat view**: see the stage exactly as it looks from a selected seat. Drag to look around, scroll to zoom in or out, and use ‹ › to move between your selected seats
- Checkout, ticket page with barcode, My Tickets with cancel
- Responsive for desktop and mobile

## How to run

Open a terminal in the folder that contains `index.html` and run:

```bash
python -m http.server 8000
```

Then open **http://localhost:8000** in your browser.

Do not double-click `index.html`. The app needs a local server. An internet connection is needed for Three.js.

## Project structure

```
neon-stage-tickets-v2/
├── index.html
├── css/
│   ├── styles.css    # Base theme
│   └── venue.css     # Map, tooltip, seat view styles
├── js/
│   ├── data.js       # Events, 5,000-seat layout, prices, pre-sold seats
│   ├── seatmap.js    # 3D venue, seat view camera
│   └── app.js        # Pages, selection, checkout, tickets
└── README.md
```

## Customizing

- Section prices, row counts, and seats per row: edit `SECTIONS` in `js/data.js`. The seat total updates automatically.
- Events: edit `EVENTS` in `js/data.js`.
- Payment is simulated. Replace `handlePay` in `js/app.js` with a real gateway and a backend before going live.
