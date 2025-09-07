// ========================================
// ENHANCED VOLUME DISCOUNT CALCULATOR WITH DESIGN TOOL INTEGRATION
// ========================================

class VolumeDiscountCalculator {
  constructor() {
    this.apiUrl = process.env.DISCOUNT_API_URL || 'https://shopify-automatic-discounts.vercel.app';
    this.cart = null;
    this.totalDiscount = 0;
    this.discountDetails = [];
    this.discountCode = null;
    this.designToolIntegration = null;
    
    // Enhanced features
    this.volumeTiers = new Map();
    this.customProductPricing = new Map();
    this.bulkOrderRules = [];
    this.loyaltyMultipliers = new Map();
    
    // Event system
    this.callbacks = {
      onDiscountCalculated: [],
      onPriceUpdated: [],
      onTierChanged: []
    };
  }

  async init() {
    await this.fetchCart();
    await this.loadVolumeRules();
    this.calculateTotalDiscount();
    this.setupDesignToolIntegration();
    
    if (this.totalDiscount > 0) {
      this.updateCartDisplay();
      this.addCheckoutButton();
      this.notifyCallbacks('onDiscountCalculated', {
        totalDiscount: this.totalDiscount,
        details: this.discountDetails
      });
    }
    
    this.setupEventListeners();
  }

  // Event system methods
  on(event, callback) {
    if (this.callbacks[event]) {
      this.callbacks[event].push(callback);
    }
  }

  off(event, callback) {
    if (this.callbacks[event]) {
      const index = this.callbacks[event].indexOf(callback);
      if (index > -1) {
        this.callbacks[event].splice(index, 1);
      }
    }
  }

  notifyCallbacks(event, data) {
    if (this.callbacks[event]) {
      this.callbacks[event].forEach(callback => callback(data));
    }
  }

  async fetchCart() {
    try {
      const response = await fetch('/cart.js');
      this.cart = await response.json();
    } catch (error) {
      console.error('Failed to fetch cart:', error);
      this.cart = { items: [], total_price: 0 };
    }
  }

  async loadVolumeRules() {
    try {
      // Load volume rules from Shopify metafields or API
      const response = await fetch(`${this.apiUrl}/api/volume-rules`, {
        headers: {
          'X-Shopify-Shop': window.Shopify?.shop || window.location.hostname
        }
      });
      
      if (response.ok) {
        const rules = await response.json();
        this.processVolumeRules(rules);
      }
    } catch (error) {
      console.warn('Failed to load volume rules:', error);
      // Fallback to cart item metafields
      this.loadRulesFromCart();
    }
  }

  processVolumeRules(rules) {
    rules.forEach(rule => {
      if (rule.product_id || rule.variant_id) {
        const key = rule.variant_id || `product_${rule.product_id}`;
        this.volumeTiers.set(key, rule.tiers);
        
        if (rule.loyalty_multiplier) {
          this.loyaltyMultipliers.set(key, rule.loyalty_multiplier);
        }
      }
    });
  }

  loadRulesFromCart() {
    this.cart.items.forEach(item => {
      if (item.properties && item.properties._volume_tiers) {
        try {
          const tiers = JSON.parse(item.properties._volume_tiers);
          this.volumeTiers.set(item.variant_id.toString(), tiers);
        } catch (e) {
          console.error('Failed to parse volume tiers:', e);
        }
      }
    });
  }

  calculateTotalDiscount() {
    this.totalDiscount = 0;
    this.discountDetails = [];

    this.cart.items.forEach(item => {
      const discount = this.calculateItemDiscount(item);
      if (discount.totalDiscount > 0) {
        this.totalDiscount += discount.totalDiscount;
        this.discountDetails.push(discount);
      }
    });

    // Apply bulk order bonuses
    this.applyBulkOrderBonuses();
    
    // Apply loyalty multipliers
    this.applyLoyaltyMultipliers();
  }

  calculateItemDiscount(item) {
    const quantity = item.quantity;
    const basePrice = item.price / 100;
    const variantId = item.variant_id.toString();
    
    // Check for custom product pricing (design tools)
    const customPricing = this.customProductPricing.get(variantId);
    const effectiveBasePrice = customPricing?.basePrice || basePrice;
    
    // Get volume tiers
    const volumeTiers = this.volumeTiers.get(variantId) || 
                       this.volumeTiers.get(`product_${item.product_id}`) || 
                       [];

    if (volumeTiers.length === 0) {
      return this.createDiscountDetail(item, 0, effectiveBasePrice, effectiveBasePrice);
    }

    // Find applicable tier
    const applicableTier = this.findApplicableTier(quantity, volumeTiers);
    
    if (!applicableTier) {
      return this.createDiscountDetail(item, 0, effectiveBasePrice, effectiveBasePrice);
    }

    const tierPrice = this.calculateTierPrice(effectiveBasePrice, applicableTier);
    const discount = effectiveBasePrice - tierPrice;
    const totalItemDiscount = Math.max(0, discount * quantity);

    return this.createDiscountDetail(item, totalItemDiscount, effectiveBasePrice, tierPrice, applicableTier);
  }

  createDiscountDetail(item, totalDiscount, basePrice, finalPrice, tier = null) {
    return {
      variant_id: item.variant_id,
      product_id: item.product_id,
      title: item.title,
      variant: item.variant_title,
      quantity: item.quantity,
      basePrice: basePrice,
      finalPrice: finalPrice,
      discountPerUnit: basePrice - finalPrice,
      totalDiscount: totalDiscount,
      tier: tier,
      isCustomProduct: this.customProductPricing.has(item.variant_id.toString())
    };
  }

  calculateTierPrice(basePrice, tier) {
    if (tier.discount_type === 'percentage') {
      return basePrice * (1 - tier.discount_value / 100);
    } else if (tier.discount_type === 'fixed_amount') {
      return Math.max(0, basePrice - tier.discount_value);
    } else if (tier.price) {
      return parseFloat(tier.price);
    }
    return basePrice;
  }

  findApplicableTier(quantity, tiers) {
    const sortedTiers = [...tiers].sort((a, b) => 
      parseInt(b.min_quantity || b.quantity || 0) - parseInt(a.min_quantity || a.quantity || 0)
    );
    
    return sortedTiers.find(tier => 
      quantity >= parseInt(tier.min_quantity || tier.quantity || 0)
    );
  }

  applyBulkOrderBonuses() {
    const totalItems = this.cart.items.reduce((sum, item) => sum + item.quantity, 0);
    const totalValue = this.cart.total_price / 100;

    this.bulkOrderRules.forEach(rule => {
      if (this.meetsBulkCriteria(totalItems, totalValue, rule)) {
        const bonus = this.calculateBulkBonus(totalValue, rule);
        this.totalDiscount += bonus;
        
        this.discountDetails.push({
          type: 'bulk_bonus',
          title: 'Bulk Order Bonus',
          totalDiscount: bonus,
          rule: rule
        });
      }
    });
  }

  meetsBulkCriteria(totalItems, totalValue, rule) {
    return totalItems >= (rule.min_items || 0) && 
           totalValue >= (rule.min_value || 0);
  }

  calculateBulkBonus(totalValue, rule) {
    if (rule.bonus_type === 'percentage') {
      return totalValue * (rule.bonus_value / 100);
    } else if (rule.bonus_type === 'fixed_amount') {
      return rule.bonus_value;
    }
    return 0;
  }

  applyLoyaltyMultipliers() {
    // Apply loyalty multipliers to existing discounts
    this.discountDetails.forEach(detail => {
      const multiplier = this.loyaltyMultipliers.get(detail.variant_id?.toString()) || 1;
      if (multiplier > 1) {
        const bonusDiscount = detail.totalDiscount * (multiplier - 1);
        detail.totalDiscount += bonusDiscount;
        detail.loyaltyBonus = bonusDiscount;
        this.totalDiscount += bonusDiscount;
      }
    });
  }

  // Design tool integration methods
  setupDesignToolIntegration() {
    // Listen for design tool events
    if (window.qstomizeDesigner) {
      this.designToolIntegration = window.qstomizeDesigner;
      
      // Hook into design application
      this.designToolIntegration.on?.('designApplied', (data) => {
        this.handleDesignApplied(data);
      });
      
      // Hook into quantity changes
      this.designToolIntegration.on?.('quantityChanged', (data) => {
        this.handleQuantityChanged(data);
      });
    }

    // Listen for quantity input changes
    document.addEventListener('change', (e) => {
      if (e.target.matches('[data-qty-input], input[name="quantity"]')) {
        this.handleQuantityChange(parseInt(e.target.value) || 1);
      }
    });
  }

  handleDesignApplied(data) {
    // Add custom pricing for designed products
    const variantId = data.variantId?.toString();
    const customPricing = this.calculateCustomProductPricing(data);
    
    if (variantId && customPricing) {
      this.customProductPricing.set(variantId, customPricing);
      this.recalculateDiscounts();
    }
  }

  calculateCustomProductPricing(designData) {
    // Base pricing logic for custom products
    let basePriceMultiplier = 1;
    
    // Add complexity-based pricing
    if (designData.elementCount) {
      basePriceMultiplier += designData.elementCount * 0.05; // 5% per element
    }
    
    // Add high-resolution pricing
    if (designData.highResolution) {
      basePriceMultiplier += 0.15; // 15% for high-res
    }
    
    // Add custom text pricing
    if (designData.hasCustomText) {
      basePriceMultiplier += 0.10; // 10% for custom text
    }

    return {
      basePrice: designData.basePrice * basePriceMultiplier,
      multiplier: basePriceMultiplier,
      breakdown: {
        elementCount: designData.elementCount || 0,
        highResolution: designData.highResolution || false,
        hasCustomText: designData.hasCustomText || false
      }
    };
  }

  handleQuantityChange(quantity) {
    // Update pricing display for new quantity
    this.updatePricingForQuantity(quantity);
    this.notifyCallbacks('onPriceUpdated', { quantity });
  }

  updatePricingForQuantity(quantity) {
    // Get current product variant
    const variantId = this.getCurrentVariantId();
    if (!variantId) return;

    const tiers = this.volumeTiers.get(variantId.toString()) || [];
    const applicableTier = this.findApplicableTier(quantity, tiers);
    
    // Update pricing display
    this.updatePricingDisplay(quantity, applicableTier);
    
    if (applicableTier) {
      this.notifyCallbacks('onTierChanged', {
        quantity,
        tier: applicableTier,
        variantId
      });
    }
  }

  getCurrentVariantId() {
    // Try to get from design tool
    if (this.designToolIntegration?.currentVariantId) {
      return this.designToolIntegration.currentVariantId;
    }
    
    // Try to get from form
    const variantInput = document.querySelector('select[name="id"], input[name="id"]');
    if (variantInput) {
      return variantInput.value;
    }
    
    // Try to get from URL
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get('variant');
  }

  recalculateDiscounts() {
    this.calculateTotalDiscount();
    this.updateCartDisplay();
    
    this.notifyCallbacks('onDiscountCalculated', {
      totalDiscount: this.totalDiscount,
      details: this.discountDetails
    });
  }

  updateCartDisplay() {
    const existingDisplay = document.querySelector('.volume-discount-summary');
    if (existingDisplay) existingDisplay.remove();

    const discountHtml = this.createEnhancedDiscountDisplay();
    
    // Find the best location to insert
    const insertLocation = this.findBestInsertLocation();
    if (insertLocation) {
      insertLocation.insertAdjacentElement('beforebegin', discountHtml);
    }
  }

  createEnhancedDiscountDisplay() {
    const container = document.createElement('div');
    container.className = 'volume-discount-summary enhanced';
    
    const discountPercentage = (this.totalDiscount / (this.cart.total_price / 100)) * 100;
    const hasCustomProducts = this.discountDetails.some(detail => detail.isCustomProduct);
    
    container.innerHTML = `
      <div class="discount-summary-card">
        <div class="discount-header">
          <div class="discount-title">
            <span class="discount-icon">🎉</span>
            <h3>Volume Discount Available!</h3>
            ${hasCustomProducts ? '<span class="custom-badge">Custom Design Pricing</span>' : ''}
          </div>
          <div class="total-savings">
            <span class="savings-amount">Save ${this.formatMoney(this.totalDiscount)}</span>
            <span class="savings-percentage">${Math.round(discountPercentage)}% off</span>
          </div>
        </div>
        
        <div class="discount-breakdown ${this.discountDetails.length > 3 ? 'collapsible' : ''}">
          <div class="breakdown-header">
            <h4>Pricing Breakdown</h4>
            ${this.discountDetails.length > 3 ? '<button class="toggle-breakdown">Show Details</button>' : ''}
          </div>
          <div class="breakdown-items">
            ${this.discountDetails.map(detail => this.createDiscountItemHtml(detail)).join('')}
          </div>
        </div>
        
        <div class="discount-notice">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="8" x2="12" y2="12"></line>
            <line x1="12" y1="16" x2="12" y2="16"></line>
          </svg>
          <span>Click "Apply Discount & Checkout" to get your ${Math.round(discountPercentage)}% discount!</span>
        </div>
      </div>
    `;
    
    this.setupDiscountDisplayInteractions(container);
    return container;
  }

  createDiscountItemHtml(detail) {
    const customClass = detail.isCustomProduct ? 'custom-product' : '';
    const loyaltyBonus = detail.loyaltyBonus ? `<span class="loyalty-bonus">+${this.formatMoney(detail.loyaltyBonus)} loyalty bonus</span>` : '';
    
    return `
      <div class="discount-item ${customClass}">
        <div class="item-info">
          <span class="item-name">
            ${detail.title}${detail.variant ? ` - ${detail.variant}` : ''}
            ${detail.isCustomProduct ? '<span class="custom-indicator">Custom</span>' : ''}
          </span>
          <span class="item-details">
            ${detail.quantity} units @ ${this.formatMoney(detail.finalPrice)}/ea
            <span class="savings">(Save ${this.formatMoney(detail.discountPerUnit)}/unit)</span>
            ${loyaltyBonus}
          </span>
        </div>
        <div class="item-savings">
          ${this.formatMoney(detail.totalDiscount)}
        </div>
      </div>
    `;
  }

  setupDiscountDisplayInteractions(container) {
    const toggleBtn = container.querySelector('.toggle-breakdown');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        const breakdown = container.querySelector('.discount-breakdown');
        const isExpanded = breakdown.classList.contains('expanded');
        
        breakdown.classList.toggle('expanded');
        toggleBtn.textContent = isExpanded ? 'Show Details' : 'Hide Details';
      });
    }
  }

  findBestInsertLocation() {
    // Try multiple possible locations
    const locations = [
      'form[action="/cart"] .cart-drawer__footer',
      'form[action="/cart"] .cart-recap',
      '.cart-footer',
      '.checkout-button',
      '[name="checkout"]',
      '.cart-total'
    ];
    
    for (const selector of locations) {
      const element = document.querySelector(selector);
      if (element) return element;
    }
    
    // Fallback to end of body
    return document.body;
  }

  addCheckoutButton() {
    const originalCheckout = document.querySelector('[name="checkout"], .checkout-button');
    if (!originalCheckout) return;

    originalCheckout.style.display = 'none';

    const discountButton = document.createElement('button');
    discountButton.type = 'button';
    discountButton.className = 'discount-checkout-button enhanced';
    discountButton.innerHTML = `
      <div class="button-content">
        <span class="button-text">Apply Discount & Checkout</span>
        <span class="button-savings">Save ${this.formatMoney(this.totalDiscount)} (${Math.round((this.totalDiscount / (this.cart.total_price / 100)) * 100)}% off)</span>
      </div>
      <div class="button-arrow">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor">
          <line x1="5" y1="12" x2="19" y2="12"></line>
          <polyline points="12,5 19,12 12,19"></polyline>
        </svg>
      </div>
    `;

    discountButton.addEventListener('click', async () => {
      await this.createAndApplyDiscount();
    });

    originalCheckout.parentNode.insertBefore(discountButton, originalCheckout.nextSibling);
  }

  async createAndApplyDiscount() {
    try {
      this.showEnhancedLoading();

      const discountPercentage = Math.min(99, (this.totalDiscount / (this.cart.total_price / 100)) * 100);
      
      const discountData = {
        percentage: discountPercentage,
        amount: this.totalDiscount,
        cartToken: this.cart.token || Date.now().toString(),
        lineItems: this.discountDetails,
        customProducts: this.discountDetails.filter(d => d.isCustomProduct).length,
        loyaltyBonuses: this.discountDetails.filter(d => d.loyaltyBonus).length,
        shopDomain: window.Shopify?.shop || window.location.hostname
      };
      
      const response = await fetch(`${this.apiUrl}/api/create-discount`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Shopify-Shop': discountData.shopDomain
        },
        body: JSON.stringify(discountData)
      });

      const result = await response.json();
      
      if (result.success && result.code) {
        // Animate success
        this.showSuccessAnimation();
        
        // Store discount info
        sessionStorage.setItem('appliedDiscount', JSON.stringify({
          code: result.code,
          amount: this.totalDiscount,
          percentage: discountPercentage
        }));
        
        // Redirect to checkout with discount code
        setTimeout(() => {
          window.location.href = `/checkout?discount=${result.code}`;
        }, 1500);
      } else {
        throw new Error(result.error || 'Failed to create discount');
      }
    } catch (error) {
      console.error('Error creating discount:', error);
      this.hideEnhancedLoading();
      this.showErrorNotification('Unable to apply discount. Please try again or contact support.');
    }
  }

  showEnhancedLoading() {
    const loader = document.createElement('div');
    loader.className = 'discount-loader enhanced';
    loader.innerHTML = `
      <div class="loader-overlay"></div>
      <div class="loader-content">
        <div class="loader-animation">
          <div class="loader-circle"></div>
          <div class="loader-circle"></div>
          <div class="loader-circle"></div>
        </div>
        <h3>Creating Your Discount...</h3>
        <p>Please wait while we calculate the best pricing for you</p>
        <div class="loader-progress">
          <div class="progress-bar"></div>
        </div>
      </div>
    `;
    document.body.appendChild(loader);
    
    // Animate progress bar
    setTimeout(() => {
      const progressBar = loader.querySelector('.progress-bar');
      if (progressBar) {
        progressBar.style.width = '100%';
      }
    }, 100);
  }

  hideEnhancedLoading() {
    const loader = document.querySelector('.discount-loader.enhanced');
    if (loader) {
      loader.classList.add('fade-out');
      setTimeout(() => {
        if (document.body.contains(loader)) {
          document.body.removeChild(loader);
        }
      }, 300);
    }
  }

  showSuccessAnimation() {
    const loader = document.querySelector('.discount-loader.enhanced');
    if (loader) {
      const content = loader.querySelector('.loader-content');
      content.innerHTML = `
        <div class="success-animation">
          <div class="success-checkmark">
            <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <polyline points="20,6 9,17 4,12"></polyline>
            </svg>
          </div>
        </div>
        <h3>Discount Applied!</h3>
        <p>Redirecting you to checkout...</p>
      `;
      
      loader.classList.add('success');
    }
  }

  showErrorNotification(message) {
    const notification = document.createElement('div');
    notification.className = 'discount-notification error';
    notification.innerHTML = `
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor">
        <circle cx="12" cy="12" r="10"></circle>
        <line x1="15" y1="9" x2="9" y2="15"></line>
        <line x1="9" y1="9" x2="15" y2="15"></line>
      </svg>
      <span>${message}</span>
    `;
    
    document.body.appendChild(notification);
    
    setTimeout(() => notification.classList.add('show'), 100);
    setTimeout(() => {
      notification.classList.remove('show');
      setTimeout(() => {
        if (document.body.contains(notification)) {
          document.body.removeChild(notification);
        }
      }, 300);
    }, 5000);
  }

  updatePricingDisplay(quantity = null, tier = null) {
    const display = document.querySelector('.bulk-pricing-display');
    if (!display) return;

    const currentQuantity = quantity || this.getQuantity();
    const variantId = this.getCurrentVariantId();
    
    if (!variantId) return;

    const tiers = this.volumeTiers.get(variantId.toString()) || [];
    const activeTier = tier || this.findApplicableTier(currentQuantity, tiers);
    
    // Update tier display
    const tierDisplay = display.querySelector('.price-tiers');
    if (tierDisplay && tiers.length > 0) {
      tierDisplay.innerHTML = tiers.map(t => `
        <div class="price-tier ${activeTier && t.min_quantity === activeTier.min_quantity ? 'active' : ''}">
          ${t.min_quantity}+ units: ${this.formatTierPrice(t)}
        </div>
      `).join('');
    }
    
    // Update current price
    const currentPriceDisplay = display.querySelector('.current-price');
    if (currentPriceDisplay && activeTier) {
      const basePrice = this.getBasePrice(variantId);
      const tierPrice = this.calculateTierPrice(basePrice, activeTier);
      const totalPrice = tierPrice * currentQuantity;
      
      currentPriceDisplay.innerHTML = `
        <span class="quantity">Qty: ${currentQuantity}</span>
        <span class="unit-price">${this.formatMoney(tierPrice)} each</span>
        <span class="total-price">Total: ${this.formatMoney(totalPrice)}</span>
      `;
    }
  }

  getBasePrice(variantId) {
    // Try to get from custom pricing first
    const customPricing = this.customProductPricing.get(variantId);
    if (customPricing) return customPricing.basePrice;
    
    // Try to get from cart items
    const cartItem = this.cart.items.find(item => item.variant_id.toString() === variantId);
    if (cartItem) return cartItem.price / 100;
    
    // Fallback to parsing from page
    const priceElement = document.querySelector('.price, [data-price], .product-price');
    if (priceElement) {
      const priceText = priceElement.textContent || priceElement.dataset.price;
      const price = parseFloat(priceText.replace(/[^0-9.]/g, ''));
      return isNaN(price) ? 0 : price;
    }
    
    return 0;
  }

  formatTierPrice(tier) {
    if (tier.discount_type === 'percentage') {
      return `${tier.discount_value}% off`;
    } else if (tier.discount_type === 'fixed_amount') {
      return `$${tier.discount_value} off`;
    } else if (tier.price) {
      return this.formatMoney(tier.price);
    }
    return 'Special pricing';
  }

  getQuantity() {
    const qtyInput = document.querySelector('[data-qty-input], input[name="quantity"]');
    return parseInt(qtyInput?.value) || 1;
  }

  setupEventListeners() {
    // Listen for cart updates
    document.addEventListener('cart:updated', () => {
      this.init();
    });
    
    // Listen for variant changes
    document.addEventListener('variant:changed', (e) => {
      if (e.detail?.variant?.id) {
        this.handleQuantityChange(this.getQuantity());
      }
    });
  }

  formatMoney(amount) {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: window.Shopify?.currency?.active || 'USD'
    }).format(amount);
  }

  // Public API methods
  addCustomPricing(variantId, pricing) {
    this.customProductPricing.set(variantId.toString(), pricing);
    this.recalculateDiscounts();
  }

  removeCustomPricing(variantId) {
    this.customProductPricing.delete(variantId.toString());
    this.recalculateDiscounts();
  }

  addBulkRule(rule) {
    this.bulkOrderRules.push(rule);
    this.recalculateDiscounts();
  }

  getTotalDiscount() {
    return this.totalDiscount;
  }

  getDiscountDetails() {
    return this.discountDetails;
  }
}

// Auto-initialize on cart and product pages
if (window.location.pathname === '/cart' || 
    document.querySelector('.product-form, .shopify-product-form')) {
  document.addEventListener('DOMContentLoaded', async () => {
    try {
      window.volumeDiscountCalculator = new VolumeDiscountCalculator();
      await window.volumeDiscountCalculator.init();
    } catch (error) {
      console.error('Failed to initialize Volume Discount Calculator:', error);
    }
  });
}

// Make available globally
window.VolumeDiscountCalculator = VolumeDiscountCalculator;