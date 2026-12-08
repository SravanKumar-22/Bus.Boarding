# Smart Boarding System by Kaptius

Employees register and get a QR code. Coordinators scan, board, drop and track passengers (Lonavala - Mumbai).

## Links
- Employees: `https://<your-site>/passenger/` (opening the plain site address also goes here)
- Coordinators: `https://<your-site>/c/<COORDINATOR_PATH>/` (private link; home page with both pages)

Keep the coordinator link private. Anyone who has it can use the coordinator page.

## Run locally
    npm install
    COORDINATOR_PATH=choose-a-long-random-text npm start
The start-up log prints both links. If COORDINATOR_PATH is not set, a random one is generated and changes on every restart.
COORDINATOR_PATH must be 16+ characters: letters, numbers, - or _. Requires Node.js 22.13 or newer.

## Data
Stored in the file `attendance.db` (SQLite) in the project folder. To clear it, stop the server and delete
`attendance.db`, `attendance.db-shm` and `attendance.db-wal`, or use "Delete all records" on the coordinator page.

## Deploy (Render)
Build `npm install`, Start `npm start`, env `NODE_VERSION=22` and `COORDINATOR_PATH=<your private text>`.
