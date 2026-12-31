# Poker Bank

Tracks buy-ins and rebuys for a home game, then works out who gives money to the banker and who gets paid.
It is a static app on a Cloudflare Worker. Games are saved in the browser that ran them; nothing is sent to a server.

    npm install
    npm run dev       # local server
    npm test          # settlement maths
    npm run deploy    # build and publish to Cloudflare

Change the Worker's name in `cloudflare.config.ts`. The maths is in `src/money.ts`, the screens in `src/main.tsx`.
