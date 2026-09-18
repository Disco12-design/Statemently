const { onRequest } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const express = require("express");
const cors = require("cors");

initializeApp();

const app = express();
app.use(cors({ origin: true }));
app.use(express.json());


app.get("/test", (req, res) => {
  res.json({
    success: true,
    message: "Statemently Cloud Function is working!"
  });
});

app.post("/test", (req, res) => {
  res.json({
    success: true,
    received: req.body
  });
});

exports.api = onRequest(app);


if (require.main === module) {
  const PORT = process.env.PORT || 5001;
  app.listen(PORT, () => {
    console.log(`Local test server running at http://localhost:${PORT}`);
    console.log(`Try: http://localhost:${PORT}/test`);
  });
}