# Smart Inventory Management System

React and Vite frontend for the Smart Inventory Management System. It uses Bootstrap 5, Bootstrap Icons, and Axios to communicate with the Spring Boot API.

## Run locally

```sh
npm install
npm run dev
```

By default, API requests use `http://localhost:8080/api`. Set `VITE_API_BASE_URL` in a local `.env` file to override this value. The backend must allow requests from the Vite development origin (normally `http://localhost:5173`).

## Build

```sh
npm run build
npm run lint
```

The Monthly Reports page filters the full stock transaction history returned by `GET /stock/transactions` in the browser. Monthly opening and closing balances are derived from current product quantities and the available transaction history; accurate historical balances require complete transaction history from the backend.
