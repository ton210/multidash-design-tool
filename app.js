import { join } from "path";
import { readFileSync } from "fs";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { shopifyApp, DeliveryMethod } from "@shopify/shopify-app-remix/server";
import { PrismaSessionStorage } from "@shopify/shopify-app-session-storage-prisma";
import { restResources } from "@shopify/shopify-api/rest/admin/2024-01";

import { prisma } from "./prisma/db.js";
import designRoutes from "./app/routes/design.js";
import webhookRoutes from "./app/routes/webhooks.js";
import discountRoutes from "./app/routes/discounts.js";

dotenv.config();

const DB_PATH = `${process.cwd()}/prisma/dev.sqlite`;

const shopify = shopifyApp({
  apiKey: process.env.SHOPIFY_API_KEY,
  apiSecretKey: process.env.SHOPIFY_API_SECRET || "",
  apiVersion: "2024-01",
  scopes: process.env.SCOPES?.split(",") || [
    "read_products",
    "write_products", 
    "read_orders",
    "write_orders",
    "read_customers",
    "write_customers",
    "read_files",
    "write_files",
    "read_discounts",
    "write_discounts"
  ],
  appUrl: process.env.SHOPIFY_APP_URL || "",
  authPathPrefix: "/auth",
  sessionStorage: new PrismaSessionStorage(prisma),
  distribution: "ShopifyAppStore",
  restResources,
  webhooks: {
    APP_UNINSTALLED: {
      deliveryMethod: DeliveryMethod.Http,
      callbackUrl: "/api/webhooks"
    }
  }
});

const app = express();

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Static files
app.use('/assets', express.static(join(process.cwd(), 'public/assets')));
app.use('/images', express.static(join(process.cwd(), 'public/images')));

// Shopify auth middleware
app.use(shopify.cspHeaders());

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API Routes
app.use('/api/design', designRoutes);
app.use('/api/webhooks', webhookRoutes);
app.use('/api/discounts', discountRoutes);

// Shopify auth routes
app.get(shopify.config.auth.path, shopify.auth.begin());
app.get(
  shopify.config.auth.callbackPath,
  shopify.auth.callback(),
  shopify.redirectToShopifyOrAppRoot()
);

// Main app route
app.get('/', shopify.authenticate.admin(), async (req, res) => {
  const { admin, session } = await shopify.authenticate.admin(req);
  
  const response = await admin.graphql(`
    #graphql
    query getShopInfo {
      shop {
        name
        url
        myshopifyDomain
        plan {
          displayName
        }
      }
    }
  `);

  const shop = await response.json();
  
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Qstomize Design App</title>
      <style>
        body { 
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
          padding: 2rem;
          max-width: 1200px;
          margin: 0 auto;
          background: #f8fafc;
        }
        .header {
          background: #1e3a8a;
          color: white;
          padding: 2rem;
          border-radius: 12px;
          margin-bottom: 2rem;
          text-align: center;
        }
        .card {
          background: white;
          padding: 1.5rem;
          border-radius: 8px;
          margin-bottom: 1rem;
          box-shadow: 0 1px 3px rgba(0,0,0,0.1);
        }
        .btn {
          background: #1e3a8a;
          color: white;
          padding: 0.75rem 1.5rem;
          border: none;
          border-radius: 6px;
          cursor: pointer;
          text-decoration: none;
          display: inline-block;
          font-weight: 600;
        }
        .btn:hover { background: #0f172a; }
        .features {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
          gap: 1rem;
          margin: 2rem 0;
        }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>🎨 Qstomize Design App</h1>
        <p>Comprehensive Product Design Tool for ${shop.data.shop.name}</p>
      </div>
      
      <div class="features">
        <div class="card">
          <h3>🖌️ Design Tools</h3>
          <p>Advanced canvas with layers, text effects, image editing, and templates</p>
          <a href="/design-editor" class="btn">Launch Designer</a>
        </div>
        
        <div class="card">
          <h3>💰 Bulk Pricing</h3>
          <p>Automatic volume discounts and tier-based pricing</p>
          <a href="/pricing-setup" class="btn">Configure Pricing</a>
        </div>
        
        <div class="card">
          <h3>📱 Mobile Ready</h3>
          <p>Fully responsive design tool optimized for all devices</p>
        </div>
        
        <div class="card">
          <h3>☁️ Cloud Storage</h3>
          <p>Designs saved to Cloudinary for fast loading</p>
        </div>
      </div>
      
      <div class="card">
        <h3>Shop Information</h3>
        <p><strong>Shop:</strong> ${shop.data.shop.name}</p>
        <p><strong>Domain:</strong> ${shop.data.shop.myshopifyDomain}</p>
        <p><strong>Plan:</strong> ${shop.data.shop.plan.displayName}</p>
      </div>
      
      <script>
        console.log('Qstomize Design App initialized for:', '${shop.data.shop.name}');
      </script>
    </body>
    </html>
  `);
});

// Error handling
app.use((err, req, res, next) => {
  console.error('App error:', err);
  res.status(500).json({ 
    error: 'Internal server error',
    message: err.message,
    timestamp: new Date().toISOString()
  });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`🚀 Qstomize Design App running on port ${PORT}`);
  console.log(`📱 App URL: ${process.env.SHOPIFY_APP_URL || `http://localhost:${PORT}`}`);
});

export default app;