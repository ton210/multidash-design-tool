const axios = require('axios');

class ShopifyAPI {
  constructor(shop, accessToken) {
    this.shop = shop;
    this.accessToken = accessToken;
    this.apiVersion = '2024-01';
    this.baseURL = `https://${shop}/admin/api/${this.apiVersion}`;
  }

  async createPriceRule(discountData) {
    try {
      const priceRule = {
        title: discountData.title,
        target_type: "line_item",
        target_selection: "all",
        allocation_method: "across",
        value_type: discountData.amount ? "fixed_amount" : "percentage",
        value: discountData.amount ? `-${discountData.amount}` : `-${discountData.percentage}`,
        customer_selection: "all",
        once_per_customer: true,
        usage_limit: 1,
        starts_at: new Date().toISOString(),
        ends_at: discountData.expiresAt
      };

      const response = await axios.post(
        `${this.baseURL}/price_rules.json`,
        { price_rule: priceRule },
        {
          headers: {
            'X-Shopify-Access-Token': this.accessToken,
            'Content-Type': 'application/json'
          }
        }
      );

      return response.data.price_rule;
    } catch (error) {
      console.error('Error creating price rule:', error.response?.data || error.message);
      throw error;
    }
  }

  async createDiscountCode(priceRuleId, code) {
    try {
      const response = await axios.post(
        `${this.baseURL}/price_rules/${priceRuleId}/discount_codes.json`,
        {
          discount_code: {
            code: code
          }
        },
        {
          headers: {
            'X-Shopify-Access-Token': this.accessToken,
            'Content-Type': 'application/json'
          }
        }
      );

      return response.data.discount_code;
    } catch (error) {
      console.error('Error creating discount code:', error.response?.data || error.message);
      throw error;
    }
  }
}

module.exports = ShopifyAPI;