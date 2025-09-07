const ShopifyAPI = require('../lib/shopify-api');

// CORS headers for browser requests
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Shopify-Shop',
  'Content-Type': 'application/json'
};

module.exports = async (req, res) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    res.status(200).setHeader('Access-Control-Allow-Origin', '*').end();
    return;
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // Get shop from header or use environment variable
    const shop = req.headers['x-shopify-shop'] || process.env.SHOPIFY_SHOP;
    const accessToken = process.env.SHOPIFY_ACCESS_TOKEN;

    if (!shop || !accessToken) {
      return res.status(400).json({
        error: 'Missing configuration. Please check your environment variables.'
      });
    }

    const {
      amount,           // Total discount amount in dollars
      percentage,       // Or percentage discount
      cartToken,        // Unique cart identifier
      lineItems         // Cart items with discount details
    } = req.body;

    // Validate input
    if (!percentage && !amount) {
      return res.status(400).json({
        error: 'Either percentage or amount is required'
      });
    }

    // Generate unique discount code
    const timestamp = Date.now();
    const randomString = Math.random().toString(36).substring(2, 8).toUpperCase();
    const code = `VOLUME_${randomString}_${timestamp}`.substring(0, 20);

    // Initialize Shopify API
    const shopifyAPI = new ShopifyAPI(shop, accessToken);

    // Create discount data
    const discountData = {
      code,
      title: `Volume Discount - ${code}`,
      percentage: percentage ? Math.round(percentage) : null,
      amount: amount ? amount.toFixed(2) : null,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() // 24 hours
    };

    console.log('Creating discount with data:', discountData);

    // Create price rule first
    const priceRule = await shopifyAPI.createPriceRule(discountData);
    console.log('Price rule created:', priceRule.id);

    // Then create discount code
    const discountCode = await shopifyAPI.createDiscountCode(priceRule.id, code);
    console.log('Discount code created:', discountCode.code);

    // Return success response
    res.status(200).json({
      success: true,
      code: discountCode.code,
      discount: {
        id: discountCode.id,
        priceRuleId: priceRule.id,
        amount: discountData.amount,
        percentage: discountData.percentage
      },
      expiresAt: discountData.expiresAt,
      checkoutUrl: `https://${shop}/checkout?discount=${code}`
    });

  } catch (error) {
    console.error('API Error:', error);

    // Send appropriate error response
    if (error.response?.status === 401) {
      res.status(401).json({
        success: false,
        error: 'Authentication failed. Please check your access token.'
      });
    } else if (error.response?.data?.errors) {
      res.status(400).json({
        success: false,
        error: error.response.data.errors
      });
    } else {
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to create discount code'
      });
    }
  }
};