// ========================================
// ENHANCED DISCOUNT API ROUTES
// ========================================

import express from 'express';
import { prisma } from '../../prisma/db.js';

const router = express.Router();

// ========================================
// DISCOUNT CREATION AND MANAGEMENT
// ========================================

// Create volume discount code
router.post('/create-discount', async (req, res) => {
  // Set CORS headers
  res.set({
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Shopify-Shop',
    'Content-Type': 'application/json'
  });

  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    const {
      percentage,
      amount,
      cartToken,
      lineItems = [],
      customProducts = 0,
      loyaltyBonuses = 0,
      shopDomain
    } = req.body;

    // Validate input
    if (!percentage && !amount) {
      return res.status(400).json({
        success: false,
        error: 'Either percentage or amount is required'
      });
    }

    if (!shopDomain) {
      return res.status(400).json({
        success: false,
        error: 'Shop domain is required'
      });
    }

    // Generate unique discount code
    const timestamp = Date.now();
    const randomString = Math.random().toString(36).substring(2, 8).toUpperCase();
    const code = `QSTMZ_${randomString}_${timestamp}`.substring(0, 25);

    // Create price rule via Shopify Admin API
    const priceRuleData = {
      title: `Qstomize Volume Discount - ${code}`,
      target_type: 'line_item',
      target_selection: 'all',
      allocation_method: 'across',
      value_type: amount ? 'fixed_amount' : 'percentage',
      value: amount ? `-${amount}` : `-${percentage}`,
      customer_selection: 'all',
      once_per_customer: true,
      usage_limit: 1,
      starts_at: new Date().toISOString(),
      ends_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() // 24 hours
    };

    // Make API call to Shopify
    const shopifyResponse = await createShopifyDiscount(shopDomain, priceRuleData, code);

    if (!shopifyResponse.success) {
      throw new Error(shopifyResponse.error);
    }

    // Save to database
    const discountRecord = await prisma.discountCode.create({
      data: {
        code,
        priceRuleId: shopifyResponse.priceRuleId ? BigInt(shopifyResponse.priceRuleId) : null,
        discountId: shopifyResponse.discountId ? BigInt(shopifyResponse.discountId) : null,
        type: amount ? 'fixed_amount' : 'percentage',
        value: amount || percentage,
        description: `Volume discount with ${customProducts} custom products`,
        usageLimit: 1,
        usedCount: 0,
        startsAt: new Date(),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        isActive: true,
        cartData: {
          token: cartToken,
          lineItems,
          customProducts,
          loyaltyBonuses,
          totalDiscount: amount || 0,
          percentage: percentage || 0
        },
        customProducts
      }
    });

    // Log successful creation
    await prisma.appLog.create({
      data: {
        level: 'info',
        message: `Discount code created: ${code}`,
        context: {
          code,
          amount,
          percentage,
          customProducts,
          shopDomain
        }
      }
    });

    res.json({
      success: true,
      code: discountRecord.code,
      discount: {
        id: discountRecord.id,
        priceRuleId: discountRecord.priceRuleId?.toString(),
        amount: discountRecord.value,
        percentage: percentage || null
      },
      expiresAt: discountRecord.expiresAt,
      checkoutUrl: `https://${shopDomain}/checkout?discount=${code}`
    });

  } catch (error) {
    console.error('Create discount error:', error);

    // Log error
    await prisma.appLog.create({
      data: {
        level: 'error',
        message: 'Failed to create discount code',
        context: {
          error: error.message,
          stack: error.stack,
          body: req.body
        }
      }
    }).catch(console.error);

    res.status(500).json({
      success: false,
      error: error.message || 'Failed to create discount code'
    });
  }
});

// Get discount usage stats
router.get('/stats/:shopId?', async (req, res) => {
  try {
    const { shopId } = req.params;
    const { days = 30 } = req.query;

    const dateFrom = new Date();
    dateFrom.setDate(dateFrom.getDate() - parseInt(days));

    const whereClause = {
      createdAt: {
        gte: dateFrom
      }
    };

    if (shopId) {
      whereClause.shopId = shopId;
    }

    // Get discount statistics
    const stats = await prisma.discountCode.aggregate({
      where: whereClause,
      _count: {
        id: true
      },
      _sum: {
        value: true,
        usedCount: true,
        customProducts: true
      },
      _avg: {
        value: true
      }
    });

    // Get usage by day
    const dailyUsage = await prisma.discountCode.groupBy({
      by: ['createdAt'],
      where: whereClause,
      _count: {
        id: true
      },
      _sum: {
        value: true,
        customProducts: true
      }
    });

    res.json({
      success: true,
      stats: {
        totalDiscounts: stats._count.id,
        totalValue: stats._sum.value,
        totalUsed: stats._sum.usedCount,
        customProducts: stats._sum.customProducts,
        averageValue: stats._avg.value,
        dailyBreakdown: dailyUsage
      }
    });

  } catch (error) {
    console.error('Get discount stats error:', error);
    res.status(500).json({
      error: 'Failed to get discount statistics',
      message: error.message
    });
  }
});

// Validate discount code
router.get('/validate/:code', async (req, res) => {
  try {
    const { code } = req.params;

    const discount = await prisma.discountCode.findUnique({
      where: { code }
    });

    if (!discount) {
      return res.json({
        valid: false,
        reason: 'Discount code not found'
      });
    }

    const now = new Date();
    
    // Check if expired
    if (discount.expiresAt && now > discount.expiresAt) {
      return res.json({
        valid: false,
        reason: 'Discount code has expired'
      });
    }

    // Check if usage limit reached
    if (discount.usageLimit && discount.usedCount >= discount.usageLimit) {
      return res.json({
        valid: false,
        reason: 'Discount code usage limit reached'
      });
    }

    // Check if active
    if (!discount.isActive) {
      return res.json({
        valid: false,
        reason: 'Discount code is not active'
      });
    }

    res.json({
      valid: true,
      discount: {
        code: discount.code,
        type: discount.type,
        value: discount.value,
        description: discount.description,
        customProducts: discount.customProducts
      }
    });

  } catch (error) {
    console.error('Validate discount error:', error);
    res.status(500).json({
      error: 'Failed to validate discount code',
      message: error.message
    });
  }
});

// ========================================
// VOLUME PRICING RULES
// ========================================

// Get volume pricing rules for a product/variant
router.get('/volume-rules/:productId?/:variantId?', async (req, res) => {
  try {
    const { productId, variantId } = req.params;
    const { shopId } = req.query;

    let whereClause = {
      isActive: true
    };

    if (shopId) {
      whereClause.shopId = shopId;
    }

    if (variantId) {
      whereClause.OR = [
        { variantId: BigInt(variantId) },
        { productId: productId ? BigInt(productId) : null, variantId: null },
        { productId: null, variantId: null } // Global rules
      ];
    } else if (productId) {
      whereClause.OR = [
        { productId: BigInt(productId), variantId: null },
        { productId: null, variantId: null } // Global rules
      ];
    }

    const rules = await prisma.volumeRule.findMany({
      where: whereClause,
      orderBy: [
        { variantId: 'desc' }, // Variant-specific first
        { productId: 'desc' }, // Product-specific second
        { createdAt: 'desc' }  // Newest first
      ]
    });

    res.json({
      success: true,
      rules: rules.map(rule => ({
        id: rule.id,
        name: rule.name,
        productId: rule.productId?.toString(),
        variantId: rule.variantId?.toString(),
        tiers: rule.tiers,
        loyaltyMultiplier: rule.loyaltyMultiplier,
        customPricing: rule.customPricing
      }))
    });

  } catch (error) {
    console.error('Get volume rules error:', error);
    res.status(500).json({
      error: 'Failed to get volume rules',
      message: error.message
    });
  }
});

// Create or update volume pricing rule
router.post('/volume-rules', async (req, res) => {
  try {
    const {
      name,
      productId,
      variantId,
      tiers,
      loyaltyMultiplier,
      customPricing,
      shopId
    } = req.body;

    if (!name || !tiers || !Array.isArray(tiers)) {
      return res.status(400).json({
        error: 'Name and tiers array are required'
      });
    }

    // Validate tiers structure
    for (const tier of tiers) {
      if (!tier.min_quantity || (!tier.discount_value && !tier.price)) {
        return res.status(400).json({
          error: 'Each tier must have min_quantity and either discount_value or price'
        });
      }
    }

    const rule = await prisma.volumeRule.create({
      data: {
        name,
        shopId,
        productId: productId ? BigInt(productId) : null,
        variantId: variantId ? BigInt(variantId) : null,
        tiers,
        loyaltyMultiplier: loyaltyMultiplier || 1.0,
        customPricing,
        isActive: true
      }
    });

    res.json({
      success: true,
      rule: {
        id: rule.id,
        name: rule.name,
        productId: rule.productId?.toString(),
        variantId: rule.variantId?.toString(),
        tiers: rule.tiers,
        loyaltyMultiplier: rule.loyaltyMultiplier
      }
    });

  } catch (error) {
    console.error('Create volume rule error:', error);
    res.status(500).json({
      error: 'Failed to create volume rule',
      message: error.message
    });
  }
});

// ========================================
// HELPER FUNCTIONS
// ========================================

async function createShopifyDiscount(shopDomain, priceRuleData, code) {
  try {
    // This would normally use the Shopify Admin API
    // For now, we'll simulate the response
    
    // In a real implementation, you'd use:
    // const shopifyAPI = new ShopifyAPI(shopDomain, accessToken);
    // const priceRule = await shopifyAPI.createPriceRule(priceRuleData);
    // const discountCode = await shopifyAPI.createDiscountCode(priceRule.id, code);

    // Simulated response for development
    return {
      success: true,
      priceRuleId: Math.floor(Math.random() * 1000000000),
      discountId: Math.floor(Math.random() * 1000000000),
      code
    };

  } catch (error) {
    console.error('Shopify API Error:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

export default router;