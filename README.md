# Smart Boarding System by Kaptius

Employee registration with QR code, and a bus operator page to scan, board and track passengers (Lonavala - Mumbai).

## Run locally
    npm install
    npm start
Open http://localhost:3000/ (employee page: /passenger/, operator page: /operator/).
Requires Node.js 22.13 or newer. Camera scanning needs localhost or HTTPS.

## Deploy
This app needs a Node server, so GitHub Pages cannot run it. Deploy to Render:
New > Web Service > pick this repo > Build `npm install`, Start `npm start`, env `NODE_VERSION=22`
(or use the included render.yaml as a Blueprint).
