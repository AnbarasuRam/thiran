# Learning by Making

A mobile-first web app for Learning by Making: hands-on kits for children aged 7–11, live online sessions with the maker, and workshops at our farm in Coimbatore, Tamil Nadu.

## What's in the app

- **Home** – "Welcome to the future of education", the philosophy ("The ability is already there"), what sets us apart, the three paths compared (Wood, Knit, Clay), the farm section and Maker Circles.
- **Customize** – Wood desk kit configurator with a live drawing and running price. Knit and Clay show their draft plans and a sign-up.
- **Checkout** – order summary and delivery details (pay on delivery).
- **Orders** – order status: Placed → Cutting → Shipped → Delivered.
- **Build tracker** – branch-and-merge milestone checklist per child.

## Running it

It's a single static file. Open `index.html` in a browser, or serve the folder with any static host (GitHub Pages works).

## Prototype limits

- Orders and sign-ups are saved only in the browser's local storage; nothing is sent to a server.
- No payment is taken.
- Kit prices are samples. Edit the `PRICES` list near the top of the script in `index.html`.
- Knitting and clay steps are drafts pending expert review.
