const express = require("express");
const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);
const bodyParser = require("body-parser");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

const ordersFile = path.join(__dirname, "orders.json");

// Stripe Webhook braucht raw body
app.post("/webhook", bodyParser.raw({ type: "application/json" }), (req, res) => {
  const sig = req.headers["stripe-signature"];
  let event;

  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    console.error("Webhook signature verification failed:", err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    const successUrl = session.success_url || "";
    const customerEmail =
      session.customer_details?.email || session.customer_email || "";

    let product = "unknown";
    if (successUrl.includes("type=bot")) product = "bot";
    if (successUrl.includes("type=xau")) product = "xau";
    if (successUrl.includes("type=risk")) product = "risk";

    const order = {
      sessionId: session.id,
      customerEmail,
      product,
      paymentStatus: session.payment_status,
      createdAt: new Date().toISOString(),
    };

    let orders = [];
    if (fs.existsSync(ordersFile)) {
      orders = JSON.parse(fs.readFileSync(ordersFile, "utf8"));
    }
    orders.push(order);
    fs.writeFileSync(ordersFile, JSON.stringify(orders, null, 2));

    console.log("Neue Bestellung gespeichert:", order);
  }

  res.json({ received: true });
});

// normale Middleware erst NACH dem Webhook
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Website-Dateien ausliefern
app.use(express.static(__dirname));
app.use("/public", express.static(path.join(__dirname, "public")));

// Startseite
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// Success-Seite
app.get("/success.html", (req, res) => {
  const { type } = req.query;

  let title = "Danke für deinen Kauf";
  let text = "Dein Produkt wird freigeschaltet.";
  let downloadLink = "";

  if (type === "bot") {
    title = "Kytrion Bot freigeschaltet";
    text = "Hier ist dein Kytrion Bot.";
    downloadLink = "/public/downloads/kytrion-bot.zip";
  }

  if (type === "xau") {
    title = "XAUUSD Bot freigeschaltet";
    text = "Hier ist dein XAUUSD Bot.";
    downloadLink = "/public/downloads/xauusd-bot.zip";
  }

  if (type === "risk") {
    title = "Risk Management gekauft";
    text = "Hier ist dein Risk Management Produkt.";
    downloadLink = "/public/downloads/risk-management.pdf";
  }

  res.send(`
    <!doctype html>
    <html lang="de">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>${title}</title>
      <style>
        body {
          margin: 0;
          font-family: Arial, sans-serif;
          background: #050505;
          color: white;
          min-height: 100vh;
          display: grid;
          place-items: center;
          padding: 20px;
        }
        .box {
          width: 100%;
          max-width: 640px;
          padding: 32px;
          border-radius: 20px;
          background: rgba(255,255,255,0.05);
          border: 1px solid rgba(255,255,255,0.1);
          text-align: center;
        }
        .btn {
          display: inline-block;
          margin-top: 18px;
          padding: 14px 22px;
          border-radius: 12px;
          background: white;
          color: black;
          text-decoration: none;
          font-weight: bold;
        }
      </style>
    </head>
    <body>
      <div class="box">
        <h1>${title}</h1>
        <p>${text}</p>
        ${downloadLink ? `<a class="btn" href="${downloadLink}" download>Produkt herunterladen</a>` : ""}
      </div>
    </body>
    </html>
  `);
});

app.listen(PORT, () => {
  console.log("Server läuft auf Port " + PORT);
});