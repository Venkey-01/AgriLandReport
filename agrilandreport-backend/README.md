# Agriland Report Backend

Express backend with MongoDB and Google Earth Engine integration.

## Setup

1. Create MongoDB Cluster & get connection URI.
2. Create Google Earth Engine service account JSON key.
3. Place key in `/credentials/earthengine-key.json`.
4. Set `.env` variables for `MONGODB_URI` and `PORT`.
5. Run `npm install`.
6. Start server with `npm start`.

---

API:

- POST `/api/analyze`  
   Body: `{ "polygon": [[lat, lng], ...] }`  
   Returns: mean NDVI value and report ID.
