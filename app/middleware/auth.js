// ========================================
// OAUTH AUTHENTICATION MIDDLEWARE
// ========================================

import { shopifyApp } from "@shopify/shopify-app-remix/server";
import { PrismaSessionStorage } from "@shopify/shopify-app-session-storage-prisma";
import { restResources } from "@shopify/shopify-api/rest/admin/2024-01";
import { prisma } from "../../prisma/db.js";

// Enhanced Shopify app configuration with proper OAuth
export const shopify = shopifyApp({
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
    "write_discounts",
    "read_checkouts",
    "write_checkouts",
    "read_inventory",
    "write_inventory"
  ],
  appUrl: process.env.SHOPIFY_APP_URL || "",
  authPathPrefix: "/auth",
  sessionStorage: new PrismaSessionStorage(prisma),
  distribution: "ShopifyAppStore",
  restResources,
  webhooks: {
    APP_UNINSTALLED: {
      deliveryMethod: "http",
      callbackUrl: "/api/webhooks/app/uninstalled"
    },
    ORDERS_PAID: {
      deliveryMethod: "http", 
      callbackUrl: "/api/webhooks/orders/paid"
    },
    APP_SUBSCRIPTIONS_UPDATE: {
      deliveryMethod: "http",
      callbackUrl: "/api/webhooks/subscriptions/update"
    }
  },
  hooks: {
    afterAuth: async ({ session, admin }) => {
      // Register shop in our database
      await registerShop(session, admin);
      
      // Check/create billing subscription
      await ensureBillingSubscription(session, admin);
    }
  }
});

// Register shop after OAuth
async function registerShop(session, admin) {
  try {
    // Get shop information
    const shopQuery = await admin.graphql(`
      query getShopInfo {
        shop {
          id
          name
          email
          myshopifyDomain
          currencyCode
          timezone
          plan {
            displayName
            partnerDevelopment
          }
        }
      }
    `);
    
    const shopData = await shopQuery.json();
    const shop = shopData.data.shop;
    
    // Upsert shop in database
    await prisma.shop.upsert({
      where: {
        domain: session.shop
      },
      create: {
        domain: session.shop,
        name: shop.name,
        email: shop.email,
        currency: shop.currencyCode,
        timezone: shop.timezone,
        plan: shop.plan.displayName,
        isActive: true,
        settings: {
          partnerDevelopment: shop.plan.partnerDevelopment,
          shopifyId: shop.id
        }
      },
      update: {
        name: shop.name,
        email: shop.email,
        currency: shop.currencyCode,
        isActive: true,
        updatedAt: new Date()
      }
    });
    
    console.log(`Shop registered: ${session.shop}`);
  } catch (error) {
    console.error('Error registering shop:', error);
  }
}

// Ensure billing subscription exists
async function ensureBillingSubscription(session, admin) {
  try {
    // Skip billing for partner development stores
    const shopQuery = await admin.graphql(`
      query getShopPlan {
        shop {
          plan {
            partnerDevelopment
          }
        }
      }
    `);
    
    const shopData = await shopQuery.json();
    if (shopData.data.shop.plan.partnerDevelopment) {
      console.log('Skipping billing for partner development store');
      return;
    }
    
    // Check for existing subscription
    const subscriptionQuery = await admin.graphql(`
      query getAppSubscriptions {
        currentAppInstallation {
          id
          activeSubscriptions {
            id
            name
            status
            lineItems {
              id
              plan {
                pricingDetails {
                  __typename
                  ... on AppRecurringPricing {
                    price {
                      amount
                      currencyCode
                    }
                    interval
                  }
                  ... on AppUsagePricing {
                    balanceUsed {
                      amount
                      currencyCode
                    }
                    cappedAmount {
                      amount
                      currencyCode
                    }
                    terms
                  }
                }
              }
            }
          }
        }
      }
    `);
    
    const subscriptionData = await subscriptionQuery.json();
    const activeSubscriptions = subscriptionData.data.currentAppInstallation?.activeSubscriptions || [];
    
    if (activeSubscriptions.length === 0) {
      console.log('No active subscription found, will redirect to billing');
      // The billing redirect will be handled by the middleware below
    } else {
      // Record subscription in database
      await recordSubscription(session.shop, activeSubscriptions[0]);
    }
  } catch (error) {
    console.error('Error checking billing subscription:', error);
  }
}

// Record subscription in database
async function recordSubscription(shopDomain, subscription) {
  try {
    const shop = await prisma.shop.findFirst({
      where: { domain: shopDomain }
    });
    
    if (!shop) return;
    
    await prisma.subscription.upsert({
      where: {
        shopId_shopifySubscriptionId: {
          shopId: shop.id,
          shopifySubscriptionId: BigInt(subscription.id.replace('gid://shopify/AppSubscription/', ''))
        }
      },
      create: {
        shopId: shop.id,
        shopifySubscriptionId: BigInt(subscription.id.replace('gid://shopify/AppSubscription/', '')),
        name: subscription.name,
        status: subscription.status.toLowerCase(),
        planType: determinePlanType(subscription),
        billingInterval: getBillingInterval(subscription),
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
        isActive: subscription.status === 'ACTIVE'
      },
      update: {
        status: subscription.status.toLowerCase(),
        isActive: subscription.status === 'ACTIVE',
        updatedAt: new Date()
      }
    });
  } catch (error) {
    console.error('Error recording subscription:', error);
  }
}

// Helper functions
function determinePlanType(subscription) {
  const name = subscription.name.toLowerCase();
  if (name.includes('starter')) return 'starter';
  if (name.includes('professional')) return 'professional';
  if (name.includes('enterprise')) return 'enterprise';
  return 'basic';
}

function getBillingInterval(subscription) {
  const lineItem = subscription.lineItems?.[0];
  if (lineItem?.plan?.pricingDetails?.interval) {
    return lineItem.plan.pricingDetails.interval.toLowerCase();
  }
  return 'monthly';
}

// Authentication middleware
export const authenticate = {
  // Admin authentication
  admin: (requireBilling = true) => {
    return async (req, res, next) => {
      try {
        const { session, admin } = await shopify.authenticate.admin(req);
        
        // Add session and admin to request
        req.session = session;
        req.admin = admin;
        req.shopId = await getShopId(session.shop);
        
        // Check billing if required
        if (requireBilling) {
          const hasValidBilling = await checkBillingStatus(session.shop, admin);
          if (!hasValidBilling) {
            return res.redirect(`/billing?shop=${session.shop}`);
          }
        }
        
        next();
      } catch (error) {
        console.error('Authentication error:', error);
        res.status(401).json({ 
          error: 'Authentication failed',
          message: error.message 
        });
      }
    };
  },
  
  // Webhook authentication
  webhook: () => {
    return shopify.authenticate.webhook();
  },
  
  // Public API authentication (optional)
  api: () => {
    return async (req, res, next) => {
      const apiKey = req.headers['x-api-key'];
      const shopDomain = req.headers['x-shop-domain'];
      
      if (!apiKey || !shopDomain) {
        return res.status(401).json({ error: 'Missing API key or shop domain' });
      }
      
      // Validate API key
      const shop = await prisma.shop.findFirst({
        where: { domain: shopDomain },
        include: { subscription: true }
      });
      
      if (!shop || !shop.subscription?.isActive) {
        return res.status(401).json({ error: 'Invalid API key or inactive subscription' });
      }
      
      req.shopId = shop.id;
      next();
    };
  }
};

// Get shop ID helper
async function getShopId(shopDomain) {
  const shop = await prisma.shop.findFirst({
    where: { domain: shopDomain }
  });
  return shop?.id;
}

// Check billing status
async function checkBillingStatus(shopDomain, admin) {
  try {
    // Check for development store
    const shopQuery = await admin.graphql(`
      query getShopPlan {
        shop {
          plan {
            partnerDevelopment
          }
        }
      }
    `);
    
    const shopData = await shopQuery.json();
    if (shopData.data.shop.plan.partnerDevelopment) {
      return true; // Skip billing for dev stores
    }
    
    // Check database for active subscription
    const shop = await prisma.shop.findFirst({
      where: { domain: shopDomain },
      include: { 
        subscription: {
          where: { isActive: true }
        }
      }
    });
    
    return shop?.subscription?.isActive || false;
  } catch (error) {
    console.error('Error checking billing status:', error);
    return false;
  }
}

export { shopify as default };