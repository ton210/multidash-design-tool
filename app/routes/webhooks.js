// ========================================
// WEBHOOK HANDLERS
// ========================================

import express from 'express';
import { prisma } from '../../prisma/db.js';

const router = express.Router();

// Middleware to verify Shopify webhooks
const verifyShopifyWebhook = (req, res, next) => {
  // In production, verify the webhook signature here
  // For now, we'll skip verification
  next();
};

// ========================================
// BILLING WEBHOOKS
// ========================================

// App subscription update webhook
router.post('/subscriptions/update', verifyShopifyWebhook, async (req, res) => {
  try {
    const subscription = req.body;
    const shop = req.get('X-Shopify-Shop-Domain');
    
    const shopRecord = await prisma.shop.findFirst({
      where: { domain: shop }
    });
    
    if (shopRecord) {
      // Update subscription status
      await prisma.subscription.updateMany({
        where: {
          shopId: shopRecord.id,
          shopifySubscriptionId: BigInt(subscription.id)
        },
        data: {
          status: subscription.status.toLowerCase(),
          isActive: subscription.status === 'ACTIVE',
          currentPeriodEnd: subscription.current_period_end ? new Date(subscription.current_period_end) : null,
          updatedAt: new Date()
        }
      });
      
      // Log subscription update
      await prisma.appLog.create({
        data: {
          shopId: shopRecord.id,
          level: 'info',
          message: `Subscription updated: ${subscription.status}`,
          context: {
            subscriptionId: subscription.id,
            status: subscription.status,
            shop
          }
        }
      });
    }
    
    res.status(200).send('OK');
  } catch (error) {
    console.error('Subscription update webhook error:', error);
    res.status(500).send('Error');
  }
});

// App subscription cancelled webhook
router.post('/subscriptions/cancelled', verifyShopifyWebhook, async (req, res) => {
  try {
    const subscription = req.body;
    const shop = req.get('X-Shopify-Shop-Domain');
    
    const shopRecord = await prisma.shop.findFirst({
      where: { domain: shop }
    });
    
    if (shopRecord) {
      await prisma.subscription.updateMany({
        where: {
          shopId: shopRecord.id,
          shopifySubscriptionId: BigInt(subscription.id)
        },
        data: {
          status: 'cancelled',
          isActive: false,
          cancelledAt: new Date()
        }
      });
      
      // Log cancellation
      await prisma.appLog.create({
        data: {
          shopId: shopRecord.id,
          level: 'warn',
          message: `Subscription cancelled`,
          context: {
            subscriptionId: subscription.id,
            shop,
            reason: subscription.cancellation_reason
          }
        }
      });
    }
    
    res.status(200).send('OK');
  } catch (error) {
    console.error('Subscription cancel webhook error:', error);
    res.status(500).send('Error');
  }
});

// App uninstalled webhook
router.post('/app/uninstalled', verifyShopifyWebhook, async (req, res) => {
  try {
    const shop = req.get('X-Shopify-Shop-Domain');
    
    if (shop) {
      // Mark shop as inactive
      await prisma.shop.updateMany({
        where: { domain: shop },
        data: { isActive: false }
      });
      
      // Log uninstallation
      await prisma.appLog.create({
        data: {
          level: 'info',
          message: `App uninstalled from shop: ${shop}`,
          context: { shop, timestamp: new Date().toISOString() }
        }
      });
    }
    
    res.status(200).send('OK');
  } catch (error) {
    console.error('App uninstall webhook error:', error);
    res.status(500).send('Error');
  }
});

// Order created webhook
router.post('/orders/create', verifyShopifyWebhook, async (req, res) => {
  try {
    const order = req.body;
    const shop = req.get('X-Shopify-Shop-Domain');
    
    // Check if order contains custom designed products
    const hasCustomDesigns = order.line_items?.some(item => 
      item.properties?.some(prop => 
        prop.name.includes('Custom') || 
        prop.name.includes('Design') ||
        prop.name.includes('canvas-data')
      )
    );
    
    if (hasCustomDesigns) {
      // Store order in our database
      const shopRecord = await prisma.shop.findFirst({
        where: { domain: shop }
      });
      
      if (shopRecord) {
        const orderRecord = await prisma.order.create({
          data: {
            shopId: shopRecord.id,
            orderId: BigInt(order.id),
            orderNumber: order.order_number || order.name,
            customerId: order.customer?.id ? BigInt(order.customer.id) : null,
            customerEmail: order.customer?.email,
            status: order.financial_status === 'paid' ? 'processing' : 'pending',
            totalAmount: parseFloat(order.total_price)
          }
        });
        
        // Process line items with custom designs
        for (const lineItem of order.line_items) {
          if (lineItem.properties?.some(p => p.name.includes('canvas-data'))) {
            const canvasData = lineItem.properties.find(p => p.name.includes('canvas-data'))?.value;
            const previewUrl = lineItem.properties.find(p => p.name.includes('Your Creation'))?.value;
            
            await prisma.orderItem.create({
              data: {
                orderId: orderRecord.id,
                lineItemId: BigInt(lineItem.id),
                productId: BigInt(lineItem.product_id),
                variantId: BigInt(lineItem.variant_id),
                quantity: lineItem.quantity,
                price: parseFloat(lineItem.price),
                designData: canvasData ? JSON.parse(canvasData) : null,
                previewUrl,
                productionStatus: 'pending'
              }
            });
          }
        }
        
        // Log order creation
        await prisma.appLog.create({
          data: {
            shopId: shopRecord.id,
            level: 'info',
            message: `Custom design order created: ${order.order_number}`,
            context: {
              orderId: order.id,
              orderNumber: order.order_number,
              customDesignItems: order.line_items.filter(item => 
                item.properties?.some(p => p.name.includes('canvas-data'))
              ).length
            }
          }
        });
      }
    }
    
    res.status(200).send('OK');
  } catch (error) {
    console.error('Order create webhook error:', error);
    res.status(500).send('Error');
  }
});

// Order updated webhook
router.post('/orders/updated', verifyShopifyWebhook, async (req, res) => {
  try {
    const order = req.body;
    
    // Update order status in our database
    await prisma.order.updateMany({
      where: { orderId: BigInt(order.id) },
      data: {
        status: order.financial_status === 'paid' ? 'processing' : 'pending'
      }
    });
    
    res.status(200).send('OK');
  } catch (error) {
    console.error('Order update webhook error:', error);
    res.status(500).send('Error');
  }
});

// Order fulfilled webhook
router.post('/orders/fulfilled', verifyShopifyWebhook, async (req, res) => {
  try {
    const order = req.body;
    
    // Update order status to fulfilled
    await prisma.order.updateMany({
      where: { orderId: BigInt(order.id) },
      data: { status: 'fulfilled' }
    });
    
    // Update order items to shipped
    const orderRecord = await prisma.order.findFirst({
      where: { orderId: BigInt(order.id) },
      include: { items: true }
    });
    
    if (orderRecord) {
      await prisma.orderItem.updateMany({
        where: { orderId: orderRecord.id },
        data: { productionStatus: 'shipped' }
      });
    }
    
    res.status(200).send('OK');
  } catch (error) {
    console.error('Order fulfill webhook error:', error);
    res.status(500).send('Error');
  }
});

// Product updated webhook
router.post('/products/update', verifyShopifyWebhook, async (req, res) => {
  try {
    const product = req.body;
    const shop = req.get('X-Shopify-Shop-Domain');
    
    const shopRecord = await prisma.shop.findFirst({
      where: { domain: shop }
    });
    
    if (shopRecord) {
      // Update product in our database
      await prisma.product.updateMany({
        where: {
          productId: BigInt(product.id),
          shopId: shopRecord.id
        },
        data: {
          title: product.title,
          handle: product.handle
        }
      });
      
      // Update variants
      if (product.variants) {
        for (const variant of product.variants) {
          await prisma.productVariant.updateMany({
            where: { variantId: BigInt(variant.id) },
            data: {
              title: variant.title,
              sku: variant.sku,
              price: parseFloat(variant.price)
            }
          });
        }
      }
    }
    
    res.status(200).send('OK');
  } catch (error) {
    console.error('Product update webhook error:', error);
    res.status(500).send('Error');
  }
});

// Customer data request webhook (GDPR)
router.post('/customers/data_request', verifyShopifyWebhook, async (req, res) => {
  try {
    const request = req.body;
    const customerId = BigInt(request.customer.id);
    
    // Collect all data for this customer
    const customerData = await prisma.design.findMany({
      where: { customerId },
      select: {
        id: true,
        name: true,
        previewUrl: true,
        createdAt: true,
        updatedAt: true,
        product: {
          select: { title: true }
        }
      }
    });
    
    const orderData = await prisma.order.findMany({
      where: { customerId },
      include: {
        items: {
          select: {
            designData: true,
            previewUrl: true,
            productionStatus: true
          }
        }
      }
    });
    
    // In a real implementation, you would send this data to the customer
    // or store it for retrieval
    
    // Log the request
    await prisma.appLog.create({
      data: {
        level: 'info',
        message: `GDPR data request for customer ${customerId}`,
        context: {
          customerId: customerId.toString(),
          designCount: customerData.length,
          orderCount: orderData.length
        }
      }
    });
    
    res.status(200).send('OK');
  } catch (error) {
    console.error('Customer data request webhook error:', error);
    res.status(500).send('Error');
  }
});

// Customer redact webhook (GDPR)
router.post('/customers/redact', verifyShopifyWebhook, async (req, res) => {
  try {
    const request = req.body;
    const customerId = BigInt(request.customer.id);
    
    // Anonymize customer data
    await prisma.design.updateMany({
      where: { customerId },
      data: {
        customerId: null,
        customerEmail: null
      }
    });
    
    await prisma.order.updateMany({
      where: { customerId },
      data: {
        customerId: null,
        customerEmail: null
      }
    });
    
    // Log the redaction
    await prisma.appLog.create({
      data: {
        level: 'info',
        message: `GDPR data redacted for customer ${customerId}`,
        context: {
          customerId: customerId.toString(),
          timestamp: new Date().toISOString()
        }
      }
    });
    
    res.status(200).send('OK');
  } catch (error) {
    console.error('Customer redact webhook error:', error);
    res.status(500).send('Error');
  }
});

// Shop redact webhook (GDPR)
router.post('/shop/redact', verifyShopifyWebhook, async (req, res) => {
  try {
    const shop = req.get('X-Shopify-Shop-Domain');
    
    const shopRecord = await prisma.shop.findFirst({
      where: { domain: shop }
    });
    
    if (shopRecord) {
      // Delete all shop data (cascade will handle related records)
      await prisma.shop.delete({
        where: { id: shopRecord.id }
      });
      
      // Log the redaction
      await prisma.appLog.create({
        data: {
          level: 'info',
          message: `Shop data redacted: ${shop}`,
          context: { shop }
        }
      });
    }
    
    res.status(200).send('OK');
  } catch (error) {
    console.error('Shop redact webhook error:', error);
    res.status(500).send('Error');
  }
});

export default router;